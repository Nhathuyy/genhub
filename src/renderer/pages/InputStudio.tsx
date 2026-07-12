import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Upload, Image as ImageIcon, Plus, Trash2, Link2, Info, X, Check, ChevronDown } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/Dialog'
import { useImageSrcMap } from '../hooks/useImageSrc'

interface Project {
  id: string
  name: string
  slug: string
}

interface ReferenceImage {
  id: string
  filename: string
  path: string
  hash?: string
}

interface ChatSession {
  id: string
  projectId: string
  category: string
  conversationUrl: string
  gptId: string | null
  conversationId: string | null
  description: string | null
  lastUsedAt: string | null
}

const STYLE_DIRECTIONS = [
  'Studio Lighting',
  'Natural Light',
  'Dramatic Shadows',
  'Bright & Airy',
  'Moody & Dark',
  'Soft Focus',
  'High Contrast',
  'Pastel Colors',
  'Vibrant Colors',
  'Black & White',
]

export function InputStudio() {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProject, setSelectedProject] = useState<string>(projectId || '')
  const [referenceImages, setReferenceImages] = useState<ReferenceImage[]>([])
  const [prompt, setPrompt] = useState('')
  const [outputCount, setOutputCount] = useState(4)
  const [styleDirection, setStyleDirection] = useState('')
  const [category, setCategory] = useState('')
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([])
  const [sessionSuggestionsOpen, setSessionSuggestionsOpen] = useState(false)
  const [hoveredSession, setHoveredSession] = useState<ChatSession | null>(null)
  const [showNewSession, setShowNewSession] = useState(false)
  const [newSession, setNewSession] = useState({ name: '', url: '', description: '' })
  const [newSessionParsed, setNewSessionParsed] = useState<{ gptId: string | null; conversationId: string | null; isValid: boolean } | null>(null)
  const [savingSession, setSavingSession] = useState(false)
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [folderName, setFolderName] = useState('')
  const [note, setNote] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [useCustomFolder, setUseCustomFolder] = useState(false)
  const [customFolderPath, setCustomFolderPath] = useState('')
  const referenceImageSrcMap = useImageSrcMap(referenceImages.map(img => img.path))

  useEffect(() => {
    loadProjects()
  }, [])

  useEffect(() => {
    if (!selectedProject) {
      setChatSessions([])
      return
    }

    loadChatSessions(selectedProject)
  }, [selectedProject])

  const normalizedCategory = normalizeText(category)
  const filteredSessions = useMemo(() => {
    if (!normalizedCategory) return chatSessions

    return chatSessions.filter(session => {
      const haystack = normalizeText(`${session.category} ${session.description || ''}`)
      return haystack.includes(normalizedCategory)
    })
  }, [chatSessions, normalizedCategory])

  async function loadProjects() {
    try {
      const data = await window.electronAPI.getProjects()
      setProjects(data)
      if (data.length > 0 && !selectedProject) {
        setSelectedProject(data[0].id)
      }
    } catch (error) {
      console.error('Failed to load projects:', error)
    }
  }

  async function loadChatSessions(projectId: string) {
    try {
      const data = await window.electronAPI.getChatSessions(projectId)
      setChatSessions(data as ChatSession[])
    } catch (error) {
      console.error('Failed to load chat sessions:', error)
      setChatSessions([])
    }
  }

  function normalizeText(value: string) {
    return value
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  }

  function handleSessionHover(session: ChatSession) {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current)
    }

    hoverTimerRef.current = setTimeout(() => {
      setHoveredSession(session)
    }, 2000)
  }

  function clearSessionHover() {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
    setHoveredSession(null)
  }

  async function handleParseNewSessionUrl(url: string) {
    setNewSessionParsed(null)
    if (!url.trim()) return

    try {
      const parsed = await window.electronAPI.parseChatGptUrl(url.trim())
      setNewSessionParsed(parsed)
    } catch (error) {
      console.error('Failed to parse ChatGPT URL:', error)
      setNewSessionParsed({ gptId: null, conversationId: null, isValid: false })
    }
  }

  async function handleSaveNewSession() {
    if (!selectedProject) {
      alert('Please select a project first')
      return
    }

    if (!newSession.name.trim() || !newSession.url.trim()) {
      alert('Please enter session name and URL')
      return
    }

    if (!newSessionParsed?.isValid) {
      alert('ChatGPT URL is not valid')
      return
    }

    setSavingSession(true)
    try {
      const result = await window.electronAPI.upsertChatSession({
        projectId: selectedProject,
        category: newSession.name.trim(),
        conversationUrl: newSession.url.trim(),
        description: newSession.description.trim() || undefined
      })

      if (!result.success) {
        alert(result.error || 'Failed to save session')
        return
      }

      await loadChatSessions(selectedProject)
      setCategory(newSession.name.trim())
      setNewSession({ name: '', url: '', description: '' })
      setNewSessionParsed(null)
      setShowNewSession(false)
      setSessionSuggestionsOpen(false)
    } catch (error) {
      console.error('Failed to save session:', error)
      alert('Failed to save session')
    } finally {
      setSavingSession(false)
    }
  }

  function selectSession(session: ChatSession) {
    setCategory(session.category)
    setSessionSuggestionsOpen(false)
    clearSessionHover()
  }

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    
    const files = e.dataTransfer.files
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      if (file.type.startsWith('image/')) {
        const filePath = (file as any).path
        if (!filePath || filePath === file.name) {
          alert('Please use the Upload button to select file instead of drag & drop')
          return
        }
        await handleImageUpload(file, filePath)
      }
    }
  }, [selectedProject])

  async function handleImageUpload(file: File, filePath?: string) {
    if (!selectedProject) {
      alert('Please select a project first')
      return
    }
    
    const sourcePath = filePath || (file as any).path
    if (!sourcePath || sourcePath === file.name) {
      try {
        const result = await window.electronAPI.showOpenDialog({
          properties: ['openFile', 'multiSelections'],
          filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }]
        })
        if (result.canceled || !result.filePaths.length) return
        for (const selectedPath of result.filePaths) {
          const fileName = selectedPath.split('/').pop() || 'image.png'
          const fileInfo = await window.electronAPI.copyImageToStorage(selectedPath, selectedProject)
          setReferenceImages(prev => [...prev, {
            id: Date.now().toString() + Math.random(),
            filename: fileName,
            path: fileInfo.path
          }])
        }
      } catch (error) {
        console.error('Failed to upload image:', error)
        alert('Failed to upload image')
      }
      return
    }
    
    try {
      const fileInfo = await window.electronAPI.copyImageToStorage(sourcePath, selectedProject)
      setReferenceImages(prev => [...prev, {
        id: Date.now().toString() + Math.random(),
        filename: file.name,
        path: fileInfo.path
      }])
    } catch (error) {
      console.error('Failed to upload image:', error)
      alert('Failed to upload image')
    }
  }

  function removeReferenceImage(id: string) {
    setReferenceImages(prev => prev.filter(img => img.id !== id))
  }

  async function handleCreateTask() {
    if (!selectedProject || !prompt) {
      alert('Please fill in required fields')
      return
    }

    const taskSessionCategory = category.trim() || (chatSessions.length === 1 ? chatSessions[0].category : '')
    
    setLoading(true)
    try {
      const task = await window.electronAPI.createTask({
        projectId: selectedProject,
        name: folderName || `Task ${Date.now()}`,
        prompt: `[Task ID: IMG-TASK-{taskId}]\n\n${prompt}${styleDirection ? `\n\nStyle Direction: ${styleDirection}` : ''}`,
        referenceImagePaths: referenceImages.map(img => img.path),
        outputCount,
        styleDirection,
        category: taskSessionCategory,
        folderName,
        note,
        customFolderPath: useCustomFolder ? customFolderPath : undefined
      })
      
      navigate(`/tasks/${selectedProject}`)
    } catch (error) {
      console.error('Failed to create task:', error)
      alert('Failed to create task')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-text-main">Input Studio</h1>
        <p className="text-gray-500 mt-1">Create tasks for image generation</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column - Reference Image */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <ImageIcon size={20} className="text-primary" />
                Reference Image
              </CardTitle>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500">Custom Folder</span>
                <button
                  onClick={() => setUseCustomFolder(!useCustomFolder)}
                  className={`
                    relative inline-flex h-5 w-9 items-center rounded-full transition-colors
                    ${useCustomFolder ? 'bg-primary' : 'bg-gray-300'}
                  `}
                >
                  <span
                    className={`
                      inline-block h-3 w-3 transform rounded-full bg-white transition-transform
                      ${useCustomFolder ? 'translate-x-5' : 'translate-x-1'}
                    `}
                  />
                </button>
              </div>
            </div>
          </CardHeader>
          {useCustomFolder && (
            <div className="px-6 pb-0">
              <div className="flex gap-2 mb-4">
                <Input
                  placeholder="/path/to/custom/folder"
                  value={customFolderPath}
                  onChange={(e) => setCustomFolderPath(e.target.value)}
                  className="flex-1 text-sm"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const result = await window.electronAPI.showOpenDialog({
                      properties: ['openDirectory']
                    })
                    if (!result.canceled && result.filePaths.length > 0) {
                      setCustomFolderPath(result.filePaths[0])
                    }
                  }}
                >
                  Browse
                </Button>
              </div>
            </div>
          )}
          <CardContent>
            <div
              className={`
                border-3 border-dashed rounded-2xl p-6 text-center transition-all min-h-[200px]
                ${isDragging ? 'border-primary bg-green-soft/30' : 'border-border-dark'}
                ${referenceImages.length > 0 ? 'border-solid' : ''}
              `}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              >
              {referenceImages.length > 0 ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {referenceImages.map((img, idx) => (
                      <div key={img.id} className="relative group">
                        <img 
                          src={referenceImageSrcMap.get(img.path) || ''}
                          alt={`Reference ${idx + 1}`}
                          className="w-full h-32 object-cover rounded-xl border-2 border-border-dark"
                        />
                        <button
                          onClick={() => removeReferenceImage(img.id)}
                          className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 size={14} />
                        </button>
                        <p className="text-xs text-gray-500 mt-1 truncate">{img.filename}</p>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 justify-center pt-2">
                    <Button 
                      variant="secondary" 
                      size="sm"
                      onClick={() => {
                        const input = document.getElementById('image-upload') as HTMLInputElement
                        input?.click()
                      }}
                    >
                      <Plus size={16} />
                      Add More
                    </Button>
                    <Button 
                      variant="secondary" 
                      size="sm"
                      onClick={() => setReferenceImages([])}
                    >
                      <Trash2 size={16} />
                      Remove All
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="w-16 h-16 mx-auto bg-blue-soft rounded-2xl flex items-center justify-center border-2 border-border-dark">
                    <Upload size={32} className="text-blue-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-text-main">Drop reference images here</p>
                    <p className="text-sm text-gray-500 mt-1">or click to browse (multiple files supported)</p>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    id="image-upload"
                    onChange={(e) => {
                      const files = e.target.files
                      if (files) {
                        for (let i = 0; i < files.length; i++) {
                          handleImageUpload(files[i], (files[i] as any).path)
                        }
                      }
                      e.target.value = ''
                    }}
                  />
                  <label htmlFor="image-upload">
                    <span className="btn btn-secondary cursor-pointer">
                      Browse Files
                    </span>
                  </label>
                </div>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Upload up to 5 reference images for better style matching
            </p>
          </CardContent>
        </Card>

        {/* Right Column - Task Details */}
        <Card>
          <CardHeader>
            <CardTitle>Task Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Project Selector */}
            <div>
              <label className="block text-sm font-semibold mb-2">Project</label>
              <select
                className="input"
                value={selectedProject}
                onChange={(e) => setSelectedProject(e.target.value)}
              >
                <option value="">Select a project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            {/* Folder Name */}
            <div>
              <label className="block text-sm font-semibold mb-2">Task / Folder Name</label>
              <Input
                placeholder="e.g., product-batch-001"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
              />
            </div>

            {/* Session Chat */}
            <div className="relative">
              <div className="flex items-center justify-between gap-3 mb-2">
                <label className="block text-sm font-semibold">Session Chat</label>
                <Button
                  type="button"
                  size="sm"
                  variant={showNewSession ? 'primary' : 'secondary'}
                  onClick={() => {
                    setShowNewSession(prev => !prev)
                    setSessionSuggestionsOpen(false)
                  }}
                  disabled={!selectedProject}
                >
                  <Plus size={14} />
                  New
                </Button>
              </div>

              <div className="relative">
                <Input
                  placeholder="e.g., gen, sửa lỗi, tách ảnh"
                  value={category}
                  onFocus={() => setSessionSuggestionsOpen(true)}
                  onChange={(e) => {
                    setCategory(e.target.value)
                    setSessionSuggestionsOpen(true)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setSessionSuggestionsOpen(false)
                      clearSessionHover()
                    }
                  }}
                  disabled={!selectedProject}
                  className="pr-10"
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                  onClick={() => setSessionSuggestionsOpen(prev => !prev)}
                  disabled={!selectedProject}
                >
                  <ChevronDown size={16} />
                </button>
              </div>

              {sessionSuggestionsOpen && selectedProject && (
                <div className="absolute z-30 mt-2 w-full rounded-xl border-2 border-border-dark bg-white shadow-card overflow-hidden">
                  {filteredSessions.length > 0 ? (
                    filteredSessions.map(session => (
                      <button
                        key={session.id}
                        type="button"
                        className="relative w-full px-3 py-2 text-left hover:bg-green-soft/30 border-b border-gray-100 last:border-b-0"
                        onMouseEnter={() => handleSessionHover(session)}
                        onMouseLeave={clearSessionHover}
                        onClick={() => selectSession(session)}
                      >
                        <div className="flex items-center gap-2">
                          <Link2 size={14} className="text-primary flex-shrink-0" />
                          <span className="font-semibold text-sm text-text-main">{session.category}</span>
                          {session.description && (
                            <Info size={13} className="text-gray-400 flex-shrink-0" />
                          )}
                        </div>
                        {session.description && (
                          <p className="mt-0.5 text-xs text-gray-500 truncate">{session.description}</p>
                        )}
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-3 text-sm text-gray-500">
                      No session found. Click New to create one.
                    </div>
                  )}
                </div>
              )}

              {hoveredSession && (
                <div className="absolute left-0 top-full z-40 mt-2 w-full rounded-xl border-2 border-border-dark bg-white p-3 shadow-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-text-main">{hoveredSession.category}</p>
                      <p className="mt-1 text-xs text-gray-500">
                        {hoveredSession.description || 'No description'}
                      </p>
                      <p className="mt-2 truncate font-mono text-[11px] text-gray-500">
                        {hoveredSession.conversationUrl}
                      </p>
                      {hoveredSession.lastUsedAt && (
                        <p className="mt-1 text-[11px] text-gray-400">
                          Last used: {new Date(hoveredSession.lastUsedAt).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                    <button type="button" className="text-gray-400" onClick={clearSessionHover}>
                      <X size={14} />
                    </button>
                  </div>
                </div>
              )}

              {showNewSession && (
                <div className="mt-3 rounded-xl border-2 border-border-dark bg-gray-50 p-3 space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <Input
                      placeholder="Name (vd: gen, sửa lỗi, tách ảnh)"
                      value={newSession.name}
                      onChange={(e) => setNewSession({ ...newSession, name: e.target.value })}
                    />
                    <Input
                      placeholder="ChatGPT session URL"
                      value={newSession.url}
                      onChange={(e) => {
                        const url = e.target.value
                        setNewSession({ ...newSession, url })
                        handleParseNewSessionUrl(url)
                      }}
                    />
                  </div>

                  <Input
                    placeholder="Mô tả (vd: dùng để sửa lỗi ảnh, tách ảnh...)"
                    value={newSession.description}
                    onChange={(e) => setNewSession({ ...newSession, description: e.target.value })}
                  />

                  {newSession.url && (
                    <div className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${newSessionParsed?.isValid ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {newSessionParsed?.isValid ? <Check size={13} /> : <X size={13} />}
                      <span>
                        {newSessionParsed?.isValid
                          ? 'Valid ChatGPT URL'
                          : 'URL must be chatgpt.com/c/... or chatgpt.com/g/.../c/...'}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setShowNewSession(false)
                        setNewSession({ name: '', url: '', description: '' })
                        setNewSessionParsed(null)
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSaveNewSession}
                      disabled={savingSession || !newSession.name.trim() || !newSessionParsed?.isValid}
                    >
                      {savingSession ? 'Saving...' : 'Save Session'}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Output Count */}
            <div>
              <label className="block text-sm font-semibold mb-2">Number of Images</label>
              <div className="flex gap-2">
                {[1, 2, 4, 6, 8].map((n) => (
                  <button
                    key={n}
                    className={`
                      flex-1 py-3 rounded-xl font-bold border-2 transition-all
                      ${outputCount === n 
                        ? 'bg-primary text-white border-primary' 
                        : 'bg-white text-text-main border-border-dark hover:bg-gray-50'
                      }
                    `}
                    onClick={() => setOutputCount(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Style Direction */}
            <div>
              <label className="block text-sm font-semibold mb-2">Style Direction</label>
              <div className="flex flex-wrap gap-2">
                {STYLE_DIRECTIONS.map((style) => (
                  <button
                    key={style}
                    className={`
                      px-3 py-1.5 rounded-full text-sm font-medium border-2 transition-all
                      ${styleDirection === style 
                        ? 'bg-primary text-white border-primary' 
                        : 'bg-white text-text-main border-border-dark hover:bg-gray-50'
                      }
                    `}
                    onClick={() => setStyleDirection(styleDirection === style ? '' : style)}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Prompt Editor */}
      <Card>
        <CardHeader>
          <CardTitle>Prompt</CardTitle>
        </CardHeader>
        <CardContent>
          <textarea
            className="input min-h-[200px] resize-none font-mono text-sm"
            placeholder="Describe the image you want to generate. Include details about composition, lighting, style, mood, etc."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <p className="text-xs text-gray-500 mt-2">
            Tip: Be specific about what you want. Include details about subject, setting, lighting, style, and any specific requirements.
          </p>
        </CardContent>
      </Card>

      {/* Additional Options */}
      <Card>
        <CardHeader>
          <CardTitle>Additional Options</CardTitle>
        </CardHeader>
        <CardContent>
          <div>
            <label className="block text-sm font-semibold mb-2">Edit Instruction (optional)</label>
            <Input
              placeholder="Any specific edits or variations you want..."
            />
          </div>
          <div className="mt-4">
            <label className="block text-sm font-semibold mb-2">Notes (optional)</label>
            <textarea
              className="input min-h-[80px] resize-none"
              placeholder="Internal notes about this task..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex gap-4 justify-end">
        <Button variant="secondary" onClick={() => navigate('/tasks')}>
          Cancel
        </Button>
        <Button onClick={handleCreateTask} disabled={loading || !selectedProject || !prompt}>
          {loading ? (
            <div className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full" />
          ) : (
            <>
              <Plus size={20} />
              Create Task
            </>
          )}
        </Button>
      </div>
    </div>
  )
}
