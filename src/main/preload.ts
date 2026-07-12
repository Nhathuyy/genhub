import { contextBridge, ipcRenderer } from 'electron'

// Expose protected methods to renderer process via contextBridge
contextBridge.exposeInMainWorld('electronAPI', {
  // Storage paths
  getStoragePaths: () => ipcRenderer.invoke('get-storage-paths'),

  // Shell operations
  openFolder: (folderPath: string) => ipcRenderer.invoke('open-folder', folderPath),
  openUrl: (url: string) => ipcRenderer.invoke('open-url', url),
  openChrome: (profilePath: string, url?: string) => ipcRenderer.invoke('open-chrome', profilePath, url),
  showItemInFolder: (filePath: string) => ipcRenderer.invoke('show-item-in-folder', filePath),
  showOpenDialog: (options: any) => ipcRenderer.invoke('dialog:showOpenDialog', options),

  // Project operations
  getProjects: () => ipcRenderer.invoke('project:getAll'),
  getProject: (id: string) => ipcRenderer.invoke('project:get', id),
  createProject: (data: any) => ipcRenderer.invoke('project:create', data),
  updateProject: (id: string, data: any) => ipcRenderer.invoke('project:update', id, data),
  deleteProject: (id: string) => ipcRenderer.invoke('project:delete', id),
  openProjectFolder: (id: string) => ipcRenderer.invoke('project:openFolder', id),

  // Chat session operations
  getChatSessions: (projectId: string) => ipcRenderer.invoke('chat-session:getAll', projectId),
  getChatSessionByCategory: (projectId: string, category: string) => ipcRenderer.invoke('chat-session:getByCategory', projectId, category),
  upsertChatSession: (data: any) => ipcRenderer.invoke('chat-session:upsert', data),
  deleteChatSession: (id: string) => ipcRenderer.invoke('chat-session:delete', id),
  parseChatGptUrl: (url: string) => ipcRenderer.invoke('chat-session:parseUrl', url),
  markChatSessionUsed: (id: string) => ipcRenderer.invoke('chat-session:markUsed', id),

  // Task operations
  getTasks: (projectId?: string) => ipcRenderer.invoke('task:getAll', projectId),
  getTask: (id: string) => ipcRenderer.invoke('task:get', id),
  createTask: (data: any) => ipcRenderer.invoke('task:create', data),
  updateTask: (id: string, data: any) => ipcRenderer.invoke('task:update', id, data),
  deleteTask: (id: string) => ipcRenderer.invoke('task:delete', id),
  duplicateTask: (id: string) => ipcRenderer.invoke('task:duplicate', id),
  retryTask: (id: string) => ipcRenderer.invoke('task:retry', id),
  requeueTask: (id: string) => ipcRenderer.invoke('task:requeue', id),
  updateTaskStatus: (id: string, status: string) => ipcRenderer.invoke('task:updateStatus', id, status),

  // File operations
  uploadFile: (projectId: string, file: any) => ipcRenderer.invoke('file:upload', projectId, file),
  copyImageToStorage: (sourcePath: string, projectId: string) => ipcRenderer.invoke('file:copyImage', sourcePath, projectId),
  deleteFile: (filePath: string) => ipcRenderer.invoke('file:delete', filePath),
  deleteAssets: (assetIds: string[]) => ipcRenderer.invoke('asset:deleteMany', assetIds),
  getFileInfo: (filePath: string) => ipcRenderer.invoke('file:getInfo', filePath),
  readFileAsBase64: (filePath: string) => ipcRenderer.invoke('file:readBase64', filePath),

  // XLSX operations
  importXlsx: (filePath: string) => ipcRenderer.invoke('xlsx:import', filePath),
  exportXlsx: (tasks: any[], outputPath: string) => ipcRenderer.invoke('xlsx:export', tasks, outputPath),
  exportTemplate: (outputPath: string) => ipcRenderer.invoke('xlsx:exportTemplate', outputPath),

  // Runner operations
  getQueueStatus: () => ipcRenderer.invoke('runner:getQueueStatus'),
  getAutomationState: () => ipcRenderer.invoke('runner:getAutomationState'),
  startQueue: () => ipcRenderer.invoke('runner:startQueue'),
  pauseQueue: () => ipcRenderer.invoke('runner:pauseQueue'),
  resumeQueue: () => ipcRenderer.invoke('runner:resumeQueue'),
  stopQueue: () => ipcRenderer.invoke('runner:stopQueue'),
  retryFailed: () => ipcRenderer.invoke('runner:retryFailed'),
  runTask: (taskId: string) => ipcRenderer.invoke('runner:runTask', taskId),

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (settings: any) => ipcRenderer.invoke('settings:update', settings),
  importCookieJson: () => ipcRenderer.invoke('browser-session:importCookieJson'),
  verifyManagedProfileLogin: () => ipcRenderer.invoke('browser-session:verifyManagedProfile'),
  removeChatGptSession: () => ipcRenderer.invoke('browser-session:removeChatGptSession'),

  // Event listeners
  onQueueUpdate: (callback: (data: any) => void) => {
    ipcRenderer.on('queue:update', (_, data) => callback(data))
    return () => ipcRenderer.removeAllListeners('queue:update')
  },
  onTaskUpdate: (callback: (data: any) => void) => {
    ipcRenderer.on('task:update', (_, data) => callback(data))
    return () => ipcRenderer.removeAllListeners('task:update')
  },
  onDownloadComplete: (callback: (data: any) => void) => {
    ipcRenderer.on('download:complete', (_, data) => callback(data))
    return () => ipcRenderer.removeAllListeners('download:complete')
  }
})

// Type definitions for renderer
export interface StoragePaths {
  storagePath: string
  browserProfilePath: string
  uploadsPath: string
  outputsPath: string
  exportsPath: string
  tempDownloadsPath: string
}

export interface Project {
  id: string
  name: string
  slug: string
  niche: string
  description: string
  outputRoot: string
  createdAt: string
  updatedAt: string
}

export interface CreateProjectData {
  name: string
  niche: string
  description?: string
  outputRoot?: string
}

export interface Task {
  id: string
  projectId: string
  name: string
  prompt: string
  status: string
  referenceImageId?: string
  referenceImagePath?: string
  referenceImagePaths?: string[]
  outputCount: number
  styleDirection?: string
  category?: string
  editInstruction?: string
  folderName?: string
  note?: string
  customFolderPath?: string
  createdAt: string
  updatedAt: string
}

export interface CreateTaskData {
  projectId: string
  name: string
  prompt?: string
  referenceImagePath?: string
  referenceImagePaths?: string[]
  category?: string
  styleDirection?: string
  outputCount?: number
  editInstruction?: string
  folderName?: string
  note?: string
  customFolderPath?: string
}

export interface FileInfo {
  filename: string
  path: string
  size?: number
  mimeType?: string
}

export interface XlsxRow {
  name: string
  prompt: string
  category?: string
  styleDirection?: string
  outputCount?: number
}

export interface QueueStatus {
  isRunning: boolean
  isPaused: boolean
  currentTaskId?: string
  queueLength: number
  completedCount: number
  failedCount: number
  step?: string
  message?: string
  progress?: number
}

export interface AutomationState {
  isRunning: boolean
  isPaused: boolean
  currentTaskId?: string
  currentStep?: string
  message?: string
}

export interface RunResult {
  success: boolean
  assetsGenerated: number
  error?: string
  runId?: string
}

export interface AppSettings {
  browserProfilePath: string
  cookieFilePath: string
  downloadFolder: string
  defaultOutputRoot: string
  runMode: 'MANUAL' | 'SEMI_AUTO' | 'SUPERVISED'
  maxWaitMinutes: number
  delayBetweenTasks: number
  stableWaitSeconds: number
  partialStableSeconds: number
  autoDownload: boolean
  autoRename: boolean
  folderPattern: string
}

export type BrowserLoginStatus =
  | 'LOGGED_IN'
  | 'LOGIN_REQUIRED'
  | 'SESSION_EXPIRED'
  | 'CHALLENGE_REQUIRED'
  | 'INVALID_FILE'
  | 'UNSUPPORTED_FORMAT'
  | 'NO_SUPPORTED_COOKIES'
  | 'PROFILE_LOCKED'
  | 'UNKNOWN_STATE'

export interface BrowserSessionResult {
  status: BrowserLoginStatus
  importedCount?: number
  keptDomains?: string[]
  message?: string
}

export interface ElectronAPI {
  getStoragePaths: () => Promise<StoragePaths>
  openFolder: (folderPath: string) => Promise<{ success: boolean; error?: string }>
  openUrl: (url: string) => Promise<{ success: boolean; error?: string }>
  openChrome: (profilePath: string, url?: string) => Promise<{ success: boolean; error?: string }>
  showItemInFolder: (filePath: string) => Promise<{ success: boolean }>
  showOpenDialog: (options: any) => Promise<{ canceled: boolean; filePaths: string[] }>
  getProjects: () => Promise<Project[]>
  getProject: (id: string) => Promise<Project | null>
  createProject: (data: CreateProjectData) => Promise<Project>
  updateProject: (id: string, data: Partial<Project>) => Promise<Project>
  deleteProject: (id: string) => Promise<void>
  openProjectFolder: (id: string) => Promise<void>
  getChatSessions: (projectId: string) => Promise<any[]>
  getChatSessionByCategory: (projectId: string, category: string) => Promise<any | null>
  upsertChatSession: (data: { projectId: string; category: string; conversationUrl: string; description?: string }) => Promise<{ success: boolean; session?: any; error?: string }>
  deleteChatSession: (id: string) => Promise<{ success: boolean; error?: string }>
  parseChatGptUrl: (url: string) => Promise<{ gptId: string | null; conversationId: string | null; isValid: boolean }>
  markChatSessionUsed: (id: string) => Promise<{ success: boolean }>
  getTasks: (projectId?: string) => Promise<Task[]>
  getTask: (id: string) => Promise<Task | null>
  createTask: (data: CreateTaskData) => Promise<Task>
  updateTask: (id: string, data: Partial<Task>) => Promise<Task>
  deleteTask: (id: string) => Promise<void>
  duplicateTask: (id: string) => Promise<Task>
  retryTask: (id: string) => Promise<Task>
  requeueTask: (id: string) => Promise<Task>
  updateTaskStatus: (id: string, status: string) => Promise<Task>
  uploadFile: (projectId: string, file: any) => Promise<FileInfo>
  copyImageToStorage: (sourcePath: string, projectId: string) => Promise<FileInfo>
  deleteFile: (filePath: string) => Promise<void>
  deleteAssets: (assetIds: string[]) => Promise<{ deletedCount: number }>
  getFileInfo: (filePath: string) => Promise<FileInfo>
  readFileAsBase64: (filePath: string) => Promise<string>
  importXlsx: (filePath: string) => Promise<XlsxRow[]>
  exportXlsx: (tasks: any[], outputPath: string) => Promise<void>
  exportTemplate: (outputPath: string) => Promise<void>
  getQueueStatus: () => Promise<QueueStatus>
  getAutomationState: () => Promise<AutomationState>
  startQueue: () => Promise<void>
  pauseQueue: () => Promise<void>
  resumeQueue: () => Promise<void>
  stopQueue: () => Promise<void>
  retryFailed: () => Promise<void>
  runTask: (taskId: string) => Promise<RunResult>
  getSettings: () => Promise<AppSettings>
  updateSettings: (settings: Partial<AppSettings>) => Promise<AppSettings>
  importCookieJson: () => Promise<BrowserSessionResult>
  verifyManagedProfileLogin: () => Promise<BrowserSessionResult>
  removeChatGptSession: () => Promise<BrowserSessionResult>
  onQueueUpdate: (callback: (data: any) => void) => () => void
  onTaskUpdate: (callback: (data: any) => void) => () => void
  onDownloadComplete: (callback: (data: any) => void) => () => void
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
