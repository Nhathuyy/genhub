import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card'
import { StatusPill } from '../components/ui/StatusPill'
import { ProgressBar } from '../components/ui/ProgressBar'
import { Button } from '../components/ui/Button'
import { useNavigate } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { 
  FolderOpen, 
  CheckSquare, 
  PlayCircle, 
  Image, 
  Clock,
  AlertCircle,
  Upload,
  RefreshCw
} from 'lucide-react'

interface StatsCardProps {
  title: string
  value: string | number
  icon: React.ReactNode
  color: 'blue' | 'pink' | 'yellow' | 'green'
  helper?: string
}

function StatsCard({ title, value, icon, color, helper }: StatsCardProps) {
  const colorClasses = {
    blue: 'card-blue',
    pink: 'card-pink',
    yellow: 'card-yellow',
    green: 'card-green'
  }

  return (
    <Card className={`card-${colorClasses[color]} border-3 border-border-dark`}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold text-text-main">{title}</CardTitle>
          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center border-2 border-border-dark">
            {icon}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-bold text-text-main">{value}</p>
        {helper && (
          <p className="text-xs text-gray-600 mt-1">{helper}</p>
        )}
      </CardContent>
    </Card>
  )
}

type DashboardProject = {
  id: string
  name: string
  createdAt: string
  _count?: { tasks?: number }
}

type DashboardTask = {
  id: string
  name: string
  status: string
  createdAt: string
  updatedAt: string
  project?: { name?: string }
  assets?: unknown[]
}

function formatRelativeTime(value?: string) {
  if (!value) return ''

  const date = new Date(value)
  const diffMs = Date.now() - date.getTime()
  const diffMinutes = Math.max(0, Math.floor(diffMs / 60000))

  if (diffMinutes < 1) return 'just now'
  if (diffMinutes < 60) return `${diffMinutes} min ago`

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`

  const diffDays = Math.floor(diffHours / 24)
  return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`
}

function getActivityLabel(status: string) {
  switch (status) {
    case 'DONE':
      return 'Task completed'
    case 'RUNNING':
      return 'Task running'
    case 'QUEUED':
      return 'Task queued'
    case 'FAILED':
      return 'Task failed'
    case 'READY':
      return 'Task ready'
    default:
      return 'Task updated'
  }
}

export function Dashboard() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<DashboardProject[]>([])
  const [tasks, setTasks] = useState<DashboardTask[]>([])
  const [queueStatus, setQueueStatus] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [actionError, setActionError] = useState<string | null>(null)
  const [isStartingQueue, setIsStartingQueue] = useState(false)

  const loadDashboard = async () => {
    setIsLoading(true)
    setActionError(null)
    try {
      const [loadedProjects, loadedTasks, loadedQueueStatus] = await Promise.all([
        window.electronAPI.getProjects(),
        window.electronAPI.getTasks(),
        window.electronAPI.getQueueStatus()
      ])

      setProjects(loadedProjects as DashboardProject[])
      setTasks(loadedTasks as DashboardTask[])
      setQueueStatus(loadedQueueStatus)
    } catch (error) {
      console.error('Failed to load dashboard:', error)
      setActionError(error instanceof Error ? error.message : 'Failed to load dashboard data')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()

    const removeQueueListener = window.electronAPI.onQueueUpdate((status) => {
      setQueueStatus(status)
      loadDashboard()
    })
    const removeTaskListener = window.electronAPI.onTaskUpdate(() => {
      loadDashboard()
    })
    const removeDownloadListener = window.electronAPI.onDownloadComplete(() => {
      loadDashboard()
    })

    return () => {
      removeQueueListener()
      removeTaskListener()
      removeDownloadListener()
    }
  }, [])

  const stats = useMemo(() => {
    const countByStatus = (status: string) => tasks.filter((task) => task.status === status).length

    return {
      projects: projects.length,
      tasksTotal: tasks.length,
      tasksQueued: countByStatus('QUEUED'),
      tasksRunning: countByStatus('RUNNING'),
      tasksDone: countByStatus('DONE'),
      tasksFailed: countByStatus('FAILED'),
      imagesGenerated: tasks.reduce((total, task) => total + (task.assets?.length || 0), 0)
    }
  }, [projects, tasks])

  const progressValue = stats.tasksTotal > 0
    ? Math.round(((stats.tasksDone + stats.tasksFailed) / stats.tasksTotal) * 100)
    : 0

  const recentActivity = useMemo(() => {
    return [...tasks]
      .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())
      .slice(0, 6)
      .map((task) => ({
        id: task.id,
        action: getActivityLabel(task.status),
        name: task.name,
        projectName: task.project?.name,
        time: formatRelativeTime(task.updatedAt || task.createdAt),
        status: task.status
      }))
  }, [tasks])

  const startQueue = async () => {
    setActionError(null)
    setIsStartingQueue(true)
    try {
      await window.electronAPI.startQueue()
      navigate('/runner')
    } catch (error) {
      console.error('Failed to start queue:', error)
      setActionError(error instanceof Error ? error.message : 'Failed to start queue')
    } finally {
      setIsStartingQueue(false)
    }
  }

  const importXlsx = async () => {
    setActionError(null)
    try {
      const result = await window.electronAPI.showOpenDialog({
        title: 'Import XLSX',
        filters: [{ name: 'Excel files', extensions: ['xlsx', 'xls'] }],
        properties: ['openFile']
      })

      if (result.canceled || !result.filePaths[0]) return

      const rows = await window.electronAPI.importXlsx(result.filePaths[0])
      alert(`Imported ${rows.length} rows from XLSX`)
    } catch (error) {
      console.error('Import failed:', error)
      setActionError(error instanceof Error ? error.message : 'Failed to import XLSX file')
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-text-main">Welcome to ChatGPT Image Studio</h1>
        <p className="text-gray-500 mt-1">Your Windows desktop app for AI image generation workflow</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatsCard
          title="Projects"
          value={stats.projects}
          icon={<FolderOpen size={20} className="text-blue-600" />}
          color="blue"
          helper={isLoading ? 'Loading...' : `${stats.tasksTotal} total task${stats.tasksTotal === 1 ? '' : 's'}`}
        />
        <StatsCard
          title="Tasks in Queue"
          value={stats.tasksQueued}
          icon={<Clock size={20} className="text-yellow-600" />}
          color="yellow"
          helper={queueStatus?.isRunning ? 'Queue is running' : 'Waiting to run'}
        />
        <StatsCard
          title="Running Now"
          value={stats.tasksRunning}
          icon={<PlayCircle size={20} className="text-green-600" />}
          color="green"
          helper={queueStatus?.isPaused ? 'Paused' : queueStatus?.isRunning ? 'Active now' : 'Not running'}
        />
        <StatsCard
          title="Images Generated"
          value={stats.imagesGenerated}
          icon={<Image size={20} className="text-pink-600" />}
          color="pink"
          helper="Saved assets"
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Queue Status */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PlayCircle className="text-primary" size={20} />
              Queue Status
            </CardTitle>
            <CardDescription>Current generation queue overview</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">{queueStatus?.isRunning ? 'Queue is running' : 'Queue is idle'}</p>
                <p className="text-sm text-gray-500">
                  {stats.tasksQueued} queued, {stats.tasksRunning} running
                </p>
              </div>
              <StatusPill status={queueStatus?.isRunning ? 'RUNNING' : queueStatus?.isPaused ? 'NEED_REVIEW' : 'READY'} />
            </div>
            <ProgressBar value={progressValue} color={stats.tasksFailed > 0 ? 'yellow' : 'green'} />
            <div className="flex justify-between text-sm text-gray-500">
              <span>Completed: {stats.tasksDone}</span>
              <span>Remaining: {stats.tasksQueued + stats.tasksRunning}</span>
              <span>Failed: {stats.tasksFailed}</span>
            </div>
            {actionError && (
              <p className="text-sm text-red-600">{actionError}</p>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button className="w-full justify-start" onClick={() => navigate('/projects')}>
              <FolderOpen size={18} />
              Manage Projects
            </Button>
            <Button variant="secondary" className="w-full justify-start" onClick={() => navigate('/input')}>
              <CheckSquare size={18} />
              Create Task
            </Button>
            <Button variant="secondary" className="w-full justify-start" onClick={importXlsx}>
              <Upload size={18} />
              Import XLSX
            </Button>
            <Button
              variant="secondary"
              className="w-full justify-start"
              onClick={startQueue}
              disabled={isStartingQueue || queueStatus?.isRunning || stats.tasksQueued === 0}
            >
              <PlayCircle size={18} />
              {isStartingQueue ? 'Starting...' : 'Start Queue'}
            </Button>
            <Button variant="ghost" className="w-full justify-start" onClick={loadDashboard}>
              <RefreshCw size={18} />
              Refresh
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock size={20} />
            Recent Activity
          </CardTitle>
        </CardHeader>
        <CardContent>
          {recentActivity.length === 0 ? (
            <div className="p-6 rounded-xl bg-gray-50 text-center text-sm text-gray-500">
              No recent task activity
            </div>
          ) : (
          <div className="space-y-4">
            {recentActivity.map((activity) => (
              <div key={activity.id} className="flex items-center gap-4 p-3 rounded-xl bg-gray-50">
                <div className={`
                  w-10 h-10 rounded-full flex items-center justify-center border-2 border-border-dark
                  ${activity.status === 'DONE' ? 'bg-green-soft' : ''}
                  ${activity.status === 'RUNNING' || activity.status === 'QUEUED' ? 'bg-yellow-soft' : ''}
                  ${activity.status === 'DRAFT' || activity.status === 'READY' ? 'bg-blue-soft' : ''}
                  ${activity.status === 'FAILED' ? 'bg-red-100' : ''}
                `}>
                  {activity.status === 'DONE' && <CheckSquare size={18} className="text-green-600" />}
                  {(activity.status === 'RUNNING' || activity.status === 'QUEUED') && <PlayCircle size={18} className="text-yellow-600" />}
                  {(activity.status === 'DRAFT' || activity.status === 'READY') && <AlertCircle size={18} className="text-blue-600" />}
                  {activity.status === 'FAILED' && <AlertCircle size={18} className="text-red-600" />}
                </div>
                <div className="flex-1">
                  <p className="font-medium text-sm">{activity.action}</p>
                  <p className="text-xs text-gray-500">
                    {activity.name}{activity.projectName ? ` · ${activity.projectName}` : ''}
                  </p>
                </div>
                <span className="text-xs text-gray-400">{activity.time}</span>
              </div>
            ))}
          </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
