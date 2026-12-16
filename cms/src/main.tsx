import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Guard, RequireAuth } from './components/RequireAuth'
import { applyTheme } from './lib/theme'
import { ToastProvider } from './components/ui'
import Activities from './pages/Activities'
import Bundles from './pages/Bundles'
import AiMentor from './pages/AiMentor'
import Cohorts from './pages/Cohorts'
import Comments from './pages/Comments'
import Courses from './pages/Courses'
import Dashboard from './pages/Dashboard'
import Flags from './pages/Flags'
import Learners from './pages/Learners'
import Messages from './pages/Messages'
import Login from './pages/Login'
import Sections from './pages/Sections'
import Taxonomy from './pages/Taxonomy'
import LearningPaths from './pages/LearningPaths'
import Suggestions from './pages/Suggestions'
import Notifications from './pages/Notifications'
import Reels from './pages/Reels'
import Security from './pages/Security'
import Team from './pages/Team'
import './styles.css'

applyTheme()


createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            element={
              <RequireAuth>
                <Layout />
              </RequireAuth>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="courses/*" element={<Courses />} />
            <Route path="reels/*" element={<Reels />} />
            <Route path="activities/*" element={<Activities />} />
            <Route path="bundles/*" element={<Bundles />} />
            <Route path="ai-mentor" element={<AiMentor />} />
            <Route path="cohorts/*" element={<Cohorts />} />
            <Route path="sections/*" element={<Sections />} />
            <Route path="taxonomy" element={<Taxonomy />} />
            <Route path="paths" element={<LearningPaths />} />
            <Route path="suggestions" element={<Suggestions />} />
            <Route path="videos" element={<Navigate to="/activities?type=video" replace />} />
            <Route path="notes" element={<Navigate to="/activities?type=notes" replace />} />
            <Route path="comments" element={<Comments />} />
            <Route path="learners" element={<Guard area="learners"><Learners /></Guard>} />
            <Route path="notifications/*" element={<Notifications />} />
            <Route path="messages/*" element={<Messages />} />
            <Route path="flags" element={<Guard area="settings"><Flags /></Guard>} />
            <Route path="security" element={<Guard area="settings"><Security /></Guard>} />
            <Route path="team" element={<Guard area="team"><Team /></Guard>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  </StrictMode>,
)
