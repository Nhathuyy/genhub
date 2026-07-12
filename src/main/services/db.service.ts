import { PrismaClient } from '@prisma/client'
import path from 'path'
import fs from 'fs'
import log from 'electron-log'
import { fileURLToPath } from 'url'

const prisma = new PrismaClient()

// Storage paths injected from main.ts
let STORAGE_PATH: string
let UPLOADS_PATH: string
let OUTPUTS_PATH: string

export function initDb(paths: { STORAGE_PATH: string; UPLOADS_PATH: string; OUTPUTS_PATH: string }) {
  STORAGE_PATH = paths.STORAGE_PATH
  UPLOADS_PATH = paths.UPLOADS_PATH
  OUTPUTS_PATH = paths.OUTPUTS_PATH
  log.info('Database service initialized')
}

export { prisma }

// Helper to get project output folder
export function getProjectOutputPath(projectSlug: string): string {
  const projectPath = path.join(OUTPUTS_PATH, projectSlug)
  if (!fs.existsSync(projectPath)) {
    fs.mkdirSync(projectPath, { recursive: true })
  }
  return projectPath
}

// Helper to get task folder
export function getTaskFolder(projectSlug: string, taskId: string, folderName?: string): string {
  const folder = folderName || `task-${taskId.slice(0, 8)}`
  const taskPath = path.join(getProjectOutputPath(projectSlug), folder)
  if (!fs.existsSync(taskPath)) {
    fs.mkdirSync(taskPath, { recursive: true })
  }
  return taskPath
}
