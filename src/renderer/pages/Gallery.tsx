import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { Image as ImageIcon, FolderOpen, Download, Trash2, Check, X, Grid, List, Send, Plus } from 'lucide-react'
import { Card, CardContent } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input, Textarea } from '../components/ui/Input'
import { useImageSrcMap } from '../hooks/useImageSrc'

interface Asset {
  id: string
  filename: string
  path: string
  hash?: string
  size?: number
}

interface Task {
  id: string
  projectId: string
  name: string
  status: string
  project?: { name: string }
  assets: Asset[]
}

interface ChatSession {
  id: string
  category: string
  conversationUrl: string
  description?: string | null
}

const colorCards = ['blue', 'green', 'pink', 'yellow'] as const

export function Gallery() {
  const { projectId } = useParams()
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedImages, setSelectedImages] = useState<Set<string>>(new Set())
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [searchQuery, setSearchQuery] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [showFollowUp, setShowFollowUp] = useState(false)
  const [creatingFollowUp, setCreatingFollowUp] = useState(false)
  const [followUpSessions, setFollowUpSessions] = useState<ChatSession[]>([])
  const [followUpForm, setFollowUpForm] = useState({
    name: '',
    prompt: '',
    category: '',
    outputCount: 4,
    queueNow: false
  })
  
  // Collect all asset paths for batch loading
  const allAssetPaths = Array.from(new Set(tasks.flatMap(t => t.assets.map(a => a.path).filter(Boolean))))
  const imageSrcMap = useImageSrcMap(allAssetPaths)

  useEffect(() => {
    loadTasks()
  }, [projectId])

  async function loadTasks() {
    try {
      const data = await window.electronAPI.getTasks(projectId) as any[]
      // Only show tasks with assets
      const tasksWithAssets = data
        .map((t: any) => ({
          ...t,
          assets: (t.assets || []).filter((asset: any) => asset?.path)
        }))
        .filter((t: any) => t.assets.length > 0)
      setTasks(tasksWithAssets as Task[])
    } catch (error) {
      console.error('Failed to load tasks:', error)
    } finally {
      setLoading(false)
    }
  }

  function toggleImage(imageId: string) {
    const newSelected = new Set(selectedImages)
    if (newSelected.has(imageId)) {
      newSelected.delete(imageId)
    } else {
      newSelected.add(imageId)
    }
    setSelectedImages(newSelected)
  }

  function selectAll() {
    const allIds = tasks.flatMap(t => t.assets.map(a => a.id))
    setSelectedImages(new Set(allIds))
  }

  function clearSelection() {
    setSelectedImages(new Set())
  }

  const selectedAssets = tasks
    .flatMap(task => task.assets.map(asset => ({ ...asset, taskId: task.id, projectId: task.projectId, projectName: task.project?.name })))
    .filter(asset => selectedImages.has(asset.id))

  const selectedProjectIds = Array.from(new Set(selectedAssets.map(asset => asset.projectId).filter(Boolean)))
  const canCreateFollowUp = selectedAssets.length > 0 && selectedProjectIds.length === 1

  async function exportSelected() {
    if (selectedImages.size === 0) {
      alert('No images selected')
      return
    }
    alert(`Export ${selectedImages.size} images (ZIP export coming soon)`)
  }

  async function deleteSelected() {
    if (selectedImages.size === 0 || deleting) return

    const count = selectedImages.size
    const confirmed = window.confirm(`Delete ${count} selected image${count === 1 ? '' : 's'}? This removes the files and gallery records.`)
    if (!confirmed) return

    setDeleting(true)
    try {
      await window.electronAPI.deleteAssets(Array.from(selectedImages))
      setSelectedImages(new Set())
      await loadTasks()
    } catch (error) {
      console.error('Failed to delete selected images:', error)
      alert('Failed to delete selected images')
    } finally {
      setDeleting(false)
    }
  }

  async function openFollowUpDialog() {
    if (selectedImages.size === 0) {
      alert('Please select at least one image')
      return
    }

    if (selectedProjectIds.length !== 1) {
      alert('Please select images from one project only')
      return
    }

    const projectId = selectedProjectIds[0]
    try {
      const sessions = await window.electronAPI.getChatSessions(projectId)
      setFollowUpSessions(sessions as ChatSession[])
      setFollowUpForm({
        name: `Follow-up ${new Date().toLocaleTimeString()}`,
        prompt: '',
        category: sessions.length === 1 ? (sessions[0] as ChatSession).category : '',
        outputCount: 4,
        queueNow: false
      })
      setShowFollowUp(true)
    } catch (error) {
      console.error('Failed to load chat sessions:', error)
      alert('Failed to load chat sessions')
    }
  }

  async function createFollowUpTask() {
    if (!canCreateFollowUp || creatingFollowUp) return

    if (!followUpForm.prompt.trim()) {
      alert('Please enter a prompt')
      return
    }

    if (!followUpForm.category.trim()) {
      alert('Please choose a session chat')
      return
    }

    setCreatingFollowUp(true)
    try {
      const projectId = selectedProjectIds[0]
      const task = await window.electronAPI.createTask({
        projectId,
        name: followUpForm.name.trim() || `Follow-up ${Date.now()}`,
        prompt: `[Task ID: IMG-TASK-{taskId}]\n\n${followUpForm.prompt.trim()}`,
        referenceImagePaths: selectedAssets.map(asset => asset.path),
        outputCount: followUpForm.outputCount,
        category: followUpForm.category.trim(),
        folderName: followUpForm.name.trim(),
        note: `Created from ${selectedAssets.length} selected gallery image${selectedAssets.length === 1 ? '' : 's'}`
      })

      if (followUpForm.queueNow) {
        await window.electronAPI.updateTaskStatus(task.id, 'QUEUED')
      }

      setShowFollowUp(false)
      setSelectedImages(new Set())
      alert(followUpForm.queueNow ? 'Follow-up task created and queued' : 'Follow-up task created')
    } catch (error) {
      console.error('Failed to create follow-up task:', error)
      alert('Failed to create follow-up task')
    } finally {
      setCreatingFollowUp(false)
    }
  }

  async function openFolder(path: string) {
    try {
      await window.electronAPI.showItemInFolder(path)
    } catch (error) {
      console.error('Failed to open folder:', error)
    }
  }

  const filteredTasks = tasks.filter(t => 
    t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.project?.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-text-main">Gallery</h1>
          <p className="text-gray-500 mt-1">View and manage generated images</p>
        </div>
        <div className="flex gap-3">
          <Button variant="secondary" onClick={selectAll}>Select All</Button>
          <Button variant="secondary" onClick={clearSelection}>Clear</Button>
          <Button variant="secondary" onClick={openFollowUpDialog} disabled={!canCreateFollowUp}>
            <Send size={20} />
            Follow-up
          </Button>
          <Button variant="danger" onClick={deleteSelected} disabled={selectedImages.size === 0 || deleting}>
            <Trash2 size={20} />
            {deleting ? 'Deleting...' : `Delete ${selectedImages.size > 0 ? `(${selectedImages.size})` : ''}`}
          </Button>
          <Button onClick={exportSelected} disabled={selectedImages.size === 0}>
            <Download size={20} />
            Export {selectedImages.size > 0 && `(${selectedImages.size})`}
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-4 items-center">
            <div className="flex-1 min-w-[200px]">
              <Input
                placeholder="Search images..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <button
                className={`p-2 rounded-lg border-2 border-border-dark transition-all ${viewMode === 'grid' ? 'bg-primary text-white' : 'bg-white'}`}
                onClick={() => setViewMode('grid')}
              >
                <Grid size={20} />
              </button>
              <button
                className={`p-2 rounded-lg border-2 border-border-dark transition-all ${viewMode === 'list' ? 'bg-primary text-white' : 'bg-white'}`}
                onClick={() => setViewMode('list')}
              >
                <List size={20} />
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Selected count banner */}
      {selectedImages.size > 0 && (
        <div className="bg-primary text-white rounded-xl p-4 flex items-center justify-between">
          <span className="font-semibold">{selectedImages.size} images selected</span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={clearSelection}>
              <X size={16} />
              Clear
            </Button>
            <Button size="sm" onClick={exportSelected}>
              <Download size={16} />
              Export
            </Button>
            <Button variant="secondary" size="sm" onClick={openFollowUpDialog} disabled={!canCreateFollowUp}>
              <Send size={16} />
              Follow-up
            </Button>
            <Button variant="danger" size="sm" onClick={deleteSelected} disabled={deleting}>
              <Trash2 size={16} />
              Delete
            </Button>
          </div>
        </div>
      )}

      {showFollowUp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-2xl rounded-xl border-3 border-border-dark bg-white p-5 shadow-card">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-text-main">Create Follow-up Task</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Use {selectedAssets.length} selected image{selectedAssets.length === 1 ? '' : 's'} as input for another session.
                </p>
              </div>
              <button
                className="rounded-lg p-1 hover:bg-gray-100"
                onClick={() => setShowFollowUp(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-semibold">Task / Folder Name</label>
                <Input
                  value={followUpForm.name}
                  onChange={(event) => setFollowUpForm(prev => ({ ...prev, name: event.target.value }))}
                  placeholder="e.g., fix-image-pass-001"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold">Session Chat</label>
                <select
                  className="input"
                  value={followUpForm.category}
                  onChange={(event) => setFollowUpForm(prev => ({ ...prev, category: event.target.value }))}
                >
                  <option value="">Choose a session</option>
                  {followUpSessions.map(session => (
                    <option key={session.id} value={session.category}>
                      {session.category}
                    </option>
                  ))}
                </select>
                {followUpSessions.length === 0 && (
                  <p className="mt-1 text-xs text-red-500">No chat sessions found for this project. Create one in Input Studio first.</p>
                )}
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold">Prompt</label>
                <Textarea
                  value={followUpForm.prompt}
                  onChange={(event) => setFollowUpForm(prev => ({ ...prev, prompt: event.target.value }))}
                  rows={6}
                  placeholder="Describe what this next session should do with the selected images..."
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold">Number of Images</label>
                <div className="flex gap-2">
                  {[1, 2, 4, 6, 8].map(count => (
                    <button
                      key={count}
                      type="button"
                      className={`flex-1 rounded-xl border-2 py-2 font-bold transition-all ${
                        followUpForm.outputCount === count
                          ? 'border-primary bg-primary text-white'
                          : 'border-border-dark bg-white text-text-main hover:bg-gray-50'
                      }`}
                      onClick={() => setFollowUpForm(prev => ({ ...prev, outputCount: count }))}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={followUpForm.queueNow}
                  onChange={(event) => setFollowUpForm(prev => ({ ...prev, queueNow: event.target.checked }))}
                />
                Queue this task now
              </label>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                <p className="mb-2 text-xs font-semibold text-gray-600">Selected inputs</p>
                <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto">
                  {selectedAssets.map(asset => (
                    <span key={asset.id} className="rounded-lg bg-white px-2 py-1 text-xs text-gray-600">
                      {asset.filename || asset.path.split(/[\\/]/).pop()}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setShowFollowUp(false)}>
                Cancel
              </Button>
              <Button
                onClick={createFollowUpTask}
                disabled={creatingFollowUp || !followUpForm.prompt.trim() || !followUpForm.category.trim()}
              >
                {creatingFollowUp ? (
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <Plus size={18} />
                )}
                Create Task
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Gallery Grid */}
      {tasks.length === 0 ? (
        <Card className="p-12 text-center">
          <ImageIcon size={48} className="mx-auto text-gray-400 mb-4" />
          <h3 className="text-lg font-semibold text-text-main">No images yet</h3>
          <p className="text-gray-500 mt-2">Generated images will appear here</p>
        </Card>
      ) : viewMode === 'grid' ? (
        <div className="space-y-8">
          {filteredTasks.map((task, taskIndex) => (
            <div key={task.id}>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center border-2 border-border-dark card-${colorCards[taskIndex % 4]}`}>
                    <ImageIcon size={20} className="text-primary" />
                  </div>
                  <div>
                    <h3 className="font-bold text-text-main">{task.name}</h3>
                    {task.project && (
                      <p className="text-sm text-gray-500">{task.project.name}</p>
                    )}
                  </div>
                </div>
                <Button 
                  variant="secondary" 
                  size="sm"
                  onClick={() => task.assets[0] && openFolder(task.assets[0].path)}
                >
                  <FolderOpen size={16} />
                  Open Folder
                </Button>
              </div>
              
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {task.assets.map((asset) => (
                  <div
                    key={asset.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={selectedImages.has(asset.id)}
                    onClick={() => toggleImage(asset.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        toggleImage(asset.id)
                      }
                    }}
                    className={`relative group aspect-square rounded-xl overflow-hidden border-3 border-border-dark bg-white cursor-pointer transition-all hover:translate-y-[-1px] ${selectedImages.has(asset.id) ? 'ring-4 ring-primary ring-offset-2' : ''}`}
                  >
                    {imageSrcMap.get(asset.path) ? (
                      <img
                        src={imageSrcMap.get(asset.path) || undefined}
                        alt={asset.filename}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gray-50 text-gray-400">
                        <ImageIcon size={28} />
                        <span className="px-2 text-center text-xs">Image unavailable</span>
                      </div>
                    )}
                    
                    {/* Overlay */}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
                      <button
                        className="p-2 bg-white rounded-lg hover:bg-gray-100"
                        onClick={(event) => {
                          event.stopPropagation()
                          toggleImage(asset.id)
                        }}
                      >
                        {selectedImages.has(asset.id) ? (
                          <X size={20} className="text-red-500" />
                        ) : (
                          <Check size={20} className="text-green-500" />
                        )}
                      </button>
                    </div>
                    
                    {/* Checkbox */}
                    <div className={`
                      absolute top-2 left-2 w-6 h-6 rounded-full border-2 border-white flex items-center justify-center
                      ${selectedImages.has(asset.id) ? 'bg-primary' : 'bg-black/30'}
                    `}>
                      {selectedImages.has(asset.id) && <Check size={14} className="text-white" />}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="p-0">
            <table className="w-full">
              <thead className="bg-gray-50 border-b-2 border-border-dark">
                <tr>
                  <th className="text-left p-4 font-semibold">Image</th>
                  <th className="text-left p-4 font-semibold">Task</th>
                  <th className="text-left p-4 font-semibold">Project</th>
                  <th className="text-left p-4 font-semibold">Size</th>
                  <th className="text-left p-4 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.flatMap(task => 
                  task.assets.map((asset, i) => (
                    <tr
                      key={asset.id}
                      className={`border-b border-gray-100 hover:bg-gray-50 cursor-pointer ${selectedImages.has(asset.id) ? 'bg-green-50' : ''}`}
                      onClick={() => toggleImage(asset.id)}
                    >
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          {imageSrcMap.get(asset.path) ? (
                            <img
                              src={imageSrcMap.get(asset.path) || undefined}
                              alt={asset.filename}
                              className="w-12 h-12 rounded-lg object-cover border border-border-dark"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg border border-border-dark bg-gray-50 flex items-center justify-center text-gray-400">
                              <ImageIcon size={18} />
                            </div>
                          )}
                          <span className="text-sm font-medium">{asset.filename}</span>
                        </div>
                      </td>
                      <td className="p-4 text-sm">{task.name}</td>
                      <td className="p-4 text-sm text-gray-500">{task.project?.name || '-'}</td>
                      <td className="p-4 text-sm text-gray-500">
                        {asset.size ? `${(asset.size / 1024).toFixed(1)} KB` : '-'}
                      </td>
                      <td className="p-4">
                        <div className="flex gap-2">
                          <button
                            className="p-2 rounded-lg hover:bg-gray-100"
                            onClick={(event) => {
                              event.stopPropagation()
                              toggleImage(asset.id)
                            }}
                          >
                            {selectedImages.has(asset.id) ? (
                              <X size={16} className="text-red-500" />
                            ) : (
                              <Check size={16} className="text-green-500" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
