import { useState, useEffect } from 'react'
import { Link2, Plus, Trash2, ExternalLink, RefreshCw, Check, X, Save } from 'lucide-react'
import { Card, CardContent } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'

interface ChatSession {
  id: string
  projectId: string
  category: string
  conversationUrl: string
  gptId: string | null
  conversationId: string | null
  description: string | null
  isActive: boolean
  lastUsedAt: string | null
  createdAt: string
  updatedAt: string
}

interface ChatSessionManagerProps {
  projectId: string
}

export function ChatSessionManager({ projectId }: ChatSessionManagerProps) {
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [loading, setLoading] = useState(true)
  const [editingCategory, setEditingCategory] = useState<string | null>(null)
  const [formData, setFormData] = useState({ category: '', url: '', description: '' })
  const [urlParsed, setUrlParsed] = useState<{ gptId: string | null; conversationId: string | null; isValid: boolean } | null>(null)

  useEffect(() => {
    loadSessions()
  }, [projectId])

  async function loadSessions() {
    try {
      setLoading(true)
      const data = await window.electronAPI.getChatSessions(projectId)
      setSessions(data || [])
    } catch (error) {
      console.error('Failed to load chat sessions:', error)
    } finally {
      setLoading(false)
    }
  }

  async function handleParseUrl(url: string) {
    if (!url.trim()) {
      setUrlParsed(null)
      return
    }
    const parsed = await window.electronAPI.parseChatGptUrl(url)
    setUrlParsed(parsed)
  }

  async function handleSave() {
    if (!formData.category.trim() || !formData.url.trim()) {
      alert('Vui lòng nhập Session key và URL')
      return
    }

    const result = await window.electronAPI.upsertChatSession({
      projectId,
      category: formData.category.trim(),
      conversationUrl: formData.url.trim(),
      description: formData.description.trim() || undefined
    })

    if (result.success) {
      await loadSessions()
      setFormData({ category: '', url: '', description: '' })
      setUrlParsed(null)
      setEditingCategory(null)
    } else {
      alert('Lỗi: ' + (result.error || 'Unknown'))
    }
  }

  function handleEdit(session: ChatSession) {
    setEditingCategory(session.category)
    setFormData({
      category: session.category,
      url: session.conversationUrl,
      description: session.description || ''
    })
    handleParseUrl(session.conversationUrl)
  }

  async function handleDelete(id: string) {
    if (!confirm('Xóa session này?')) return
    await window.electronAPI.deleteChatSession(id)
    await loadSessions()
  }

  async function handleOpenInChrome(session: ChatSession) {
    await window.electronAPI.markChatSessionUsed(session.id)
    await window.electronAPI.openChrome('Profile 71', session.conversationUrl)
  }

  return (
    <Card>
      <CardContent>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Link2 size={18} className="text-blue-500" />
            <h3 className="font-semibold">Chat Sessions</h3>
          </div>
          <Button size="sm" variant="ghost" onClick={loadSessions}>
            <RefreshCw size={14} />
          </Button>
        </div>

        <p className="text-xs text-gray-500 mb-3">
          Mỗi project có thể có nhiều session theo mục đích như gen, fix-loi, tach-anh, upscale. Session key phải là duy nhất trong project.
        </p>

        {/* Form thêm/sửa */}
        <div className="bg-gray-50 dark:bg-gray-800 p-3 rounded mb-4 space-y-2">
          <Input
            placeholder="Session key (vd: gen, fix-loi, tach-anh...)"
            value={formData.category}
            onChange={(e) => setFormData({ ...formData, category: e.target.value })}
          />
          <Input
            placeholder="Paste URL ChatGPT session (vd: https://chatgpt.com/g/g-p-xxx-name/c/yyy)"
            value={formData.url}
            onChange={(e) => {
              setFormData({ ...formData, url: e.target.value })
              handleParseUrl(e.target.value)
            }}
          />
          {urlParsed && (
            <div className={`text-xs p-2 rounded ${urlParsed.isValid ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
              {urlParsed.isValid ? (
                <>
                  <Check size={12} className="inline" /> Valid URL
                  {urlParsed.gptId && <span className="ml-2">• GPT: <code>{urlParsed.gptId}</code></span>}
                  {urlParsed.conversationId && <span className="ml-2">• Conv: <code>{urlParsed.conversationId.slice(0, 12)}...</code></span>}
                </>
              ) : (
                <>
                  <X size={12} className="inline" /> URL không hợp lệ. Dùng link chatgpt.com/c/... hoặc chatgpt.com/g/.../c/...
                </>
              )}
            </div>
          )}
          <Input
            placeholder="Mô tả (optional, vd: session để sửa lỗi ảnh)"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={handleSave} disabled={!urlParsed?.isValid}>
              <Save size={14} />
              {editingCategory ? 'Cập nhật' : 'Lưu Session'}
            </Button>
            {editingCategory && (
              <Button size="sm" variant="ghost" onClick={() => {
                setEditingCategory(null)
                setFormData({ category: '', url: '', description: '' })
                setUrlParsed(null)
              }}>
                Hủy
              </Button>
            )}
          </div>
        </div>

        {/* Danh sách sessions */}
        {loading ? (
          <div className="text-center text-sm text-gray-500 py-4">Loading...</div>
        ) : sessions.length === 0 ? (
          <div className="text-center text-sm text-gray-500 py-6">
            Chưa có session nào. Tạo các session key như gen, fix-loi, tach-anh để dùng nhiều chat trong cùng project.
          </div>
        ) : (
          <div className="space-y-2">
            {sessions.map(session => (
              <div
                key={session.id}
                className="flex items-center justify-between p-3 bg-white dark:bg-gray-900 rounded border border-gray-200 dark:border-gray-700"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm flex items-center gap-2">
                    {session.category}
                    {session.lastUsedAt && (
                      <span className="text-xs text-gray-400">
                        • dùng {new Date(session.lastUsedAt).toLocaleDateString('vi-VN')}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-500 truncate">{session.conversationUrl}</div>
                  {session.description && (
                    <div className="text-xs text-gray-400 italic mt-0.5">{session.description}</div>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="ghost" onClick={() => handleOpenInChrome(session)} title="Mở trong Chrome">
                    <ExternalLink size={14} />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => handleEdit(session)} title="Sửa">
                    <span className="text-xs">Edit</span>
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => handleDelete(session.id)} title="Xóa">
                    <Trash2 size={14} className="text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
