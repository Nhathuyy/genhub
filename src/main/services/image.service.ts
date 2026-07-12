import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import log from 'electron-log'

export interface ImageInfo {
  path: string
  filename: string
  size: number
  hash: string
  width?: number
  height?: number
}

// Calculate SHA256 hash of file
export function calculateFileHash(filePath: string): string {
  const fileBuffer = fs.readFileSync(filePath)
  const hash = crypto.createHash('sha256')
  hash.update(fileBuffer)
  return hash.digest('hex')
}

// Validate image file
export function isValidImage(filePath: string): boolean {
  const validExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp']
  const ext = path.extname(filePath).toLowerCase()
  return validExtensions.includes(ext)
}

// Wait for file to be stable (not being written)
export async function waitForFileStable(
  filePath: string,
  timeoutMs: number = 10000,
  checkIntervalMs: number = 500
): Promise<boolean> {
  const startTime = Date.now()
  let lastSize = -1
  
  while (Date.now() - startTime < timeoutMs) {
    try {
      const stats = fs.statSync(filePath)
      if (stats.size === lastSize && stats.size > 0) {
        return true // File is stable
      }
      lastSize = stats.size
      await new Promise(resolve => setTimeout(resolve, checkIntervalMs))
    } catch (error) {
      await new Promise(resolve => setTimeout(resolve, checkIntervalMs))
    }
  }
  
  return false
}

// Move and rename file
export async function moveImageFile(
  sourcePath: string,
  destFolder: string,
  newFilename?: string
): Promise<ImageInfo> {
  if (!fs.existsSync(destFolder)) {
    fs.mkdirSync(destFolder, { recursive: true })
  }
  
  const originalFilename = path.basename(sourcePath)
  const ext = path.extname(originalFilename)
  const finalFilename = newFilename || `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`
  const destPath = path.join(destFolder, finalFilename)
  
  fs.copyFileSync(sourcePath, destPath)
  
  const stats = fs.statSync(destPath)
  const hash = calculateFileHash(destPath)
  
  log.info(`Image moved: ${sourcePath} -> ${destPath}`)
  
  return {
    path: destPath,
    filename: finalFilename,
    size: stats.size,
    hash
  }
}

// Check for duplicate by hash
export function isDuplicateHash(hash: string, existingHashes: string[]): boolean {
  return existingHashes.includes(hash)
}
