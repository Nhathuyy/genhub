import { memo } from 'react'
import { Bot } from 'lucide-react'
import { MASCOT_STATUS_CLASSES, MASCOT_STATUS_LABELS } from './mascot.config'
import type { WorkerMascotProps } from './mascot.types'

function WorkerMascotBase({
  status,
  type,
  enabled,
  animationEnabled,
  paused = false,
  workerId,
  taskName
}: WorkerMascotProps) {
  if (!enabled) return null

  const canAnimate = animationEnabled && !paused
  const statusClasses = MASCOT_STATUS_CLASSES[status]
  const typeLabel = type === 'bot' ? 'Bot' : type === 'dog' ? 'Dog' : 'Cat'

  return (
    <div
      className={`pointer-events-none select-none rounded-xl border-2 p-3 shadow-card ${statusClasses}`}
      aria-label={`Worker mascot ${MASCOT_STATUS_LABELS[status]}`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`relative flex h-12 w-12 items-center justify-center rounded-full border-2 border-border-dark bg-white ${
            canAnimate && status === 'working' ? 'animate-pulse' : ''
          } ${canAnimate && status === 'waiting' ? 'animate-bounce' : ''} ${!canAnimate ? '[animation-play-state:paused]' : ''}`}
        >
          <Bot size={26} className="text-text-main" />
          <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border border-white bg-primary" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide">{typeLabel} worker</p>
          <p className="text-sm font-semibold">{MASCOT_STATUS_LABELS[status]}</p>
          {(workerId || taskName) && (
            <p className="max-w-40 truncate text-xs opacity-75">
              {workerId || 'worker'}{taskName ? ` - ${taskName}` : ''}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

export const WorkerMascot = memo(WorkerMascotBase)
