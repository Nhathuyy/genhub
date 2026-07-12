import { useState, useEffect } from 'react'
import { Settings, Save, FolderOpen, RefreshCw, Shield, LogIn, Trash2, CheckCircle, AlertCircle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'

async function browseFolder(defaultPath?: string): Promise<string | null> {
  const result = await window.electronAPI.showOpenDialog({
    properties: ['openDirectory'],
    defaultPath: defaultPath || undefined
  })
  if (result.canceled || !result.filePaths[0]) return null
  return result.filePaths[0]
}

interface AppSettings {
  browserProfilePath: string
  cookieFilePath: string
  downloadFolder: string
  defaultOutputRoot: string
  runMode: 'MANUAL' | 'SEMI_AUTO' | 'SUPERVISED'
  maxWaitMinutes: number
  delayBetweenTasks: number
  stableWaitSeconds: number
  partialStableSeconds: number
  autoDownload: boolean
  autoRename: boolean
  folderPattern: string
}

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings>({
    browserProfilePath: '',
    cookieFilePath: '',
    downloadFolder: '',
    defaultOutputRoot: '',
    runMode: 'MANUAL',
    maxWaitMinutes: 5,
    delayBetweenTasks: 2,
    stableWaitSeconds: 3,
    partialStableSeconds: 2,
    autoDownload: true,
    autoRename: true,
    folderPattern: '{project}/{task}'
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [loginStatus, setLoginStatus] = useState<string>('UNKNOWN_STATE')
  const [loginMessage, setLoginMessage] = useState<string>('')
  const [importingCookie, setImportingCookie] = useState(false)
  const [verifyingLogin, setVerifyingLogin] = useState(false)

  useEffect(() => {
    loadSettings()
  }, [])

  async function loadSettings() {
    try {
      const data = await window.electronAPI.getSettings()
      setSettings(data)
    } catch (error) {
      console.error('Failed to load settings:', error)
    } finally {
      setLoading(false)
    }
  }

  async function handleSave() {
    setSaving(true)
    try {
      await window.electronAPI.updateSettings({ ...settings, cookieFilePath: '' })
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (error) {
      console.error('Failed to save settings:', error)
    } finally {
      setSaving(false)
    }
  }

  async function handleImportCookieJson() {
    setImportingCookie(true)
    setLoginMessage('')
    try {
      const result = await window.electronAPI.importCookieJson()
      setLoginStatus(result.status)
      setLoginMessage(result.message || statusToMessage(result.status))
      if (result.status === 'LOGGED_IN') {
        setSettings(prev => ({ ...prev, browserProfilePath: '', cookieFilePath: '' }))
      }
    } catch (error) {
      setLoginStatus('UNKNOWN_STATE')
      setLoginMessage('Cookie import failed.')
    } finally {
      setImportingCookie(false)
    }
  }

  async function handleVerifyLogin() {
    setVerifyingLogin(true)
    setLoginMessage('')
    try {
      const result = await window.electronAPI.verifyManagedProfileLogin()
      setLoginStatus(result.status)
      setLoginMessage(result.message || statusToMessage(result.status))
    } catch {
      setLoginStatus('UNKNOWN_STATE')
      setLoginMessage('Could not verify login state.')
    } finally {
      setVerifyingLogin(false)
    }
  }

  async function handleRemoveSession() {
    const confirmed = confirm('Remove ChatGPT/OpenAI session cookies from the Managed Tool Profile?')
    if (!confirmed) return

    setVerifyingLogin(true)
    setLoginMessage('')
    try {
      const result = await window.electronAPI.removeChatGptSession()
      setLoginStatus(result.status)
      setLoginMessage(result.message || statusToMessage(result.status))
    } catch {
      setLoginStatus('UNKNOWN_STATE')
      setLoginMessage('Could not remove ChatGPT session.')
    } finally {
      setVerifyingLogin(false)
    }
  }

  function statusToMessage(status: string) {
    const messages: Record<string, string> = {
      LOGGED_IN: 'Logged in.',
      LOGIN_REQUIRED: 'Login required.',
      SESSION_EXPIRED: 'Session expired.',
      CHALLENGE_REQUIRED: 'Challenge required.',
      INVALID_FILE: 'Invalid cookie file.',
      UNSUPPORTED_FORMAT: 'Unsupported cookie format.',
      NO_SUPPORTED_COOKIES: 'No supported ChatGPT/OpenAI cookies found.',
      PROFILE_LOCKED: 'Managed Tool Profile is currently open.',
      UNKNOWN_STATE: 'Unknown login state.'
    }
    return messages[status] || messages.UNKNOWN_STATE
  }

  const useManagedProfile = !settings.browserProfilePath

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-text-main">Settings</h1>
          <p className="text-gray-500 mt-1">Configure application preferences</p>
        </div>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <RefreshCw size={20} className="animate-spin" />
          ) : (
            <Save size={20} />
          )}
          {saved ? 'Saved!' : 'Save Settings'}
        </Button>
      </div>

      {/* Browser Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield size={20} className="text-primary" />
            Browser Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="block text-sm font-semibold mb-2">Browser Profile</label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                className={`p-4 rounded-xl border-2 text-left transition-all ${useManagedProfile ? 'bg-green-soft border-primary shadow-card' : 'bg-white border-border-dark hover:bg-gray-50'}`}
                onClick={() => setSettings({ ...settings, browserProfilePath: '', cookieFilePath: '' })}
              >
                <p className="font-semibold">Managed Tool Profile</p>
                <p className="text-xs text-gray-500 mt-1">Recommended isolated profile reused by the tool.</p>
              </button>
              <button
                className={`p-4 rounded-xl border-2 text-left transition-all ${!useManagedProfile ? 'bg-yellow-soft border-yellow-500 shadow-card' : 'bg-white border-border-dark hover:bg-gray-50'}`}
                onClick={() => setSettings({ ...settings, browserProfilePath: settings.browserProfilePath || 'C:\\Users\\Admin\\AppData\\Local\\Google\\Chrome\\User Data\\Profile 1', cookieFilePath: '' })}
              >
                <p className="font-semibold">Existing Chrome Profile</p>
                <p className="text-xs text-gray-500 mt-1">Advanced. Requires Chrome to be fully closed before Runner.</p>
              </button>
            </div>
          </div>

          {!useManagedProfile && (
            <div>
              <label className="block text-sm font-semibold mb-2">Existing Chrome Profile Path</label>
              <div className="flex gap-2">
                <Input
                  placeholder="C:\\Users\\Admin\\AppData\\Local\\Google\\Chrome\\User Data\\Profile 1"
                  value={settings.browserProfilePath}
                  onChange={(e) => setSettings({ ...settings, browserProfilePath: e.target.value, cookieFilePath: '' })}
                  className="flex-1"
                />
                <Button
                  variant="outline"
                  onClick={async () => {
                    const path = await browseFolder(settings.browserProfilePath)
                    if (path) setSettings({ ...settings, browserProfilePath: path, cookieFilePath: '' })
                  }}
                >
                  <FolderOpen size={16} />
                </Button>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Advanced. Do not use this while Chrome is already open.
              </p>
            </div>
          )}

          <div className="rounded-xl border-2 border-border-dark bg-bg-main p-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <label className="block text-sm font-semibold">Login Method</label>
                <p className="text-xs text-gray-500 mt-1">
                  Open Browser & Login, or import a user-selected cookie.json into the Managed Tool Profile.
                </p>
              </div>
              <div className={`inline-flex items-center gap-2 rounded-lg border-2 px-3 py-2 text-sm font-semibold ${loginStatus === 'LOGGED_IN' ? 'bg-green-soft border-primary text-green-700' : 'bg-white border-border-dark text-text-main'}`}>
                {loginStatus === 'LOGGED_IN' ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
                {statusToMessage(loginStatus)}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={handleVerifyLogin} disabled={verifyingLogin}>
                {verifyingLogin ? <RefreshCw size={16} className="animate-spin" /> : <LogIn size={16} />}
                Open Browser & Verify
              </Button>
              <Button variant="outline" onClick={handleImportCookieJson} disabled={importingCookie || !useManagedProfile}>
                {importingCookie ? <RefreshCw size={16} className="animate-spin" /> : <FolderOpen size={16} />}
                Import cookie.json
              </Button>
              <Button variant="danger" onClick={handleRemoveSession} disabled={verifyingLogin || !useManagedProfile}>
                <Trash2 size={16} />
                Remove ChatGPT Session
              </Button>
            </div>
            {loginMessage && (
              <p className="mt-3 text-xs text-gray-600">{loginMessage}</p>
            )}
            {!useManagedProfile && (
              <p className="mt-3 text-xs text-yellow-700">
                Cookie import is only available for Managed Tool Profile.
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold mb-2">Default Output Root</label>
            <div className="flex gap-2">
              <Input
                placeholder="storage/outputs"
                value={settings.defaultOutputRoot}
                onChange={(e) => setSettings({ ...settings, defaultOutputRoot: e.target.value })}
                className="flex-1"
              />
              <Button
                variant="outline"
                onClick={async () => {
                  const path = await browseFolder(settings.defaultOutputRoot)
                  if (path) setSettings({ ...settings, defaultOutputRoot: path })
                }}
              >
                <FolderOpen size={16} />
              </Button>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Default folder for generated images
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Run Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings size={20} className="text-primary" />
            Run Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="block text-sm font-semibold mb-2">Default Run Mode</label>
            <div className="flex gap-3">
              {['MANUAL', 'SEMI_AUTO', 'SUPERVISED'].map((mode) => (
                <button
                  key={mode}
                  className={`
                    flex-1 py-3 px-4 rounded-xl font-semibold border-2 transition-all
                    ${settings.runMode === mode 
                      ? 'bg-primary text-white border-primary' 
                      : 'bg-white text-text-main border-border-dark hover:bg-gray-50'
                    }
                  `}
                  onClick={() => setSettings({ ...settings, runMode: mode as any })}
                >
                  {mode.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-2">Max Wait Time (minutes)</label>
              <Input
                type="number"
                min={1}
                max={60}
                value={settings.maxWaitMinutes}
                onChange={(e) => setSettings({ ...settings, maxWaitMinutes: parseInt(e.target.value) || 5 })}
              />
            </div>
            
            <div>
              <label className="block text-sm font-semibold mb-2">Delay Between Tasks (seconds)</label>
              <Input
                type="number"
                min={0}
                max={300}
                value={settings.delayBetweenTasks}
                onChange={(e) => setSettings({ ...settings, delayBetweenTasks: parseInt(e.target.value) || 0 })}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Detector Settings */}
      <Card>
        <CardHeader>
          <CardTitle>Signal Detector Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-2">Stable Wait (seconds)</label>
              <Input
                type="number"
                min={1}
                max={30}
                value={settings.stableWaitSeconds}
                onChange={(e) => setSettings({ ...settings, stableWaitSeconds: parseInt(e.target.value) || 3 })}
              />
              <p className="text-xs text-gray-500 mt-1">
                Wait time for stable generation
              </p>
            </div>
            
            <div>
              <label className="block text-sm font-semibold mb-2">Partial Stable (seconds)</label>
              <Input
                type="number"
                min={1}
                max={30}
                value={settings.partialStableSeconds}
                onChange={(e) => setSettings({ ...settings, partialStableSeconds: parseInt(e.target.value) || 2 })}
              />
              <p className="text-xs text-gray-500 mt-1">
                Wait time before partial results
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Download Settings */}
      <Card>
        <CardHeader>
          <CardTitle>Download Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
            <div>
              <p className="font-semibold">Auto Download</p>
              <p className="text-sm text-gray-500">Automatically download images when detected</p>
            </div>
            <button
              className={`
                w-14 h-8 rounded-full border-2 border-border-dark transition-all relative
                ${settings.autoDownload ? 'bg-primary' : 'bg-gray-300'}
              `}
              onClick={() => setSettings({ ...settings, autoDownload: !settings.autoDownload })}
            >
              <div className={`
                w-6 h-6 bg-white rounded-full border-2 border-border-dark absolute top-0 transition-all
                ${settings.autoDownload ? 'left-7' : 'left-1'}
              `} />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
            <div>
              <p className="font-semibold">Auto Rename</p>
              <p className="text-sm text-gray-500">Automatically rename downloaded files</p>
            </div>
            <button
              className={`
                w-14 h-8 rounded-full border-2 border-border-dark transition-all relative
                ${settings.autoRename ? 'bg-primary' : 'bg-gray-300'}
              `}
              onClick={() => setSettings({ ...settings, autoRename: !settings.autoRename })}
            >
              <div className={`
                w-6 h-6 bg-white rounded-full border-2 border-border-dark absolute top-0 transition-all
                ${settings.autoRename ? 'left-7' : 'left-1'}
              `} />
            </button>
          </div>

          <div>
            <label className="block text-sm font-semibold mb-2">Folder Pattern</label>
            <Input
              placeholder="{project}/{task}"
              value={settings.folderPattern}
              onChange={(e) => setSettings({ ...settings, folderPattern: e.target.value })}
            />
            <p className="text-xs text-gray-500 mt-1">
              Pattern for organizing output folders: {'{project}'}, {'{task}'}, {'{date}'}, {'{time}'}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// Export as Settings to match the route
export { SettingsPage as Settings }
