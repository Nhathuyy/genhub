import { IpcMain, BrowserWindow } from 'electron'
import { PrismaClient } from '@prisma/client'
import log from 'electron-log'
import path from 'path'
import fs from 'fs'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { ChatGPTAutomationService, TaskConfig, AutomationProgress } from '../services/automation.service'

const prisma = new PrismaClient()
const execFileAsync = promisify(execFile)

// Settings file path (will be set from main.ts)
let SETTINGS_PATH = ''

function loadSettings(): any {
  if (!SETTINGS_PATH) return {}
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'))
    }
  } catch (e) {
    log.warn('Failed to load settings:', e)
  }
  return {}
}

interface Paths {
  BROWSER_PROFILE_PATH: string
  TEMP_DOWNLOADS_PATH: string
  OUTPUTS_PATH: string
  SETTINGS_PATH?: string
}

interface QueueState {
  isRunning: boolean
  isPaused: boolean
  currentTaskId: string | null
  completedCount: number
  failedCount: number
}

interface AutomationState {
  step: string
  message: string
  progress: number
  assetsGenerated: number
  currentTaskName: string
}

type StopReason = 'USER_STOPPED' | 'EXECUTION_FAILED' | null

// Queue state
let queueState: QueueState = {
  isRunning: false,
  isPaused: false,
  currentTaskId: null,
  completedCount: 0,
  failedCount: 0
}

let automationState: AutomationState = {
  step: 'IDLE',
  message: 'Ready',
  progress: 0,
  assetsGenerated: 0,
  currentTaskName: ''
}

let automationService: ChatGPTAutomationService | null = null
let mainWindowRef: BrowserWindow | null = null
let stopReason: StopReason = null

const INTERVENTION_STATUSES = new Set(['NEED_REVIEW', 'CANCELED'])
const UPLOAD_REVIEW_ERROR_CODES = new Set([
  'UPLOAD_FAILED',
  'UPLOAD_TIMEOUT',
  'UPLOAD_NOT_CONFIRMED',
  'INPUT_FILE_MISSING'
])

const DEFAULT_CHROME_USER_DATA_DIR = 'C:\\Users\\Admin\\AppData\\Local\\Google\\Chrome\\User Data'
const DEFAULT_CHROME_PROFILE_DIRECTORY = 'Profile 1'

function normalizeChatGptUrl(value: string): string | undefined {
  try {
    const parsedUrl = new URL(value.trim())
    const isChatGptHost = parsedUrl.hostname === 'chatgpt.com' || parsedUrl.hostname.endsWith('.chatgpt.com')
    const hasConversation = /\/c\/[a-z0-9-]+/i.test(parsedUrl.pathname)

    if (!isChatGptHost || !hasConversation) return undefined

    parsedUrl.protocol = 'https:'
    parsedUrl.hash = ''
    return parsedUrl.toString()
  } catch {
    return undefined
  }
}

function emitQueueUpdate() {
  if (mainWindowRef && !mainWindowRef.isDestroyed()) {
    mainWindowRef.webContents.send('queue:update', {
      ...queueState,
      ...automationState
    })
  }
}

function emitAutomationProgress(progress: AutomationProgress) {
  automationState = {
    step: progress.step,
    message: progress.message,
    progress: progress.progress,
    assetsGenerated: progress.assetsGenerated || 0,
    currentTaskName: ''
  }
  emitQueueUpdate()
}

async function updateTaskAfterRun(
  taskId: string,
  result: { success: boolean; errorCode?: string },
  options: { userStopped?: boolean } = {}
) {
  const currentTask = await prisma.task.findUnique({
    where: { id: taskId },
    select: { status: true }
  })

  if (!currentTask) return { status: 'MISSING', counted: false }

  if (INTERVENTION_STATUSES.has(currentTask.status)) {
    log.info(`Keeping task ${taskId} in ${currentTask.status}; not overwriting after run completion.`)
    return { status: currentTask.status, counted: false }
  }

  if (options.userStopped || result.errorCode === 'USER_STOPPED') {
    await prisma.task.update({
      where: { id: taskId },
      data: { status: 'NEED_REVIEW' }
    })
    return { status: 'NEED_REVIEW', counted: false }
  }

  if (result.success) {
    await prisma.task.update({
      where: { id: taskId },
      data: { status: 'DONE' }
    })
    return { status: 'DONE', counted: true }
  }

  const failedStatus = result.errorCode && UPLOAD_REVIEW_ERROR_CODES.has(result.errorCode)
    ? 'NEED_REVIEW'
    : 'FAILED'

  await prisma.task.update({
    where: { id: taskId },
    data: { status: failedStatus }
  })

  return { status: failedStatus, counted: failedStatus === 'FAILED' }
}

async function resolveTaskConversationUrl(projectId: string, category?: string | null) {
  const requestedCategory = category?.trim()
  const directChatUrl = requestedCategory ? normalizeChatGptUrl(requestedCategory) : undefined

  if (directChatUrl) {
    log.info(`Task category contains a direct ChatGPT session URL. Using URL directly: ${directChatUrl}`)
    return directChatUrl
  }

  if (!requestedCategory) {
    const sessions = await prisma.chatSession.findMany({
      where: { projectId, isActive: true },
      orderBy: { lastUsedAt: 'desc' }
    })

    if (sessions.length === 1) {
      log.info(`Using only chat session for project: ${sessions[0].category}`)
      return sessions[0].conversationUrl
    }

    log.warn(`Task has no session category. Found ${sessions.length} active session(s) for project.`)
    return undefined
  }

  const session = await prisma.chatSession.findUnique({
    where: { projectId_category: { projectId, category: requestedCategory } }
  })

  if (session?.conversationUrl) {
    log.info(`Resolved chat session by exact category: ${requestedCategory}`)
    return session.conversationUrl
  }

  const sessions = await prisma.chatSession.findMany({
    where: { projectId, isActive: true }
  })

  const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ')
  const normalizedCategory = normalize(requestedCategory)
  const fuzzySession = sessions.find(item => normalize(item.category) === normalizedCategory)

  if (fuzzySession?.conversationUrl) {
    log.info(`Resolved chat session by normalized category: ${fuzzySession.category}`)
    return fuzzySession.conversationUrl
  }

  if (sessions.length === 1) {
    log.warn(`Category "${requestedCategory}" was not found. Falling back to the only active session: ${sessions[0].category}`)
    return sessions[0].conversationUrl
  }

  log.warn(`No chat session URL found for category "${requestedCategory}". Available sessions: ${sessions.map(item => item.category).join(', ') || 'none'}`)
  return undefined
}

function resolveChromeProfile(profilePath: string | undefined, fallbackAutomationProfilePath: string) {
  const configuredPath = profilePath?.trim()

  if (!configuredPath) {
    return {
      userDataDir: fallbackAutomationProfilePath,
      profileDirectory: undefined
    }
  }

  const profileName = path.basename(configuredPath)
  const parentDir = path.basename(path.dirname(configuredPath))

  if (/^Profile \d+$/i.test(profileName) && parentDir.toLowerCase() === 'user data') {
    return {
      userDataDir: path.dirname(configuredPath),
      profileDirectory: profileName
    }
  }

  if (path.normalize(configuredPath).toLowerCase() === path.normalize(DEFAULT_CHROME_USER_DATA_DIR).toLowerCase()) {
    return {
      userDataDir: configuredPath,
      profileDirectory: DEFAULT_CHROME_PROFILE_DIRECTORY
    }
  }

  return {
    userDataDir: configuredPath,
    profileDirectory: undefined
  }
}

async function isChromeRunning(): Promise<boolean> {
  if (process.platform !== 'win32') return false

  try {
    const { stdout } = await execFileAsync('tasklist', ['/FI', 'IMAGENAME eq chrome.exe', '/NH'])
    return stdout.toLowerCase().includes('chrome.exe')
  } catch (error) {
    log.warn('Failed to check Chrome process list:', error)
    return false
  }
}

async function assertChromeProfileAvailable(chromeProfile: { userDataDir: string; profileDirectory?: string }) {
  const isRealChromeUserData =
    path.normalize(chromeProfile.userDataDir).toLowerCase() === path.normalize(DEFAULT_CHROME_USER_DATA_DIR).toLowerCase()

  if (!isRealChromeUserData || !chromeProfile.profileDirectory) {
    return
  }

  if (await isChromeRunning()) {
    throw new Error(
      `Chrome is still running, so ${chromeProfile.profileDirectory} is locked. ` +
      `Close every Chrome window and also choose Chrome menu > Exit, then start Runner again.`
    )
  }
}

export function setMainWindow(window: BrowserWindow) {
  mainWindowRef = window
}

export function registerRunnerHandlers(ipcMain: IpcMain, paths: Paths) {
  const { BROWSER_PROFILE_PATH, TEMP_DOWNLOADS_PATH, OUTPUTS_PATH } = paths
  SETTINGS_PATH = paths.SETTINGS_PATH || ''

  // Get queue status
  ipcMain.handle('runner:getQueueStatus', async () => {
    try {
      const queuedTasks = await prisma.task.count({ where: { status: 'QUEUED' } })
      
      return {
        ...queueState,
        ...automationState,
        queueLength: queuedTasks
      }
    } catch (error) {
      log.error('Failed to get queue status:', error)
      throw error
    }
  })

  // Get automation state
  ipcMain.handle('runner:getAutomationState', async () => {
    return automationState
  })

  // Start queue with automation
  ipcMain.handle('runner:startQueue', async () => {
    try {
      if (queueState.isRunning) {
        log.info('Queue already running')
        return queueState
      }

      // Get cookie file path from settings
      const settings = loadSettings()
      const chromeProfile = resolveChromeProfile(settings.browserProfilePath, BROWSER_PROFILE_PATH)
      const tempDownloadPath = settings.downloadFolder || TEMP_DOWNLOADS_PATH
      const outputsPath = settings.defaultOutputRoot || OUTPUTS_PATH

      await assertChromeProfileAvailable(chromeProfile)

      queueState.isRunning = true
      queueState.isPaused = false
      stopReason = null
      log.info('Queue started')

      automationState = {
        step: 'INIT',
        message: 'Initializing automation...',
        progress: 0,
        assetsGenerated: 0,
        currentTaskName: ''
      }
      emitQueueUpdate()

      // Start automation in background
      runAutomationLoop(chromeProfile.userDataDir, chromeProfile.profileDirectory, '', tempDownloadPath, outputsPath)

      return queueState
    } catch (error) {
      log.error('Failed to start queue:', error)
      queueState.isRunning = false
      queueState.isPaused = false
      automationState = {
        step: 'ERROR',
        message: `Error: ${error instanceof Error ? error.message : String(error)}`,
        progress: 0,
        assetsGenerated: 0,
        currentTaskName: ''
      }
      emitQueueUpdate()
      throw error
    }
  })

  // Pause queue
  ipcMain.handle('runner:pauseQueue', async () => {
    try {
      queueState.isPaused = true
      automationState.message = 'Paused'
      log.info('Queue paused')
      emitQueueUpdate()
      return queueState
    } catch (error) {
      log.error('Failed to pause queue:', error)
      throw error
    }
  })

  // Resume queue
  ipcMain.handle('runner:resumeQueue', async () => {
    try {
      queueState.isPaused = false
      automationState.message = 'Resuming...'
      log.info('Queue resumed')
      emitQueueUpdate()
      return queueState
    } catch (error) {
      log.error('Failed to resume queue:', error)
      throw error
    }
  })

  // Stop queue
  ipcMain.handle('runner:stopQueue', async () => {
    try {
      stopReason = 'USER_STOPPED'
      queueState.isRunning = false
      queueState.isPaused = false

      if (queueState.currentTaskId) {
        await prisma.task.updateMany({
          where: {
            id: queueState.currentTaskId,
            status: { notIn: ['DONE', 'FAILED', 'CANCELED'] }
          },
          data: { status: 'NEED_REVIEW' }
        })
      }
      
      if (automationService) {
        await automationService.stop()
        automationService = null
      }
      
      queueState.currentTaskId = null
      
      automationState = {
        step: 'IDLE',
        message: 'Stopped',
        progress: 0,
        assetsGenerated: 0,
        currentTaskName: ''
      }
      
      log.info('Queue stopped')
      emitQueueUpdate()
      return queueState
    } catch (error) {
      log.error('Failed to stop queue:', error)
      throw error
    }
  })

  // Retry failed tasks
  ipcMain.handle('runner:retryFailed', async () => {
    try {
      const failedTasks = await prisma.task.findMany({
        where: { status: 'FAILED' }
      })
      
      for (const task of failedTasks) {
        await prisma.task.update({
          where: { id: task.id },
          data: { status: 'QUEUED' }
        })
      }
      
      log.info(`Queued ${failedTasks.length} failed tasks for retry`)
      return { retriedCount: failedTasks.length }
    } catch (error) {
      log.error('Failed to retry failed tasks:', error)
      throw error
    }
  })

  // Run single task (manual trigger)
  ipcMain.handle('runner:runTask', async (_, taskId: string) => {
    try {
      const task = await prisma.task.findUnique({
        where: { id: taskId },
        include: { project: true, referenceImages: { include: { image: true } } }
      })

      if (!task) {
        throw new Error('Task not found')
      }

      automationState = {
        step: 'INIT',
        message: `Running task: ${task.name}`,
        progress: 0,
        assetsGenerated: 0,
        currentTaskName: task.name
      }
      emitQueueUpdate()

      // Create automation service
      const settings = loadSettings()
      const chromeProfile = resolveChromeProfile(settings.browserProfilePath, BROWSER_PROFILE_PATH)
      const tempDownloadPath = settings.downloadFolder || TEMP_DOWNLOADS_PATH
      const outputsPath = settings.defaultOutputRoot || OUTPUTS_PATH

      await assertChromeProfileAvailable(chromeProfile)

      const service = new ChatGPTAutomationService({
        profilePath: chromeProfile.userDataDir,
        userDataDir: chromeProfile.userDataDir,
        profileDirectory: chromeProfile.profileDirectory,
        headless: false
      })

      service.setProgressCallback((progress) => {
        emitAutomationProgress(progress)
      })

      // Determine output path
      let outputPath = outputsPath
      if (task.customFolderPath) {
        outputPath = task.customFolderPath
      } else if (task.folderName) {
        outputPath = path.join(outputsPath, task.project.slug, task.folderName)
      } else {
        outputPath = path.join(outputsPath, task.project.slug, `task-${task.id.slice(0, 8)}`)
      }

      const taskConfig: TaskConfig = {
        taskId: task.id,
        prompt: task.prompt,
        conversationUrl: await resolveTaskConversationUrl(task.projectId, task.category),
        referenceImagePath: task.referenceImagePath || undefined,
        referenceImagePaths: task.referenceImages?.map(ri => ri.image.path) || undefined,
        outputCount: task.outputCount
      }

      const result = await service.runTask(taskConfig, outputPath, tempDownloadPath)

      await service.stop()

      const finalState = await updateTaskAfterRun(taskId, result)
      if (finalState.status === 'DONE') {
        queueState.completedCount++
      } else if (finalState.status === 'FAILED') {
        queueState.failedCount++
      }

      // Record run
      await prisma.run.create({
        data: {
          taskId,
          status: result.success ? 'SUCCESS' : 'FAILED',
          completedAt: new Date(),
          errorMessage: result.error,
          assetsGenerated: result.assetsGenerated,
          runLog: JSON.stringify(result)
        }
      })

      automationState = {
        step: result.success ? 'COMPLETE' : 'ERROR',
        message: result.success 
          ? `Completed! Generated ${result.assetsGenerated} images` 
          : `Failed: ${result.error}`,
        progress: 100,
        assetsGenerated: result.assetsGenerated,
        currentTaskName: ''
      }
      emitQueueUpdate()

      return result
    } catch (error) {
      log.error('Failed to run task:', error)
      throw error
    }
  })

  // Complete current task (called after automation)
  ipcMain.handle('runner:completeTask', async (_, taskId: string, success: boolean) => {
    try {
      if (success) {
        await prisma.task.update({
          where: { id: taskId },
          data: { status: 'DONE' }
        })
        queueState.completedCount++
      } else {
        const finalState = await updateTaskAfterRun(taskId, { success: false, errorCode: 'EXECUTION_FAILED' })
        if (finalState.status === 'FAILED') {
          queueState.failedCount++
        }
      }
      
      queueState.currentTaskId = null

      // Check for next task if running
      if (queueState.isRunning && !queueState.isPaused && stopReason !== 'USER_STOPPED') {
        const nextTask = await prisma.task.findFirst({
          where: { status: 'QUEUED' },
          orderBy: { createdAt: 'asc' }
        })
        
        if (nextTask) {
          await prisma.task.update({
            where: { id: nextTask.id },
            data: { status: 'RUNNING' }
          })
          queueState.currentTaskId = nextTask.id
        } else {
          queueState.isRunning = false
          automationState.message = 'Queue completed'
        }
      }
      
      emitQueueUpdate()
      return queueState
    } catch (error) {
      log.error('Failed to complete task:', error)
      throw error
    }
  })
}

// Background automation loop
async function runAutomationLoop(
  chromeUserDataDir: string,
  chromeProfileDirectory: string | undefined,
  cookieFilePath: string,
  tempDownloadPath: string,
  outputsPath: string
) {
  log.info('Starting automation loop...')

  // Create automation service
  automationService = new ChatGPTAutomationService({
    profilePath: chromeUserDataDir,
    userDataDir: chromeUserDataDir,
    profileDirectory: chromeProfileDirectory,
    cookieFilePath: cookieFilePath || undefined,
    headless: false
  })

  automationService.setProgressCallback((progress) => {
    emitAutomationProgress(progress)
  })

  try {
    await automationService.initialize()

    while (queueState.isRunning && !queueState.isPaused) {
      // Find next queued task
      const nextTask = await prisma.task.findFirst({
        where: { status: 'QUEUED' },
        orderBy: { createdAt: 'asc' },
        include: { project: true, referenceImages: { include: { image: true } } }
      })

      if (!nextTask) {
        log.info('No more queued tasks')
        break
      }

      // Mark as running
      await prisma.task.update({
        where: { id: nextTask.id },
        data: { status: 'RUNNING' }
      })
      queueState.currentTaskId = nextTask.id
      automationState.currentTaskName = nextTask.name
      emitQueueUpdate()

      // Determine output path
      let outputPath = outputsPath
      if (nextTask.customFolderPath) {
        outputPath = nextTask.customFolderPath
      } else if (nextTask.folderName) {
        outputPath = path.join(outputsPath, nextTask.project.slug, nextTask.folderName)
      } else {
        outputPath = path.join(outputsPath, nextTask.project.slug, `task-${nextTask.id.slice(0, 8)}`)
      }

      // Run the task
      const taskConfig: TaskConfig = {
        taskId: nextTask.id,
        prompt: nextTask.prompt,
        conversationUrl: await resolveTaskConversationUrl(nextTask.projectId, nextTask.category),
        referenceImagePath: nextTask.referenceImagePath || undefined,
        referenceImagePaths: nextTask.referenceImages?.map(ri => ri.image.path) || undefined,
        outputCount: nextTask.outputCount
      }

      const result = await automationService.runTask(taskConfig, outputPath, tempDownloadPath)

      const userStopped = stopReason === 'USER_STOPPED' || result.errorCode === 'USER_STOPPED'

      // Record run
      await prisma.run.create({
        data: {
          taskId: nextTask.id,
          status: result.success ? 'SUCCESS' : userStopped ? 'USER_STOPPED' : 'FAILED',
          completedAt: new Date(),
          errorMessage: result.error,
          assetsGenerated: result.assetsGenerated,
          runLog: JSON.stringify(result)
        }
      })

      // Update task status. Reload current status first to avoid overwriting
      // intervention states set by stopQueue while runTask was unwinding.
      const finalState = await updateTaskAfterRun(nextTask.id, result, { userStopped })
      if (finalState.status === 'DONE') {
        queueState.completedCount++
      } else if (finalState.status === 'FAILED') {
        queueState.failedCount++
      }

      queueState.currentTaskId = null
      emitQueueUpdate()

      if (userStopped || stopReason === 'USER_STOPPED') {
        break
      }

      // Small delay between tasks
      await new Promise(resolve => setTimeout(resolve, 1000))
    }
  } catch (error) {
    log.error('Automation loop error:', error)
    automationState.message = `Error: ${error}`
    emitQueueUpdate()
  } finally {
    if (automationService) {
      await automationService.stop()
      automationService = null
    }
    queueState.isRunning = false
    emitQueueUpdate()
  }
}
