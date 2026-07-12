import { BrowserWindow, IpcMain } from 'electron'
import { z } from 'zod'
import log from 'electron-log'
import fs from 'fs'
import path from 'path'
import {
  importCookieJsonToManagedProfile,
  removeManagedProfileChatGptSession,
  verifyManagedProfileLogin
} from '../services/browser-session.service'

interface Paths {
  STORAGE_PATH: string
  BROWSER_PROFILE_PATH: string
}

const SETTINGS_FILE = 'settings.json'

const DefaultSettings = {
  browserProfilePath: '',
  cookieFilePath: '',
  downloadFolder: '',
  defaultOutputRoot: '',
  runMode: 'MANUAL' as const,
  maxWaitMinutes: 5,
  delayBetweenTasks: 2,
  stableWaitSeconds: 3,
  partialStableSeconds: 2,
  autoDownload: true,
  autoRename: true,
  folderPattern: '{project}/{task}'
}

// Settings validation schema
const UpdateSettingsSchema = z.object({
  browserProfilePath: z.string().optional(),
  cookieFilePath: z.string().optional(),
  downloadFolder: z.string().optional(),
  defaultOutputRoot: z.string().optional(),
  runMode: z.enum(['MANUAL', 'SEMI_AUTO', 'SUPERVISED']).optional(),
  maxWaitMinutes: z.number().min(1).max(60).optional(),
  delayBetweenTasks: z.number().min(0).max(300).optional(),
  stableWaitSeconds: z.number().min(1).max(30).optional(),
  partialStableSeconds: z.number().min(1).max(30).optional(),
  autoDownload: z.boolean().optional(),
  autoRename: z.boolean().optional(),
  folderPattern: z.string().optional()
})

export function registerSettingsHandlers(ipcMain: IpcMain, paths: Paths) {
  const { STORAGE_PATH, BROWSER_PROFILE_PATH } = paths
  const settingsPath = path.join(STORAGE_PATH, SETTINGS_FILE)

  // Load settings from file
  function loadSettings() {
    try {
      if (fs.existsSync(settingsPath)) {
        const data = fs.readFileSync(settingsPath, 'utf-8')
        return { ...DefaultSettings, ...JSON.parse(data) }
      }
    } catch (error) {
      log.error('Failed to load settings:', error)
    }
    return DefaultSettings
  }

  // Save settings to file
  function saveSettings(settings: any) {
    try {
      fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2))
      log.info('Settings saved')
    } catch (error) {
      log.error('Failed to save settings:', error)
      throw error
    }
  }

  // Get settings
  ipcMain.handle('settings:get', async () => {
    try {
      return loadSettings()
    } catch (error) {
      log.error('Failed to get settings:', error)
      throw error
    }
  })

  // Update settings
  ipcMain.handle('settings:update', async (_, updates: unknown) => {
    try {
      const validated = UpdateSettingsSchema.parse(updates)
      const currentSettings = loadSettings()
      const newSettings = { ...currentSettings, ...validated }
      saveSettings(newSettings)
      return newSettings
    } catch (error) {
      log.error('Failed to update settings:', error)
      throw error
    }
  })

  ipcMain.handle('browser-session:importCookieJson', async (event) => {
    try {
      const parentWindow = BrowserWindow.fromWebContents(event.sender)
      const result = await importCookieJsonToManagedProfile(parentWindow, BROWSER_PROFILE_PATH)
      if (result.status === 'LOGGED_IN') {
        const currentSettings = loadSettings()
        saveSettings({
          ...currentSettings,
          browserProfilePath: '',
          cookieFilePath: ''
        })
      }
      return result
    } catch (error) {
      log.error('Failed to import cookie JSON:', error instanceof Error ? error.message : String(error))
      return { status: 'UNKNOWN_STATE', message: 'Cookie import failed.' }
    }
  })

  ipcMain.handle('browser-session:verifyManagedProfile', async () => {
    try {
      return await verifyManagedProfileLogin(BROWSER_PROFILE_PATH)
    } catch (error) {
      log.error('Failed to verify managed profile:', error instanceof Error ? error.message : String(error))
      return { status: 'UNKNOWN_STATE', message: 'Could not verify login state.' }
    }
  })

  ipcMain.handle('browser-session:removeChatGptSession', async () => {
    try {
      return await removeManagedProfileChatGptSession(BROWSER_PROFILE_PATH)
    } catch (error) {
      log.error('Failed to remove ChatGPT session:', error instanceof Error ? error.message : String(error))
      return { status: 'UNKNOWN_STATE', message: 'Could not remove ChatGPT session.' }
    }
  })
}
