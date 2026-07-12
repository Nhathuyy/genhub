import type { WorkerMascotStatus } from './mascot.types'

export function mapWorkerStatusToMascotStatus(workerStatus?: string): WorkerMascotStatus {
  switch ((workerStatus || 'IDLE').toUpperCase()) {
    case 'UPLOAD_IMAGE':
    case 'UPLOADING':
    case 'SUBMITTING':
    case 'FILL_PROMPT':
    case 'NAVIGATE':
    case 'OPEN_BROWSER':
    case 'INIT':
      return 'working'
    case 'GENERATE':
    case 'GENERATING':
      return 'waiting'
    case 'CHECKING':
    case 'CHECKING_GENERATION':
      return 'checking'
    case 'DOWNLOAD':
    case 'DOWNLOADING':
      return 'downloading'
    case 'COMPLETE':
    case 'DONE':
    case 'SAVE':
      return 'success'
    case 'NEED_REVIEW':
      return 'warning'
    case 'ERROR':
    case 'FAILED':
      return 'error'
    case 'COOLDOWN':
    case 'PAUSED':
      return 'resting'
    case 'IDLE':
    default:
      return 'idle'
  }
}
