import { app, BrowserWindow, ipcMain, shell } from 'electron'
import path from 'path'
import fs from 'fs'
import log from 'electron-log'

// Configure logging
log.transports.file.level = 'info'
log.transports.console.level = false
log.info('Application starting...')

// Global exception handler
process.on('uncaughtException', (error) => {
  if ((error as NodeJS.ErrnoException).code === 'EPIPE') {
    return
  }

  log.error('Uncaught Exception:', error)
  process.exit(1)
})

process.on('unhandledRejection', (reason) => {
  if ((reason as NodeJS.ErrnoException)?.code === 'EPIPE') {
    return
  }

  log.error('Unhandled Rejection:', reason)
})

const isDev = !app.isPackaged

let mainWindow: BrowserWindow | null = null

if (isDev) {
  app.setPath('userData', path.join(process.cwd(), '.electron-user-data'))
}

if (!isDev) {
  const gotSingleInstanceLock = app.requestSingleInstanceLock()

  if (!gotSingleInstanceLock) {
    app.quit()
  } else {
    app.on('second-instance', () => {
      if (!mainWindow) return

      if (mainWindow.isMinimized()) {
        mainWindow.restore()
      }

      mainWindow.show()
      mainWindow.focus()
    })
  }
}

// Storage paths
const userDataPath = app.getPath('userData')
const STORAGE_PATH = path.join(userDataPath, 'storage')
const DB_PATH = path.join(STORAGE_PATH, 'dev.db')
const BROWSER_PROFILE_PATH = path.join(STORAGE_PATH, 'browser-profile')
const UPLOADS_PATH = path.join(STORAGE_PATH, 'uploads')
const OUTPUTS_PATH = path.join(STORAGE_PATH, 'outputs')
const EXPORTS_PATH = path.join(STORAGE_PATH, 'exports')
const TEMP_DOWNLOADS_PATH = path.join(STORAGE_PATH, 'temp-downloads')
const SETTINGS_PATH = path.join(STORAGE_PATH, 'settings.json')

// Set DATABASE_URL for Prisma before any imports
process.env.DATABASE_URL = `file:${DB_PATH}`
log.info(`Database URL set to: ${process.env.DATABASE_URL}`)

// Ensure storage directories exist
function ensureStorageDirs() {
  const dirs = [STORAGE_PATH, BROWSER_PROFILE_PATH, UPLOADS_PATH, OUTPUTS_PATH, EXPORTS_PATH, TEMP_DOWNLOADS_PATH]
  dirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
      log.info(`Created directory: ${dir}`)
    }
  })
}

function getTemplateDbPath() {
  const candidates = [
    path.join(process.cwd(), 'prisma', 'dev.db'),
    path.join(process.resourcesPath || '', 'prisma', 'dev.db')
  ]

  return candidates.find(candidate => fs.existsSync(candidate))
}

function ensureDatabaseFile() {
  const templateDbPath = getTemplateDbPath()
  const dbExists = fs.existsSync(DB_PATH)
  const dbSize = dbExists ? fs.statSync(DB_PATH).size : 0

  if (dbSize > 0) {
    return
  }

  if (!templateDbPath) {
    log.warn('Template database not found; runtime database may need prisma db push')
    return
  }

  fs.copyFileSync(templateDbPath, DB_PATH)
  log.info(`Initialized database from template: ${templateDbPath}`)
}

async function ensureDatabaseSchema() {
  const { PrismaClient } = await import('@prisma/client')
  const prisma = new PrismaClient()

  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "TaskReferenceImage" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "taskId" TEXT NOT NULL,
        "imageId" TEXT NOT NULL,
        "order" INTEGER NOT NULL DEFAULT 0,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "TaskReferenceImage_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "TaskReferenceImage_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "ReferenceImage" ("id") ON DELETE CASCADE ON UPDATE CASCADE
      )
    `)

    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS "TaskReferenceImage_taskId_imageId_key"
      ON "TaskReferenceImage" ("taskId", "imageId")
    `)

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ChatSession" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "projectId" TEXT NOT NULL,
        "category" TEXT NOT NULL,
        "conversationUrl" TEXT NOT NULL,
        "gptId" TEXT,
        "conversationId" TEXT,
        "description" TEXT,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "lastUsedAt" DATETIME,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL,
        CONSTRAINT "ChatSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
      )
    `)

    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS "ChatSession_projectId_category_key"
      ON "ChatSession" ("projectId", "category")
    `)

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "ChatSession_projectId_idx"
      ON "ChatSession" ("projectId")
    `)

    log.info('Database compatibility schema checked')
  } finally {
    await prisma.$disconnect()
  }
}

function createWindow() {
  log.info('Creating main window...')
  
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#FAF5EF',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    },
    show: false,
    frame: true,
    titleBarStyle: 'default'
  })

  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    log.info('Window ready to show')
    if (!mainWindow) return

    mainWindow.center()
    mainWindow.show()
    mainWindow.focus()
  })

  // Load the app
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // Pass window reference to runner IPC for event emission
  import('./ipc/runner.ipc').then((runnerIpc) => {
    runnerIpc.setMainWindow(mainWindow!)
  }).catch(err => log.error('Failed to set main window in runner:', err))

  log.info('Main window created successfully')
}

// App lifecycle
app.whenReady().then(async () => {
  log.info('App is ready')
  ensureStorageDirs()
  ensureDatabaseFile()
  await ensureDatabaseSchema()
  
  // Register IPC handlers BEFORE creating window
  await registerIpcHandlers()
  createWindow()
})

app.on('window-all-closed', () => {
  log.info('All windows closed')
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow()
  }
})

// IPC Handlers registration
async function registerIpcHandlers() {
  log.info('Registering IPC handlers...')
  
  // Dynamic imports for ES modules
  const projectIpc = await import('./ipc/project.ipc')
  const taskIpc = await import('./ipc/task.ipc')
  const fileIpc = await import('./ipc/file.ipc')
  const runnerIpc = await import('./ipc/runner.ipc')
  const settingsIpc = await import('./ipc/settings.ipc')
  const chatSessionIpc = await import('./ipc/chat-session.ipc')

  // Register all handlers
  projectIpc.registerProjectHandlers(ipcMain, { STORAGE_PATH, UPLOADS_PATH, OUTPUTS_PATH })
  taskIpc.registerTaskHandlers(ipcMain)
  chatSessionIpc.registerChatSessionHandlers()
  fileIpc.registerFileHandlers(ipcMain, { UPLOADS_PATH, OUTPUTS_PATH, TEMP_DOWNLOADS_PATH })
  runnerIpc.registerRunnerHandlers(ipcMain, { BROWSER_PROFILE_PATH, TEMP_DOWNLOADS_PATH, OUTPUTS_PATH, SETTINGS_PATH })
  settingsIpc.registerSettingsHandlers(ipcMain, { STORAGE_PATH, BROWSER_PROFILE_PATH })
  
  // General IPC handlers
  ipcMain.handle('get-storage-paths', () => {
    return {
      storagePath: STORAGE_PATH,
      browserProfilePath: BROWSER_PROFILE_PATH,
      uploadsPath: UPLOADS_PATH,
      outputsPath: OUTPUTS_PATH,
      exportsPath: EXPORTS_PATH,
      tempDownloadsPath: TEMP_DOWNLOADS_PATH
    }
  })
  
  ipcMain.handle('open-folder', async (_, folderPath: string) => {
    try {
      await shell.openPath(folderPath)
      return { success: true }
    } catch (error) {
      log.error('Failed to open folder:', error)
      return { success: false, error: String(error) }
    }
  })

  // Open URL in default browser
  ipcMain.handle('open-url', async (_, url: string) => {
    try {
      await shell.openExternal(url)
      return { success: true }
    } catch (error) {
      log.error('Failed to open URL:', error)
      return { success: false, error: String(error) }
    }
  })

  // Open Chrome with specific profile
  ipcMain.handle('open-chrome', async (_, profilePath: string, url?: string) => {
    try {
      const { spawn } = require('child_process')
      const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
      const args = [
        '--profile-directory=' + profilePath,
        url || 'https://chatgpt.com/?hpt=img'
      ]
      spawn(chromePath, args, { detached: true, stdio: 'ignore' }).unref()
      return { success: true }
    } catch (error) {
      log.error('Failed to open Chrome:', error)
      return { success: false, error: String(error) }
    }
  })
  
  ipcMain.handle('show-item-in-folder', async (_, filePath: string) => {
    shell.showItemInFolder(filePath)
    return { success: true }
  })

  ipcMain.handle('dialog:showOpenDialog', async (_, options: Electron.OpenDialogOptions) => {
    const { dialog } = await import('electron')
    return dialog.showOpenDialog(mainWindow!, options)
  })
  
  log.info('All IPC handlers registered')
}
