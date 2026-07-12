import { Outlet, Link, useLocation } from 'react-router-dom'
import { 
  LayoutDashboard, 
  FolderOpen, 
  CheckSquare, 
  PenTool, 
  PlayCircle, 
  Image, 
  Settings,
  Menu,
  X
} from 'lucide-react'
import { useState } from 'react'

const navItems = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/projects', label: 'Projects', icon: FolderOpen },
  { path: '/tasks', label: 'Tasks', icon: CheckSquare },
  { path: '/input', label: 'Input Studio', icon: PenTool },
  { path: '/runner', label: 'Runner', icon: PlayCircle },
  { path: '/gallery', label: 'Gallery', icon: Image },
  { path: '/settings', label: 'Settings', icon: Settings },
]

export function Layout() {
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex min-h-screen bg-bg-main">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/30 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-50
        w-64 bg-white border-r-3 border-border-dark
        transform transition-transform duration-200 ease-in-out
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="p-6 border-b-3 border-border-dark">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center shadow-card">
                  <span className="text-white font-bold text-lg">CI</span>
                </div>
                <div>
                  <h1 className="font-bold text-lg text-text-main">ChatGPT</h1>
                  <p className="text-xs text-gray-500">Image Studio</p>
                </div>
              </div>
              <button 
                className="lg:hidden p-2 rounded-lg hover:bg-gray-100"
                onClick={() => setSidebarOpen(false)}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-4 space-y-2">
            {navItems.map((item) => {
              const isActive = location.pathname.startsWith(item.path)
              const Icon = item.icon
              
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`
                    flex items-center gap-3 px-4 py-3 rounded-xl
                    font-semibold text-sm transition-all
                    ${isActive 
                      ? 'bg-primary text-white shadow-card' 
                      : 'text-text-main hover:bg-gray-100'
                    }
                  `}
                  onClick={() => setSidebarOpen(false)}
                >
                  <Icon size={20} />
                  {item.label}
                </Link>
              )
            })}
          </nav>

          {/* Footer */}
          <div className="p-4 border-t-3 border-border-dark">
            <div className="card card-blue p-4 rounded-xl">
              <p className="text-xs font-medium text-text-main">
                Windows Desktop App v1.0
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Local-only • Privacy-first
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 min-h-screen">
        {/* Mobile header */}
        <div className="lg:hidden flex items-center gap-4 p-4 bg-white border-b-3 border-border-dark">
          <button 
            className="p-2 rounded-lg hover:bg-gray-100"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={24} />
          </button>
          <h2 className="font-bold text-lg">
            {navItems.find(item => location.pathname.startsWith(item.path))?.label || 'ChatGPT Image Studio'}
          </h2>
        </div>

        {/* Page content */}
        <div className="p-6 lg:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
