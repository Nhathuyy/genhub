import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Layout } from './components/layout/Layout'
import { Dashboard } from './pages/Dashboard'
import { Projects } from './pages/Projects'
import { TaskBoard } from './pages/TaskBoard'
import { InputStudio } from './pages/InputStudio'
import { RunnerConsole } from './pages/RunnerConsole'
import { Gallery } from './pages/Gallery'
import { Settings } from './pages/Settings'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="projects" element={<Projects />} />
          <Route path="tasks" element={<TaskBoard />} />
          <Route path="tasks/:projectId" element={<TaskBoard />} />
          <Route path="input" element={<InputStudio />} />
          <Route path="input/:projectId" element={<InputStudio />} />
          <Route path="runner" element={<RunnerConsole />} />
          <Route path="gallery" element={<Gallery />} />
          <Route path="gallery/:projectId" element={<Gallery />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
