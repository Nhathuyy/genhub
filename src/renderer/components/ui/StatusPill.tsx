type TaskStatus = 'DRAFT' | 'READY' | 'QUEUED' | 'RUNNING' | 'NEED_REVIEW' | 'DONE' | 'FAILED' | 'PAUSED' | 'STOPPED'

interface StatusPillProps {
  status: TaskStatus | string
  className?: string
}

const statusConfig: Record<string, { label: string; bgClass: string; textClass: string }> = {
  DRAFT: { label: 'Draft', bgClass: 'bg-gray-100', textClass: 'text-gray-700' },
  READY: { label: 'Ready', bgClass: 'bg-blue-soft', textClass: 'text-blue-700' },
  QUEUED: { label: 'Queued', bgClass: 'bg-yellow-soft', textClass: 'text-yellow-700' },
  RUNNING: { label: 'Running', bgClass: 'bg-green-soft', textClass: 'text-green-700' },
  NEED_REVIEW: { label: 'Need Review', bgClass: 'bg-pink-soft', textClass: 'text-pink-700' },
  DONE: { label: 'Done', bgClass: 'bg-primary', textClass: 'text-white' },
  FAILED: { label: 'Failed', bgClass: 'bg-red-100', textClass: 'text-red-700' },
  PAUSED: { label: 'Paused', bgClass: 'bg-orange-100', textClass: 'text-orange-700' },
  STOPPED: { label: 'Stopped', bgClass: 'bg-gray-200', textClass: 'text-gray-600' },
  PENDING: { label: 'Pending', bgClass: 'bg-gray-100', textClass: 'text-gray-600' },
}

export function StatusPill({ status, className }: StatusPillProps) {
  const config = statusConfig[status] || { label: status, bgClass: 'bg-gray-100', textClass: 'text-gray-700' }

  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border-2 border-border-dark ${config.bgClass} ${config.textClass} ${className || ''}`}
    >
      {config.label}
    </span>
  )
}
