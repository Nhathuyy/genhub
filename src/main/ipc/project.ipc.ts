import { IpcMain, shell } from 'electron'
import { PrismaClient } from '@prisma/client'
import { z } from 'zod'
import path from 'path'
import fs from 'fs'
import log from 'electron-log'
import { slugify } from '../utils/slugify'

const prisma = new PrismaClient()

// Validation schemas
const CreateProjectSchema = z.object({
  name: z.string().min(1).max(100),
  niche: z.string().min(1).max(100),
  description: z.string().max(500).optional()
})

const UpdateProjectSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  niche: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional()
})

interface Paths {
  STORAGE_PATH: string
  UPLOADS_PATH: string
  OUTPUTS_PATH: string
}

export function registerProjectHandlers(ipcMain: IpcMain, paths: Paths) {
  const { OUTPUTS_PATH } = paths

  // Get all projects
  ipcMain.handle('project:getAll', async () => {
    try {
      log.info('Getting all projects...')
      const projects = await prisma.project.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: { tasks: true }
          }
        }
      })
      log.info(`Found ${projects.length} projects`)
      return projects
    } catch (error) {
      log.error('Failed to get projects:', error)
      return [] // Return empty array instead of throwing
    }
  })

  // Get single project
  ipcMain.handle('project:get', async (_, id: string) => {
    try {
      const project = await prisma.project.findUnique({
        where: { id },
        include: {
          tasks: {
            orderBy: { createdAt: 'desc' }
          }
        }
      })
      return project
    } catch (error) {
      log.error('Failed to get project:', error)
      throw error
    }
  })

  // Create project
  ipcMain.handle('project:create', async (_, data: unknown) => {
    try {
      log.info('Creating project with data:', data)
      const validated = CreateProjectSchema.parse(data)
      const slug = slugify(validated.name)
      
      // Create project output folder
      const projectPath = path.join(OUTPUTS_PATH, slug)
      if (!fs.existsSync(projectPath)) {
        fs.mkdirSync(projectPath, { recursive: true })
      }
      
      const project = await prisma.project.create({
        data: {
          name: validated.name,
          slug,
          niche: validated.niche,
          description: validated.description || '',
          outputRoot: projectPath
        }
      })
      
      log.info(`Created project: ${project.name} (${project.id})`)
      return project
    } catch (error) {
      log.error('Failed to create project:', error)
      throw error // Re-throw so frontend can catch
    }
  })

  // Update project
  ipcMain.handle('project:update', async (_, id: string, data: unknown) => {
    try {
      const validated = UpdateProjectSchema.parse(data)
      let project = await prisma.project.update({
        where: { id },
        data: validated
      })
      
      // If name changed, update slug and move folder
      if (validated.name) {
        const newSlug = slugify(validated.name)
        const oldPath = path.join(OUTPUTS_PATH, project.slug)
        const newPath = path.join(OUTPUTS_PATH, newSlug)
        
        if (oldPath !== newPath && fs.existsSync(oldPath)) {
          fs.renameSync(oldPath, newPath)
        }
        
        project = await prisma.project.update({
          where: { id },
          data: { slug: newSlug, outputRoot: newPath }
        })
      }
      
      log.info(`Updated project: ${id}`)
      return project
    } catch (error) {
      log.error('Failed to update project:', error)
      throw error
    }
  })

  // Delete project
  ipcMain.handle('project:delete', async (_, id: string) => {
    try {
      const project = await prisma.project.findUnique({ where: { id } })
      if (project) {
        // Delete project folder
        const projectPath = path.join(OUTPUTS_PATH, project.slug)
        if (fs.existsSync(projectPath)) {
          fs.rmSync(projectPath, { recursive: true, force: true })
        }
        
        // Delete project (cascade will delete tasks)
        await prisma.project.delete({ where: { id } })
        log.info(`Deleted project: ${id}`)
      }
    } catch (error) {
      log.error('Failed to delete project:', error)
      throw error
    }
  })

  // Open project folder
  ipcMain.handle('project:openFolder', async (_, id: string) => {
    try {
      const project = await prisma.project.findUnique({ where: { id } })
      if (project) {
        await shell.openPath(project.outputRoot)
      }
    } catch (error) {
      log.error('Failed to open project folder:', error)
      throw error
    }
  })
}
