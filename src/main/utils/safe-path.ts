import log from 'electron-log'
import path from 'path'
import fs from 'fs'

// Ensure path is within allowed directories
export function safePath(basePath: string, targetPath: string): string | null {
  const resolved = path.resolve(basePath, targetPath)
  const baseResolved = path.resolve(basePath)
  
  if (!resolved.startsWith(baseResolved)) {
    log.warn(`Path traversal attempt detected: ${targetPath}`)
    return null
  }
  
  return resolved
}

// Check if file exists and is within allowed directories
export function isSafePath(basePath: string, filePath: string): boolean {
  const resolved = path.resolve(filePath)
  const baseResolved = path.resolve(basePath)
  return resolved.startsWith(baseResolved) && fs.existsSync(resolved)
}

// Get safe filename (remove dangerous characters)
export function safeFilename(filename: string): string {
  return filename
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\.{2,}/g, '.')
    .slice(0, 255)
}
