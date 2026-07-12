import type { WorkerMascotPosition, WorkerMascotStatus, WorkerMascotType } from './mascot.types'

export const WORKER_MASCOT_STORAGE_KEY = 'workerMascot.settings.v1'

export const DEFAULT_WORKER_MASCOT_SETTINGS = {
  enabled: false,
  type: 'bot' as WorkerMascotType,
  position: 'bottom-right' as WorkerMascotPosition,
  animationEnabled: true
}

export const MASCOT_STATUS_LABELS: Record<WorkerMascotStatus, string> = {
  idle: 'Idle',
  working: 'Working',
  waiting: 'Waiting',
  checking: 'Checking',
  downloading: 'Downloading',
  success: 'Done',
  warning: 'Needs review',
  error: 'Error',
  resting: 'Resting'
}

export const MASCOT_STATUS_CLASSES: Record<WorkerMascotStatus, string> = {
  idle: 'bg-slate-100 border-slate-400 text-slate-700',
  working: 'bg-blue-100 border-blue-500 text-blue-700',
  waiting: 'bg-yellow-soft border-yellow-500 text-yellow-700',
  checking: 'bg-purple-soft border-purple-500 text-purple-700',
  downloading: 'bg-pink-soft border-pink-500 text-pink-700',
  success: 'bg-green-soft border-green-500 text-green-700',
  warning: 'bg-orange-100 border-orange-500 text-orange-700',
  error: 'bg-red-100 border-red-500 text-red-700',
  resting: 'bg-gray-100 border-gray-400 text-gray-700'
}
