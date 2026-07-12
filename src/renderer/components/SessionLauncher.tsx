import { useState, useEffect } from 'react'
import { Link2, ExternalLink, AlertCircle } from 'lucide-react'
import { Button } from './ui/Button'
import { Input } from './ui/Input'

interface Project {
  id: string
  name: string
}

interface ChatSession {
  id: string
  projectId: string
  category: string
  conversationUrl: string
  description: string | null
}

export function SessionLauncher() {
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [categoryInput, setCategoryInput] = useState<string>('')
  const [session, setSession] = useState<ChatSession | null>(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string>('')

  useEffect(() => {
    loadProjects()
  }, [])

  async function loadProjects() {
    try {
      const data = await window.electronAPI.getProjects()
      setProjects(data as any)
      if (data.length > 0) {
        setSelectedProjectId((data as any)[0].id)
      }
    } catch (error) {
      console.error('Failed to load projects:', error)
    }
  }

  async function handleLookup() {
    if (!selectedProjectId || !categoryInput.trim()) {
      setMessage('Chọn Project và nhập Category')
      return
    }
    try {
      setLoading(true)
      const result = await window.electronAPI.getChatSessionByCategory(
        selectedProjectId,
        categoryInput.trim()
      )
      if (result) {
        setSession(result)
        setMessage('')
      } else {
        setSession(null)
        setMessage(`Không tìm thấy session cho category "${categoryInput}". Vào Project Detail để tạo.`)
      }
    } catch (error) {
      console.error('Failed to lookup session:', error)
      setMessage('Lỗi khi tra cứu session')
    } finally {
      setLoading(false)
    }
  }

  async function handleOpen() {
    if (!session) return
    await window.electronAPI.markChatSessionUsed(session.id)
    await window.electronAPI.openChrome('Profile 71', session.conversationUrl)
    setMessage(`✓ Đã mở session "${session.category}" trong Chrome`)
  }

  return (
    <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-950/30 rounded-xl border-2 border-blue-200">
      <div className="flex items-center gap-2 mb-2">
        <Link2 size={16} className="text-blue-600" />
        <p className="text-sm font-semibold text-blue-900">Open Session by Category</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <select
          className="text-sm px-3 py-2 rounded border border-gray-300 bg-white"
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
        >
          <option value="">-- Chọn Project --</option>
          {projects.map(p => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>

        <Input
          placeholder="Nhập Category (vd: Konoha)"
          value={categoryInput}
          onChange={(e) => setCategoryInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
        />

        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={handleLookup} disabled={loading}>
            Tra cứu
          </Button>
          {session && (
            <Button size="sm" onClick={handleOpen}>
              <ExternalLink size={14} />
              Mở Chrome
            </Button>
          )}
        </div>
      </div>

      {session && (
        <div className="mt-2 text-xs text-gray-600 bg-white p-2 rounded">
          <strong>{session.category}</strong>: <span className="font-mono text-[10px]">{session.conversationUrl}</span>
        </div>
      )}

      {message && (
        <div className="mt-2 text-xs text-amber-700 bg-amber-50 p-2 rounded flex items-start gap-1">
          <AlertCircle size={12} className="mt-0.5 flex-shrink-0" />
          <span>{message}</span>
        </div>
      )}
    </div>
  )
}
