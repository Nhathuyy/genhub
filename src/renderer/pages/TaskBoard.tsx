import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CheckSquare, Clock, PlayCircle, AlertCircle, CheckCircle, XCircle, Plus, MoreVertical, Edit2 } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { StatusPill } from '../components/ui/StatusPill'
import { Input, Textarea } from '../components/ui/Input'

interface Task {
  id: string
  projectId?: string
  name: string
  status: string
  prompt: string
  outputCount: number
  category?: string
  folderName?: string
  note?: string
  project?: { name: string; slug: string }
  referenceImagePath?: string | null
  referenceImages?: Array<{ image: { path: string; filename?: string } }>
  createdAt: string
}

const COLUMNS = [
  { id: 'DRAFT', label: 'Draft', icon: Edit2, color: 'gray' },
  { id: 'READY', label: 'Ready', icon: CheckSquare, color: 'blue' },
  { id: 'QUEUED', label: 'Queued', icon: Clock, color: 'yellow' },
  { id: 'RUNNING', label: 'Running', icon: PlayCircle, color: 'green' },
  { id: 'NEED_REVIEW', label: 'Need Review', icon: AlertCircle, color: 'pink' },
  { id: 'DONE', label: 'Done', icon: CheckCircle, color: 'primary' },
  { id: 'FAILED', label: 'Failed', icon: XCircle, color: 'red' },
] as const

const statusColors: Record<string, string> = {
  DRAFT: 'bg-gray-100',
  READY: 'bg-blue-soft',
  QUEUED: 'bg-yellow-soft',
  RUNNING: 'bg-green-soft',
  NEED_REVIEW: 'bg-pink-soft',
  DONE: 'bg-primary/10',
  FAILED: 'bg-red-100',
}

export function TaskBoard() {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [filterProject, setFilterProject] = useState<string>(projectId || '')
  const [activeColumn, setActiveColumn] = useState<string>('DRAFT')
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null)
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ name: '', category: '', folderName: '', note: '', prompt: '', referenceImagePaths: [] as string[] })

  useEffect(() => {
    loadTasks()
  }, [projectId])

  async function loadTasks() {
    try {
      const data = await window.electronAPI.getTasks(projectId) as any[]
      setTasks(data as any[])
    } catch (error) {
      console.error('Failed to load tasks:', error)
    } finally {
      setLoading(false)
    }
  }

  async function handleUpdateStatus(taskId: string, newStatus: string) {
    try {
      await window.electronAPI.updateTaskStatus(taskId, newStatus)
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t))
      setOpenMenuTaskId(null)
    } catch (error) {
      console.error('Failed to update task status:', error)
    }
  }

  function openTaskMenu(task: Task, event: React.MouseEvent) {
    event.stopPropagation()
    setOpenMenuTaskId(openMenuTaskId === task.id ? null : task.id)
    setEditingTaskId(null)
    setEditForm({
      name: task.name,
      category: task.category || '',
      folderName: task.folderName || '',
      note: task.note || '',
      prompt: task.prompt || '',
      referenceImagePaths: getTaskReferenceImagePaths(task)
    })
  }

  function getTaskReferenceImagePaths(task: Task) {
    const paths = task.referenceImages?.map(ref => ref.image.path).filter(Boolean) || []
    if (paths.length > 0) return paths
    return task.referenceImagePath ? [task.referenceImagePath] : []
  }

  async function handleAddReferenceImages(task: Task) {
    const taskProjectId = task.projectId || projectId
    if (!taskProjectId) {
      alert('Project is missing for this task')
      return
    }

    try {
      const result = await window.electronAPI.showOpenDialog({
        properties: ['openFile', 'multiSelections'],
        filters: [
          { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      })

      if (result.canceled || !result.filePaths.length) return

      const copiedPaths: string[] = []
      for (const selectedPath of result.filePaths) {
        const fileInfo = await window.electronAPI.copyImageToStorage(selectedPath, taskProjectId)
        copiedPaths.push(fileInfo.path)
      }

      setEditForm(prev => ({
        ...prev,
        referenceImagePaths: Array.from(new Set([...prev.referenceImagePaths, ...copiedPaths]))
      }))
    } catch (error) {
      console.error('Failed to add reference images:', error)
      alert('Failed to add reference images')
    }
  }

  function handleRemoveReferenceImage(imagePath: string) {
    setEditForm(prev => ({
      ...prev,
      referenceImagePaths: prev.referenceImagePaths.filter(path => path !== imagePath)
    }))
  }

  async function handleSaveTaskInfo(taskId: string) {
    try {
      const updated = await window.electronAPI.updateTask(taskId, {
        name: editForm.name,
        prompt: editForm.prompt,
        category: editForm.category || undefined,
        folderName: editForm.folderName || undefined,
        note: editForm.note || undefined,
        referenceImagePaths: editForm.referenceImagePaths
      }) as any

      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, ...updated } : t))
      setEditingTaskId(null)
      setOpenMenuTaskId(null)
    } catch (error) {
      console.error('Failed to update task:', error)
      alert('Failed to update task')
    }
  }

  async function handleDuplicateTask(taskId: string) {
    try {
      const duplicate = await window.electronAPI.duplicateTask(taskId) as any
      setTasks(prev => [duplicate, ...prev])
      setOpenMenuTaskId(null)
    } catch (error) {
      console.error('Failed to duplicate task:', error)
    }
  }

  async function handleDeleteTask(taskId: string) {
    if (!confirm('Delete this task?')) return

    try {
      await window.electronAPI.deleteTask(taskId)
      setTasks(prev => prev.filter(t => t.id !== taskId))
      setOpenMenuTaskId(null)
    } catch (error) {
      console.error('Failed to delete task:', error)
    }
  }

  function renderTaskMenu(task: Task) {
    const isEditing = editingTaskId === task.id

    return (
      <div
        className="absolute right-1 top-8 z-50 w-72 rounded-xl border-2 border-border-dark bg-white p-3 shadow-card"
        onClick={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        draggable={false}
      >
        {isEditing ? (
          <div className="space-y-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-text-main">Task name</label>
              <Input
                value={editForm.name}
                onChange={(event) => setEditForm(prev => ({ ...prev, name: event.target.value }))}
                className="px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-text-main">Session chat</label>
              <Input
                value={editForm.category}
                onChange={(event) => setEditForm(prev => ({ ...prev, category: event.target.value }))}
                placeholder="e.g. Gen, Fix lỗi, Tách ảnh"
                className="px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-text-main">Prompt</label>
              <Textarea
                value={editForm.prompt}
                onChange={(event) => setEditForm(prev => ({ ...prev, prompt: event.target.value }))}
                rows={5}
                className="px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-[11px] font-semibold text-text-main">Reference images</label>
                <button
                  type="button"
                  className="rounded border border-border-dark px-2 py-0.5 text-[11px] font-semibold hover:bg-gray-100"
                  onClick={() => handleAddReferenceImages(task)}
                >
                  Add
                </button>
              </div>
              <div className="max-h-24 space-y-1 overflow-y-auto rounded-lg border border-gray-200 bg-bg-main p-1">
                {editForm.referenceImagePaths.length === 0 ? (
                  <p className="px-2 py-1 text-[11px] text-gray-500">No images</p>
                ) : (
                  editForm.referenceImagePaths.map((imagePath) => (
                    <div key={imagePath} className="flex items-center justify-between gap-2 rounded bg-white px-2 py-1">
                      <span className="truncate text-[11px] text-gray-600">{imagePath.split(/[\\/]/).pop()}</span>
                      <button
                        type="button"
                        className="rounded px-1 text-[11px] font-bold text-red-500 hover:bg-red-50"
                        onClick={() => handleRemoveReferenceImage(imagePath)}
                      >
                        x
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-text-main">Folder</label>
              <Input
                value={editForm.folderName}
                onChange={(event) => setEditForm(prev => ({ ...prev, folderName: event.target.value }))}
                className="px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-text-main">Note</label>
              <Textarea
                value={editForm.note}
                onChange={(event) => setEditForm(prev => ({ ...prev, note: event.target.value }))}
                rows={3}
                className="px-2 py-1.5 text-xs"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <Button size="sm" className="flex-1" onClick={() => handleSaveTaskInfo(task.id)}>
                Save
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="flex-1"
                onClick={() => setEditingTaskId(null)}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-text-main">{task.name}</p>
                  {task.project && <p className="text-xs text-gray-500">{task.project.name}</p>}
                </div>
                <button
                  className="rounded px-1.5 py-0.5 text-xs font-bold hover:bg-gray-100"
                  onClick={() => setOpenMenuTaskId(null)}
                >
                  x
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1 text-[11px] text-gray-500">
                <span>Status</span>
                <span className="text-right font-semibold text-text-main">{task.status}</span>
                <span>Reference</span>
                <span className="text-right">{getTaskReferenceImagePaths(task).length}</span>
                <span>Outputs</span>
                <span className="text-right">{task.outputCount}</span>
                <span>Session</span>
                <span className="truncate text-right">{task.category || '-'}</span>
                <span>Folder</span>
                <span className="truncate text-right">{task.folderName || '-'}</span>
              </div>
              {task.note && (
                <p className="mt-2 rounded-lg bg-bg-main p-2 text-xs text-gray-600">{task.note}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {COLUMNS.map((column) => (
                <button
                  key={column.id}
                  className={`rounded-lg border border-border-dark px-2 py-1 text-[11px] font-semibold hover:bg-gray-100 ${
                    task.status === column.id ? 'bg-green-soft' : 'bg-white'
                  }`}
                  onClick={() => handleUpdateStatus(task.id, column.id)}
                >
                  {column.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <Button size="sm" variant="secondary" className="flex-1" onClick={() => setEditingTaskId(task.id)}>
                Edit
              </Button>
              <Button size="sm" variant="secondary" className="flex-1" onClick={() => handleDuplicateTask(task.id)}>
                Copy
              </Button>
              <Button size="sm" variant="danger" className="flex-1" onClick={() => handleDeleteTask(task.id)}>
                Delete
              </Button>
            </div>
          </div>
        )}
      </div>
    )
  }

  function handleDragStart(taskId: string, event: React.DragEvent) {
    setDraggedTaskId(taskId)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', taskId)
  }

  function handleDragEnd() {
    setDraggedTaskId(null)
    setDragOverColumn(null)
  }

  async function handleDropOnColumn(status: string, event: React.DragEvent) {
    event.preventDefault()
    const taskId = event.dataTransfer.getData('text/plain') || draggedTaskId
    setDragOverColumn(null)

    if (!taskId) return

    const task = tasks.find(t => t.id === taskId)
    if (!task || task.status === status) {
      setDraggedTaskId(null)
      return
    }

    await handleUpdateStatus(taskId, status)
    setDraggedTaskId(null)
  }

  const tasksByStatus = COLUMNS.reduce((acc, col) => {
    acc[col.id] = tasks.filter(t => t.status === col.id)
    return acc
  }, {} as Record<string, Task[]>)

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    )
  }

  // Helper function to render column (desktop)
  function renderColumn(column: typeof COLUMNS[number], columnTasks: Task[]) {
    return (
      <div key={column.id} className="w-72 flex-shrink-0 snap-center">
        {renderColumnContent(column, columnTasks)}
      </div>
    )
  }

  // Helper function to render column content
  function renderColumnContent(column: typeof COLUMNS[number], columnTasks: Task[]) {
    const Icon = column.icon
    return (
      <>
        {/* Column Header */}
        <div className="flex items-center gap-2 mb-4 px-2">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center border-2 border-border-dark ${statusColors[column.id]}`}>
            <Icon size={16} className={column.id === 'DONE' ? 'text-primary' : 'text-text-main'} />
          </div>
          <h3 className="font-semibold text-text-main">{column.label}</h3>
          <span className="ml-auto bg-white px-2 py-0.5 rounded-full text-sm font-bold border-2 border-border-dark">
            {columnTasks.length}
          </span>
        </div>
        
        {/* Column Content */}
        <div className="space-y-3">
          {columnTasks.map((task) => (
            <Card key={task.id} className="relative overflow-visible p-4 cursor-pointer hover:shadow-card-hover">
              <div className="flex items-start justify-between mb-2">
                <h4 className="font-semibold text-sm text-text-main line-clamp-2">{task.name}</h4>
                <button
                  className="p-1 rounded hover:bg-gray-100"
                  onClick={(event) => openTaskMenu(task, event)}
                >
                  <MoreVertical size={14} />
                </button>
              </div>
              {openMenuTaskId === task.id && renderTaskMenu(task)}
              
              {task.project && (
                <p className="text-xs text-gray-500 mb-2">{task.project.name}</p>
              )}
              
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-400">
                  {task.outputCount} image{task.outputCount > 1 ? 's' : ''}
                </span>
                <span className="text-xs text-gray-400">
                  {new Date(task.createdAt).toLocaleDateString()}
                </span>
              </div>
              
              {/* Quick actions for non-DONE columns */}
              {column.id !== 'DONE' && column.id !== 'RUNNING' && (
                <div className="flex gap-1 mt-3 pt-3 border-t border-gray-100">
                  {column.id === 'DRAFT' && (
                    <Button 
                      size="sm" 
                      variant="secondary"
                      onClick={() => handleUpdateStatus(task.id, 'READY')}
                    >
                      Mark Ready
                    </Button>
                  )}
                  {(column.id === 'READY' || column.id === 'NEED_REVIEW') && (
                    <Button 
                      size="sm" 
                      onClick={() => handleUpdateStatus(task.id, 'QUEUED')}
                    >
                      Queue
                    </Button>
                  )}
                  {column.id === 'FAILED' && (
                    <Button 
                      size="sm" 
                      variant="secondary"
                      onClick={async () => {
                        // Reset to READY first, then queue for auto-run
                        await handleUpdateStatus(task.id, 'READY')
                        await handleUpdateStatus(task.id, 'QUEUED')
                      }}
                    >
                      Retry
                    </Button>
                  )}
                </div>
              )}
            </Card>
          ))}
          
          {columnTasks.length === 0 && (
            <div className="border-2 border-dashed border-gray-300 rounded-xl p-6 text-center">
              <p className="text-sm text-gray-400">No tasks</p>
            </div>
          )}
        </div>
      </>
    )
  }

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-text-main">Task Board</h1>
          <p className="text-sm md:text-base text-gray-500 mt-1">Manage and track your image generation tasks</p>
        </div>
        <Button className="w-full sm:w-auto" onClick={() => navigate(projectId ? `/input/${projectId}` : '/input')}>
          <Plus size={20} />
          Create Task
        </Button>
      </div>

      {/* Kanban Board - Grid Layout */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {COLUMNS.map((column) => {
          const columnTasks = tasksByStatus[column.id] || []
          const Icon = column.icon
          
          return (
            <div
              key={column.id}
              className={`
                bg-white rounded-xl border border-border-dark p-3 shadow-card min-w-0 transition-all
                ${dragOverColumn === column.id ? 'ring-4 ring-primary/30 bg-green-soft/20' : ''}
              `}
              onDragOver={(e) => {
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
                setDragOverColumn(column.id)
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverColumn(null)
                }
              }}
              onDrop={(e) => handleDropOnColumn(column.id, e)}
            >
              {/* Column Header */}
              <div className="flex items-center gap-2 mb-3">
                <div className={`w-6 h-6 rounded-lg flex items-center justify-center border border-border-dark ${statusColors[column.id]}`}>
                  <Icon size={12} className={column.id === 'DONE' ? 'text-primary' : 'text-text-main'} />
                </div>
                <h3 className="font-semibold text-xs text-text-main truncate">{column.label}</h3>
                <span className="ml-auto bg-bg-main px-1.5 py-0.5 rounded-full text-xs font-bold border border-border-dark">
                  {columnTasks.length}
                </span>
              </div>
              
              {/* Column Content */}
              <div className="space-y-2 overflow-visible">
                {columnTasks.map((task) => (
                  <Card
                    key={task.id}
                    draggable={openMenuTaskId !== task.id}
                    onDragStart={(e) => handleDragStart(task.id, e)}
                    onDragEnd={handleDragEnd}
                    className={`
                      relative overflow-visible p-2 cursor-grab active:cursor-grabbing hover:shadow-card-hover transition-opacity
                      ${draggedTaskId === task.id ? 'opacity-50' : ''}
                    `}
                  >
                    <div className="flex items-start justify-between mb-1">
                      <h4 className="font-medium text-xs text-text-main line-clamp-2 flex-1">{task.name}</h4>
                      <button
                        className="p-0.5 rounded hover:bg-gray-100 ml-1 flex-shrink-0"
                        onClick={(event) => openTaskMenu(task, event)}
                      >
                        <MoreVertical size={12} />
                      </button>
                    </div>
                    {openMenuTaskId === task.id && renderTaskMenu(task)}
                    
                    {task.project && (
                      <p className="text-xs text-gray-500 mb-1">{task.project.name}</p>
                    )}
                    
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-400">
                        {task.outputCount} image{task.outputCount > 1 ? 's' : ''}
                      </span>
                      <span className="text-xs text-gray-400">
                        {new Date(task.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    
                    {/* Quick actions */}
                    {column.id !== 'DONE' && column.id !== 'RUNNING' && (
                      <div className="flex gap-1 mt-2 pt-2 border-t border-gray-100">
                        {column.id === 'DRAFT' && (
                          <Button 
                            size="sm" 
                            variant="secondary"
                            className="flex-1 text-xs py-1"
                            onClick={() => handleUpdateStatus(task.id, 'READY')}
                          >
                            Ready
                          </Button>
                        )}
                        {(column.id === 'READY' || column.id === 'NEED_REVIEW') && (
                          <Button 
                            size="sm" 
                            className="flex-1 text-xs py-1"
                            onClick={() => handleUpdateStatus(task.id, 'QUEUED')}
                          >
                            Queue
                          </Button>
                        )}
                  {column.id === 'FAILED' && (
                    <Button 
                      size="sm" 
                      variant="secondary"
                      className="flex-1 text-xs py-1"
                      onClick={async () => {
                        // Reset to READY first, then queue for auto-run
                        await handleUpdateStatus(task.id, 'READY')
                        await handleUpdateStatus(task.id, 'QUEUED')
                      }}
                    >
                      Retry
                    </Button>
                  )}
                      </div>
                    )}
                  </Card>
                ))}
                
                {columnTasks.length === 0 && (
                  <div className="border border-dashed border-gray-300 rounded-lg p-4 text-center">
                    <p className="text-xs text-gray-400">No tasks</p>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
