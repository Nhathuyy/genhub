import { useState, useEffect } from 'react'
import { Plus, FolderOpen, MoreVertical, Trash2, Edit2, ExternalLink } from 'lucide-react'
import { Card, CardContent } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { StatusPill } from '../components/ui/StatusPill'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/Dialog'
import { ChatSessionManager } from '../components/ChatSessionManager'

interface Project {
  id: string
  name: string
  slug: string
  niche: string
  description: string
  outputRoot: string
  createdAt: string
  _count?: { tasks: number }
}

const colorCards = ['blue', 'green', 'pink', 'yellow'] as const

export function Projects() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newProject, setNewProject] = useState({ name: '', niche: '', description: '' })

  useEffect(() => {
    loadProjects()
  }, [])

  async function loadProjects() {
    try {
      const data = await window.electronAPI.getProjects() as any[]
      setProjects(data as any[])
    } catch (error) {
      console.error('Failed to load projects:', error)
    } finally {
      setLoading(false)
    }
  }

  async function handleCreateProject() {
    try {
      const created = await window.electronAPI.createProject(newProject) as any
      setProjects([created, ...projects] as any[])
      setShowCreateModal(false)
      setNewProject({ name: '', niche: '', description: '' })
    } catch (error) {
      console.error('Failed to create project:', error)
    }
  }

  async function handleDeleteProject(id: string) {
    if (!confirm('Are you sure you want to delete this project?')) return
    try {
      await window.electronAPI.deleteProject(id)
      setProjects(projects.filter(p => p.id !== id))
    } catch (error) {
      console.error('Failed to delete project:', error)
    }
  }

  async function handleOpenFolder(projectId: string) {
    try {
      await window.electronAPI.openProjectFolder(projectId)
    } catch (error) {
      console.error('Failed to open folder:', error)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-text-main">Projects</h1>
          <p className="text-gray-500 mt-1">Manage your image generation projects</p>
        </div>
        <Button onClick={() => setShowCreateModal(true)}>
          <Plus size={20} />
          New Project
        </Button>
      </div>

      {/* Projects Grid */}
      {projects.length === 0 ? (
        <Card className="p-12 text-center">
          <FolderOpen size={48} className="mx-auto text-gray-400 mb-4" />
          <h3 className="text-lg font-semibold text-text-main">No projects yet</h3>
          <p className="text-gray-500 mt-2 mb-6">Create your first project to get started</p>
          <Button onClick={() => setShowCreateModal(true)}>
            <Plus size={20} />
            Create Project
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((project, index) => (
            <Card 
              key={project.id} 
              className={`card-${colorCards[index % 4]} border-3 border-border-dark cursor-pointer`}
            >
              <CardContent className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center border-2 border-border-dark">
                    <FolderOpen size={24} className="text-primary" />
                  </div>
                  <div className="flex gap-1">
                    <button 
                      className="p-2 rounded-lg hover:bg-white/50"
                      onClick={(e) => { e.stopPropagation(); handleOpenFolder(project.id) }}
                    >
                      <ExternalLink size={16} />
                    </button>
                    <button 
                      className="p-2 rounded-lg hover:bg-white/50 text-red-500"
                      onClick={(e) => { e.stopPropagation(); handleDeleteProject(project.id) }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                
                <h3 className="font-bold text-lg text-text-main mb-1">{project.name}</h3>
                <p className="text-sm text-gray-600 mb-3">{project.niche}</p>
                
                {project.description && (
                  <p className="text-sm text-gray-500 mb-4 line-clamp-2">{project.description}</p>
                )}

                <div className="mt-4">
                  <ChatSessionManager projectId={project.id} />
                </div>

                <div className="flex items-center justify-between pt-4 border-t-2 border-border-dark/20">
                  <span className="text-sm font-medium text-gray-600">
                    {project._count?.tasks || 0} tasks
                  </span>
                  <span className="text-xs text-gray-400">
                    {new Date(project.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create Project Modal */}
      <Dialog open={showCreateModal} onOpenChange={setShowCreateModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Create New Project</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div>
              <label className="block text-sm font-semibold mb-2">Project Name</label>
              <Input
                placeholder="e.g., Summer Collection 2024"
                value={newProject.name}
                onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
              />
            </div>
            
            <div>
              <label className="block text-sm font-semibold mb-2">Niche / Category</label>
              <Input
                placeholder="e.g., Fashion, Product, Lifestyle"
                value={newProject.niche}
                onChange={(e) => setNewProject({ ...newProject, niche: e.target.value })}
              />
            </div>
            
            <div>
              <label className="block text-sm font-semibold mb-2">Description (optional)</label>
              <textarea
                className="input min-h-[100px] resize-none"
                placeholder="Brief description of this project..."
                value={newProject.description}
                onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="secondary" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleCreateProject}
              disabled={!newProject.name || !newProject.niche}
            >
              Create Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
