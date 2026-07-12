import { ElectronAPI, QueueStatus, AutomationState, RunResult } from '../main/preload'

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}

export type { QueueStatus, AutomationState, RunResult }
