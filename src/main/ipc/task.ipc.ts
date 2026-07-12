import { IpcMain } from 'electron'
import { PrismaClient } from '@prisma/client'
import { z } from 'zod'
import path from 'path'
import log from 'electron-log'

const prisma = new PrismaClient()

// Validation schemas
const CreateTaskSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().min(1).max(200),
  prompt: z.string().min(1),
  referenceImagePath: z.string().optional(),
  referenceImagePaths: z.array(z.string()).optional(),
  outputCount: z.number().min(1).max(20).default(1),
  styleDirection: z.string().optional(),
  category: z.string().optional(),
  editInstruction: z.string().optional(),
  folderName: z.string().optional(),
  note: z.string().optional(),
  customFolderPath: z.string().optional()
})

const UpdateTaskSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  prompt: z.string().min(1).optional(),
  referenceImagePath: z.string().optional(),
  referenceImagePaths: z.array(z.string()).optional(),
  outputCount: z.number().min(1).max(20).optional(),
  styleDirection: z.string().optional(),
  category: z.string().optional(),
  editInstruction: z.string().optional(),
  folderName: z.string().optional(),
  note: z.string().optional(),
  status: z.enum(['DRAFT', 'READY', 'QUEUED', 'RUNNING', 'NEED_REVIEW', 'DONE', 'FAILED']).optional()
})

export function registerTaskHandlers(ipcMain: IpcMain) {
  // Get all tasks (optionally filtered by project)
  ipcMain.handle('task:getAll', async (_, projectId?: string) => {
    try {
      const where = projectId ? { projectId } : {}
      const tasks = await prisma.task.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          project: { select: { name: true, slug: true } },
          assets: { select: { id: true, path: true, hash: true } },
          referenceImages: {
            include: { image: true },
            orderBy: { order: 'asc' }
          }
        }
      })
      return tasks
    } catch (error) {
      log.error('Failed to get tasks:', error)
      throw error
    }
  })

  // Get single task
  ipcMain.handle('task:get', async (_, id: string) => {
    try {
      const task = await prisma.task.findUnique({
        where: { id },
        include: {
          project: true,
          assets: true,
          runs: {
            orderBy: { startedAt: 'desc' }
          },
          promptVersions: {
            orderBy: { version: 'desc' }
          },
          referenceImages: {
            include: {
              image: true
            },
            orderBy: { order: 'asc' }
          }
        }
      })
      return task
    } catch (error) {
      log.error('Failed to get task:', error)
      throw error
    }
  })

  // Create task
  ipcMain.handle('task:create', async (_, data: unknown) => {
    try {
      const validated = CreateTaskSchema.parse(data)
      
      const { referenceImagePaths, ...taskData } = validated
      
      const task = await prisma.task.create({
        data: {
          ...taskData,
          referenceImagePath: taskData.referenceImagePath || referenceImagePaths?.[0],
          status: 'DRAFT'
        },
        include: {
          project: { select: { name: true, slug: true } }
        }
      })
      
      // Handle multiple reference images
      if (referenceImagePaths && referenceImagePaths.length > 0) {
        for (let i = 0; i < referenceImagePaths.length; i++) {
          const imagePath = referenceImagePaths[i]
          const filename = path.basename(imagePath)
          
          // Try to find existing image by path, or create new one
          let image = await prisma.referenceImage.findFirst({
            where: { path: imagePath, projectId: task.projectId }
          })
          
          if (!image) {
            image = await prisma.referenceImage.create({
              data: {
                projectId: task.projectId,
                filename,
                path: imagePath
              }
            })
          }
          
          await prisma.taskReferenceImage.create({
            data: {
              taskId: task.id,
              imageId: image.id,
              order: i
            }
          })
        }
      }
      
      log.info(`Created task: ${task.name} (${task.id})`)
      return task
    } catch (error) {
      log.error('Failed to create task:', error)
      throw error
    }
  })

  // Update task
  ipcMain.handle('task:update', async (_, id: string, data: unknown) => {
    try {
      const validated = UpdateTaskSchema.parse(data)
      const { referenceImagePaths, ...taskData } = validated
      
      // Save prompt version if prompt changed
      if (taskData.prompt) {
        const currentTask = await prisma.task.findUnique({ where: { id } })
        if (currentTask && currentTask.prompt !== taskData.prompt) {
          const versionCount = await prisma.promptVersion.count({ where: { taskId: id } })
          await prisma.promptVersion.create({
            data: {
              taskId: id,
              prompt: currentTask.prompt,
              version: versionCount + 1
            }
          })
        }
      }
      
      const task = await prisma.task.update({
        where: { id },
        data: {
          ...taskData,
          ...(referenceImagePaths ? { referenceImagePath: referenceImagePaths[0] } : {})
        },
        include: {
          project: { select: { name: true, slug: true } },
          assets: true,
          referenceImages: {
            include: { image: true },
            orderBy: { order: 'asc' }
          }
        }
      })

      if (referenceImagePaths) {
        await prisma.taskReferenceImage.deleteMany({ where: { taskId: id } })

        for (let i = 0; i < referenceImagePaths.length; i++) {
          const imagePath = referenceImagePaths[i]
          const filename = path.basename(imagePath)
          let image = await prisma.referenceImage.findFirst({
            where: { path: imagePath, projectId: task.projectId }
          })

          if (!image) {
            image = await prisma.referenceImage.create({
              data: {
                projectId: task.projectId,
                filename,
                path: imagePath
              }
            })
          }

          await prisma.taskReferenceImage.create({
            data: {
              taskId: task.id,
              imageId: image.id,
              order: i
            }
          })
        }
      }
      
      log.info(`Updated task: ${id}`)
      return task
    } catch (error) {
      log.error('Failed to update task:', error)
      throw error
    }
  })

  // Delete task
  ipcMain.handle('task:delete', async (_, id: string) => {
    try {
      await prisma.task.delete({ where: { id } })
      log.info(`Deleted task: ${id}`)
    } catch (error) {
      log.error('Failed to delete task:', error)
      throw error
    }
  })

  // Duplicate task
  ipcMain.handle('task:duplicate', async (_, id: string) => {
    try {
      const original = await prisma.task.findUnique({
        where: { id },
        include: { referenceImages: { include: { image: true }, orderBy: { order: 'asc' } } }
      })
      
      if (!original) {
        throw new Error('Task not found')
      }
      
      const duplicate = await prisma.task.create({
        data: {
          projectId: original.projectId,
          name: `${original.name} (Copy)`,
          prompt: original.prompt,
          referenceImagePath: original.referenceImagePath,
          outputCount: original.outputCount,
          styleDirection: original.styleDirection,
          category: original.category,
          editInstruction: original.editInstruction,
          folderName: original.folderName,
          note: original.note,
          status: 'DRAFT'
        },
        include: {
          project: { select: { name: true, slug: true } }
        }
      })

      for (const ref of original.referenceImages) {
        await prisma.taskReferenceImage.create({
          data: {
            taskId: duplicate.id,
            imageId: ref.imageId,
            order: ref.order
          }
        })
      }
      
      log.info(`Duplicated task: ${id} -> ${duplicate.id}`)
      return duplicate
    } catch (error) {
      log.error('Failed to duplicate task:', error)
      throw error
    }
  })

  // Retry task
  ipcMain.handle('task:retry', async (_, id: string) => {
    try {
      const task = await prisma.task.update({
        where: { id },
        data: {
          status: 'READY',
          // Clear previous assets on retry
        }
      })
      
      // Delete old assets
      await prisma.asset.deleteMany({ where: { taskId: id } })
      
      log.info(`Retried task: ${id}`)
      return task
    } catch (error) {
      log.error('Failed to retry task:', error)
      throw error
    }
  })

  // Requeue task
  ipcMain.handle('task:requeue', async (_, id: string) => {
    try {
      const task = await prisma.task.update({
        where: { id },
        data: { status: 'QUEUED' },
        include: {
          project: { select: { name: true, slug: true } }
        }
      })
      
      log.info(`Requeued task: ${id}`)
      return task
    } catch (error) {
      log.error('Failed to requeue task:', error)
      throw error
    }
  })

  // Update task status
  ipcMain.handle('task:updateStatus', async (_, id: string, status: string) => {
    try {
      const validStatuses = ['DRAFT', 'READY', 'QUEUED', 'RUNNING', 'NEED_REVIEW', 'DONE', 'FAILED']
      if (!validStatuses.includes(status)) {
        throw new Error('Invalid status')
      }
      
      const task = await prisma.task.update({
        where: { id },
        data: { status: status as any },
        include: {
          project: { select: { name: true, slug: true } }
        }
      })
      
      log.info(`Updated task ${id} status to ${status}`)
      return task
    } catch (error) {
      log.error('Failed to update task status:', error)
      throw error
    }
  })
}
