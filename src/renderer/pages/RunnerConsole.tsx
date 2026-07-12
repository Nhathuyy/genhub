import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Play, Pause, Square, RotateCcw, AlertCircle, CheckCircle, Loader2, Upload, Download, FileImage, Database, ExternalLink, Chrome, Globe } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { StatusPill } from '../components/ui/StatusPill'
import { ProgressBar } from '../components/ui/ProgressBar'
import { SessionLauncher } from '../components/SessionLauncher'
import {
  DEFAULT_WORKER_MASCOT_SETTINGS,
  WORKER_MASCOT_STORAGE_KEY,
  mapWorkerStatusToMascotStatus
} from '../features/worker-mascot'
import type { WorkerMascotPosition, WorkerMascotType } from '../features/worker-mascot'

const LazyWorkerMascotLayer = lazy(() =>
  import('../features/worker-mascot').then(module => ({ default: module.WorkerMascotLayer }))
)

interface QueueStatus {
  isRunning: boolean
  isPaused: boolean
  currentTaskId?: string
  queueLength: number
  completedCount: number
  failedCount: number
  step?: string
  message?: string
  progress?: number
  assetsGenerated?: number
  currentTaskName?: string
}

interface RunnerMascotSettings {
  enabled: boolean
  type: WorkerMascotType
  position: WorkerMascotPosition
  animationEnabled: boolean
}

const AUTOMATION_STEPS = [
  { id: 'IDLE', label: 'Idle', icon: null },
  { id: 'INIT', label: 'Initialize', icon: Loader2 },
  { id: 'OPEN_BROWSER', label: 'Open Browser', icon: null },
  { id: 'NAVIGATE', label: 'Navigate', icon: Upload },
  { id: 'FILL_PROMPT', label: 'Fill Prompt', icon: null },
  { id: 'UPLOAD_IMAGE', label: 'Upload Image', icon: Upload },
  { id: 'GENERATE', label: 'Generate', icon: Loader2 },
  { id: 'DOWNLOAD', label: 'Download', icon: Download },
  { id: 'SAVE', label: 'Save', icon: Database },
  { id: 'COMPLETE', label: 'Complete', icon: CheckCircle },
  { id: 'ERROR', label: 'Error', icon: AlertCircle },
]

function loadMascotSettings(): RunnerMascotSettings {
  try {
    const raw = localStorage.getItem(WORKER_MASCOT_STORAGE_KEY)
    if (!raw) return DEFAULT_WORKER_MASCOT_SETTINGS

    return {
      ...DEFAULT_WORKER_MASCOT_SETTINGS,
      ...JSON.parse(raw)
    } as RunnerMascotSettings
  } catch {
    return DEFAULT_WORKER_MASCOT_SETTINGS
  }
}

export function RunnerConsole() {
  const [queueStatus, setQueueStatus] = useState<QueueStatus>({
    isRunning: false,
    isPaused: false,
    queueLength: 0,
    completedCount: 0,
    failedCount: 0,
    step: 'IDLE',
    message: 'Ready',
    progress: 0,
    assetsGenerated: 0,
    currentTaskName: ''
  })
  const [logs, setLogs] = useState<Array<{ time: string; type: string; message: string }>>([])
  const [mode, setMode] = useState<'MANUAL' | 'SEMI_AUTO' | 'SUPERVISED'>('SUPERVISED')
  const [isLoading, setIsLoading] = useState(false)
  const [isRetryingFailed, setIsRetryingFailed] = useState(false)
  const [mascotSettings, setMascotSettings] = useState<RunnerMascotSettings>(loadMascotSettings)

  useEffect(() => {
    loadStatus()
    
    const unsubscribe = window.electronAPI.onQueueUpdate((data: QueueStatus) => {
      setQueueStatus(data)
      addLog('info', data.message || 'Queue updated')
    })
    
    return unsubscribe
  }, [])

  useEffect(() => {
    localStorage.setItem(WORKER_MASCOT_STORAGE_KEY, JSON.stringify(mascotSettings))
  }, [mascotSettings])

  async function loadStatus() {
    try {
      const status = await window.electronAPI.getQueueStatus()
      setQueueStatus(status)
    } catch (error) {
      console.error('Failed to load queue status:', error)
    }
  }

  function addLog(type: string, message: string) {
    const time = new Date().toLocaleTimeString()
    setLogs(prev => [...prev.slice(-99), { time, type, message }])
  }

  async function handleStart() {
    setIsLoading(true)
    try {
      await window.electronAPI.startQueue()
      addLog('success', 'Queue started with automation')
      loadStatus()
    } catch (error) {
      console.error('Failed to start queue:', error)
      addLog('error', `Failed to start: ${error}`)
    } finally {
      setIsLoading(false)
    }
  }

  async function handlePause() {
    try {
      await window.electronAPI.pauseQueue()
      addLog('info', 'Queue paused')
      loadStatus()
    } catch (error) {
      console.error('Failed to pause queue:', error)
    }
  }

  async function handleResume() {
    try {
      await window.electronAPI.resumeQueue()
      addLog('info', 'Queue resumed')
      loadStatus()
    } catch (error) {
      console.error('Failed to resume queue:', error)
    }
  }

  async function handleStop() {
    try {
      await window.electronAPI.stopQueue()
      addLog('warning', 'Queue stopped')
      loadStatus()
    } catch (error) {
      console.error('Failed to stop queue:', error)
    }
  }

  async function handleRetryFailed() {
    if (isRetryingFailed) return

    setIsRetryingFailed(true)
    try {
      const result = await window.electronAPI.retryFailed() as any
      addLog('info', `Queued ${result?.retriedCount || 0} failed task(s) for retry`)
      loadStatus()
    } catch (error) {
      console.error('Failed to retry failed:', error)
    } finally {
      setIsRetryingFailed(false)
    }
  }

  const getCurrentStepIndex = () => {
    const step = queueStatus.step || 'IDLE'
    return AUTOMATION_STEPS.findIndex(s => s.id === step)
  }

  const getStatusColor = () => {
    if (queueStatus.step === 'ERROR') return 'red'
    if (queueStatus.step === 'COMPLETE') return 'green'
    if (queueStatus.isRunning && !queueStatus.isPaused) return 'primary'
    if (queueStatus.isPaused) return 'yellow'
    return 'gray'
  }

  const mascotWorkerStatus = queueStatus.isPaused ? 'PAUSED' : queueStatus.step || 'IDLE'
  const mascotStatus = useMemo(
    () => mapWorkerStatusToMascotStatus(mascotWorkerStatus),
    [mascotWorkerStatus]
  )

  return (
    <div className="relative space-y-6">
      {mascotSettings.enabled && (
        <Suspense fallback={null}>
          <LazyWorkerMascotLayer
            enabled={mascotSettings.enabled}
            animationEnabled={mascotSettings.animationEnabled}
            type={mascotSettings.type as WorkerMascotType}
            position={mascotSettings.position as WorkerMascotPosition}
            status={mascotStatus}
            workerId="worker-1"
            taskName={queueStatus.currentTaskName}
          />
        </Suspense>
      )}

      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-text-main">Runner Console</h1>
        <p className="text-gray-500 mt-1">Control the image generation queue with Playwright automation</p>
      </div>

      {/* Test Buttons for ChatGPT Plus */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Chrome className="text-primary" size={20} />
            Test - Open ChatGPT Plus
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Button 
              variant="secondary" 
              onClick={() => window.electronAPI.openUrl('https://chatgpt.com/?hpt=img')}
              className="flex-col h-auto py-3"
            >
              <ExternalLink size={20} />
              <span className="text-xs mt-1">URL: chatgpt.com/?hpt=img</span>
            </Button>
            <Button 
              variant="secondary" 
              onClick={() => window.electronAPI.openUrl('https://chatgpt.com/?model=gpt-4o')}
              className="flex-col h-auto py-3"
            >
              <ExternalLink size={20} />
              <span className="text-xs mt-1">URL: GPT-4o Model</span>
            </Button>
            <Button 
              variant="secondary" 
              onClick={() => window.electronAPI.openChrome('Default', 'https://chatgpt.com/?hpt=img')}
              className="flex-col h-auto py-3"
            >
              <Chrome size={20} />
              <span className="text-xs mt-1">Chrome Default</span>
            </Button>
            <Button 
              variant="secondary" 
              onClick={() => window.electronAPI.openChrome('Profile 71', 'https://chatgpt.com/?hpt=img')}
              className="flex-col h-auto py-3"
            >
              <Globe size={20} />
              <span className="text-xs mt-1">Chrome Profile 71</span>
            </Button>
            <Button 
              variant="secondary" 
              onClick={() => window.electronAPI.openChrome('Profile 71', 'https://chatgpt.com/?model=gpt-4o')}
              className="flex-col h-auto py-3"
            >
              <Globe size={20} />
              <span className="text-xs mt-1">Profile 71 + GPT-4o</span>
            </Button>
          </div>
          <SessionLauncher />

          <div className="mt-3 p-3 bg-yellow-soft rounded-xl border-2 border-yellow-400">
            <p className="text-sm font-semibold text-yellow-800">Quick Test:</p>
            <p className="text-xs text-yellow-700 mt-1">
              Try clicking the buttons above to open ChatGPT Plus in your Chrome browser.
              Make sure Chrome is running with your logged-in account.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Worker Mascot */}
      <Card>
        <CardHeader>
          <CardTitle>Worker Mascot</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={mascotSettings.enabled}
                onChange={(event) => setMascotSettings(prev => ({ ...prev, enabled: event.target.checked }))}
              />
              Enable Mascot
            </label>

            <label className="text-sm font-semibold">
              Mascot Type
              <select
                className="input mt-2"
                value={mascotSettings.type}
                onChange={(event) => setMascotSettings(prev => ({ ...prev, type: event.target.value as WorkerMascotType }))}
                disabled={!mascotSettings.enabled}
              >
                <option value="bot">Bot</option>
                <option value="dog">Dog</option>
                <option value="cat">Cat</option>
              </select>
            </label>

            <label className="text-sm font-semibold">
              Position
              <select
                className="input mt-2"
                value={mascotSettings.position}
                onChange={(event) => setMascotSettings(prev => ({ ...prev, position: event.target.value as WorkerMascotPosition }))}
                disabled={!mascotSettings.enabled}
              >
                <option value="bottom-right">Bottom right</option>
                <option value="dashboard-footer">Dashboard footer</option>
                <option value="worker-card">Worker card</option>
              </select>
            </label>

            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={mascotSettings.animationEnabled}
                onChange={(event) => setMascotSettings(prev => ({ ...prev, animationEnabled: event.target.checked }))}
                disabled={!mascotSettings.enabled}
              />
              Animation Enabled
            </label>
          </div>
          <p className="mt-3 text-xs text-gray-500">
            Mascot is UI-only and reads runner status without sending commands.
          </p>
        </CardContent>
      </Card>

      {/* Control Panel */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Play className="text-primary" size={20} />
            Queue Control
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-4 mb-6">
            {!queueStatus.isRunning ? (
              <Button onClick={handleStart} disabled={isLoading || queueStatus.queueLength === 0}>
                {isLoading ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <Play size={20} />
                )}
                Start Queue
              </Button>
            ) : queueStatus.isPaused ? (
              <>
                <Button onClick={handleResume}>
                  <Play size={20} />
                  Resume
                </Button>
                <Button variant="secondary" onClick={handleStop}>
                  <Square size={20} />
                  Stop
                </Button>
              </>
            ) : (
              <>
                <Button variant="secondary" onClick={handlePause}>
                  <Pause size={20} />
                  Pause
                </Button>
                <Button variant="secondary" onClick={handleStop}>
                  <Square size={20} />
                  Stop After Current
                </Button>
              </>
            )}
            <Button variant="secondary" onClick={handleRetryFailed} disabled={isRetryingFailed}>
              <RotateCcw size={20} />
              {isRetryingFailed ? 'Queueing...' : 'Queue Failed'}
            </Button>
          </div>

          {/* Status */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-blue-soft rounded-xl p-4 border-2 border-border-dark">
              <p className="text-sm text-gray-600">Status</p>
              <StatusPill 
                status={queueStatus.isRunning 
                  ? queueStatus.isPaused ? 'PAUSED' : 'RUNNING'
                  : 'STOPPED'
                } 
              />
            </div>
            <div className="bg-yellow-soft rounded-xl p-4 border-2 border-border-dark">
              <p className="text-sm text-gray-600">In Queue</p>
              <p className="text-2xl font-bold">{queueStatus.queueLength}</p>
            </div>
            <div className="bg-green-soft rounded-xl p-4 border-2 border-border-dark">
              <p className="text-sm text-gray-600">Completed</p>
              <p className="text-2xl font-bold text-green-600">{queueStatus.completedCount}</p>
            </div>
            <div className="bg-pink-soft rounded-xl p-4 border-2 border-border-dark">
              <p className="text-sm text-gray-600">Failed</p>
              <p className="text-2xl font-bold text-red-500">{queueStatus.failedCount}</p>
            </div>
            <div className="bg-purple-soft rounded-xl p-4 border-2 border-border-dark">
              <p className="text-sm text-gray-600">Images Generated</p>
              <p className="text-2xl font-bold text-purple-600">{queueStatus.assetsGenerated || 0}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Automation Progress */}
      {(queueStatus.isRunning || queueStatus.step !== 'IDLE') && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Loader2 className={`text-primary ${queueStatus.isRunning && !queueStatus.isPaused ? 'animate-spin' : ''}`} size={20} />
              Automation Progress
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Current Task */}
            {queueStatus.currentTaskName && (
              <div className="mb-4 p-3 bg-blue-soft rounded-xl border-2 border-border-dark">
                <p className="text-sm text-gray-600">Current Task</p>
                <p className="font-semibold text-text-main">{queueStatus.currentTaskName}</p>
              </div>
            )}

            {/* Step Indicator */}
            <div className="mb-4">
              <div className="flex flex-wrap gap-2">
                {AUTOMATION_STEPS.filter(s => s.id !== 'IDLE').map((step, index) => {
                  const currentIndex = getCurrentStepIndex()
                  const isActive = index === currentIndex
                  const isComplete = index < currentIndex
                  const StepIcon = step.icon

                  return (
                    <div
                      key={step.id}
                      className={`
                        flex items-center gap-2 px-3 py-2 rounded-lg border-2 transition-all
                        ${isActive ? 'bg-primary text-white border-primary' : ''}
                        ${isComplete ? 'bg-green-100 text-green-700 border-green-300' : ''}
                        ${!isActive && !isComplete ? 'bg-gray-100 text-gray-400 border-gray-200' : ''}
                      `}
                    >
                      {StepIcon && (
                        <StepIcon size={14} className={isActive ? 'animate-spin' : ''} />
                      )}
                      <span className="text-sm font-medium">{step.label}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mb-4">
              <div className="flex justify-between text-sm mb-2">
                <span className="font-medium">{queueStatus.message || 'Processing...'}</span>
                <span>{Math.round(queueStatus.progress || 0)}%</span>
              </div>
              <ProgressBar 
                value={queueStatus.progress || 0}
                color={getStatusColor() as any}
              />
            </div>

            {/* Assets Counter */}
            {(queueStatus.assetsGenerated ?? 0) > 0 && (
              <div className="flex items-center gap-2 text-green-600">
                <FileImage size={16} />
                <span className="text-sm font-medium">{queueStatus.assetsGenerated} images saved</span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Run Mode */}
      <Card>
        <CardHeader>
          <CardTitle>Automation Mode</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            {[
              { id: 'MANUAL', label: 'Manual Assist', desc: 'Open ChatGPT, copy prompt, user controls everything' },
              { id: 'SEMI_AUTO', label: 'Semi Auto', desc: 'Auto fill prompt, wait for user confirm' },
              { id: 'SUPERVISED', label: 'Supervised Auto', desc: 'Auto fill and send, monitor for results' },
            ].map((m) => (
              <button
                key={m.id}
                className={`
                  flex-1 min-w-[200px] p-4 rounded-xl border-3 text-left transition-all
                  ${mode === m.id 
                    ? 'bg-primary text-white border-primary shadow-card' 
                    : 'bg-white text-text-main border-border-dark hover:shadow-card'
                  }
                `}
                onClick={() => setMode(m.id as any)}
              >
                <p className="font-semibold">{m.label}</p>
                <p className={`text-xs mt-1 ${mode === m.id ? 'text-white/80' : 'text-gray-500'}`}>
                  {m.desc}
                </p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Log Console */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertCircle size={20} />
            Console Log
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="bg-gray-900 rounded-xl p-4 h-64 overflow-y-auto font-mono text-sm">
            {logs.length === 0 ? (
              <p className="text-gray-500">No logs yet. Start the queue to see activity.</p>
            ) : (
              logs.map((log, i) => (
                <div key={i} className="flex gap-3 mb-1">
                  <span className="text-gray-500">[{log.time}]</span>
                  <span className={`
                    ${log.type === 'error' ? 'text-red-400' : ''}
                    ${log.type === 'success' ? 'text-green-400' : ''}
                    ${log.type === 'warning' ? 'text-yellow-400' : ''}
                    ${log.type === 'info' ? 'text-blue-400' : ''}
                  `}>
                    {log.message}
                  </span>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
