export type WorkerMascotStatus =
  | 'idle'
  | 'working'
  | 'waiting'
  | 'checking'
  | 'downloading'
  | 'success'
  | 'warning'
  | 'error'
  | 'resting'

export type WorkerMascotType = 'bot' | 'dog' | 'cat'

export type WorkerMascotPosition = 'bottom-right' | 'dashboard-footer' | 'worker-card'

export interface WorkerMascotProps {
  status: WorkerMascotStatus
  type: WorkerMascotType
  enabled: boolean
  animationEnabled: boolean
  paused?: boolean
  workerId?: string
  taskName?: string
}

export interface WorkerMascotLayerProps extends WorkerMascotProps {
  position: WorkerMascotPosition
}
