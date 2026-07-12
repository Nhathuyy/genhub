import { IpcMain } from 'electron'
import { PrismaClient } from '@prisma/client'
import { z } from 'zod'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'
import log from 'electron-log'

const prisma = new PrismaClient()

interface Paths {
  UPLOADS_PATH: string
  OUTPUTS_PATH: string
  TEMP_DOWNLOADS_PATH: string
}

// File validation schema
const FileUploadSchema = z.object({
  name: z.string(),
  type: z.string(),
  size: z.number()
})

export function registerFileHandlers(ipcMain: IpcMain, paths: Paths) {
  const { UPLOADS_PATH, OUTPUTS_PATH, TEMP_DOWNLOADS_PATH } = paths

  // Calculate file hash
  function calculateHash(filePath: string): string {
    const hash = crypto.createHash('sha256')
    const data = fs.readFileSync(filePath)
    hash.update(data)
    return hash.digest('hex')
  }

  // Get file info
  ipcMain.handle('file:getInfo', async (_, filePath: string) => {
    try {
      const stats = fs.statSync(filePath)
      const hash = calculateHash(filePath)
      
      return {
        path: filePath,
        name: path.basename(filePath),
        size: stats.size,
        type: path.extname(filePath).slice(1),
        hash
      }
    } catch (error) {
      log.error('Failed to get file info:', error)
      throw error
    }
  })

  // Read file as base64
  ipcMain.handle('file:readBase64', async (_, filePath: string) => {
    try {
      const data = fs.readFileSync(filePath)
      const ext = path.extname(filePath).slice(1)
      const mimeType = ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'gif' ? 'image/gif' : 'image/webp'
      return `data:${mimeType};base64,${data.toString('base64')}`
    } catch (error) {
      log.error('Failed to read file as base64:', error)
      throw error
    }
  })

  // Upload file (copy to storage)
  ipcMain.handle('file:upload', async (_, projectId: string, fileData: unknown) => {
    try {
      const validated = FileUploadSchema.parse(fileData)
      
      const project = await prisma.project.findUnique({ where: { id: projectId } })
      if (!project) {
        throw new Error('Project not found')
      }
      
      // Create project uploads folder
      const projectUploadsPath = path.join(UPLOADS_PATH, project.slug)
      if (!fs.existsSync(projectUploadsPath)) {
        fs.mkdirSync(projectUploadsPath, { recursive: true })
      }
      
      // Generate unique filename
      const ext = path.extname(validated.name)
      const newName = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`
      const destPath = path.join(projectUploadsPath, newName)
      
      log.info(`File uploaded: ${destPath}`)
      
      return {
        path: destPath,
        name: validated.name,
        size: validated.size,
        type: ext.slice(1)
      }
    } catch (error) {
      log.error('Failed to upload file:', error)
      throw error
    }
  })

  // Copy image to storage
  ipcMain.handle('file:copyImage', async (_, sourcePath: string, projectId: string) => {
    try {
      const project = await prisma.project.findUnique({ where: { id: projectId } })
      if (!project) {
        throw new Error('Project not found')
      }
      
      // Create project uploads folder
      const projectUploadsPath = path.join(UPLOADS_PATH, project.slug)
      if (!fs.existsSync(projectUploadsPath)) {
        fs.mkdirSync(projectUploadsPath, { recursive: true })
      }
      
      // Copy file with unique name
      const ext = path.extname(sourcePath)
      const newName = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`
      const destPath = path.join(projectUploadsPath, newName)
      
      fs.copyFileSync(sourcePath, destPath)
      
      const hash = calculateHash(destPath)
      
      log.info(`Image copied: ${sourcePath} -> ${destPath}`)
      
      return {
        path: destPath,
        name: path.basename(sourcePath),
        size: fs.statSync(destPath).size,
        type: ext.slice(1),
        hash
      }
    } catch (error) {
      log.error('Failed to copy image:', error)
      throw error
    }
  })

  // Delete file
  ipcMain.handle('file:delete', async (_, filePath: string) => {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath)
        log.info(`File deleted: ${filePath}`)
      }
    } catch (error) {
      log.error('Failed to delete file:', error)
      throw error
    }
  })

  ipcMain.handle('asset:deleteMany', async (_, assetIds: unknown) => {
    try {
      const ids = z.array(z.string().uuid()).parse(assetIds)
      if (ids.length === 0) {
        return { deletedCount: 0 }
      }

      const assets = await prisma.asset.findMany({
        where: { id: { in: ids } },
        select: { id: true, path: true }
      })

      for (const asset of assets) {
        if (asset.path && fs.existsSync(asset.path)) {
          fs.unlinkSync(asset.path)
          log.info(`Asset file deleted: ${asset.path}`)
        }
      }

      const result = await prisma.asset.deleteMany({
        where: { id: { in: assets.map(asset => asset.id) } }
      })

      log.info(`Deleted ${result.count} asset records`)
      return { deletedCount: result.count }
    } catch (error) {
      log.error('Failed to delete assets:', error)
      throw error
    }
  })
}
