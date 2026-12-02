import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { AppShell } from './components/AppShell'
import { AuthPage } from './pages/AuthPage'
import { Dashboard } from './pages/Dashboard'
import { LandingPage } from './pages/LandingPage'
import { TenderExplorer } from './pages/TenderExplorer'
import { TenderDetails } from './pages/TenderDetails'
import { ContractorProfile } from './pages/ContractorProfile'
import { Recommendations } from './pages/Recommendations'
import { SavedTenders } from './pages/SavedTenders'
import { ProfitabilityCalculator } from './pages/ProfitabilityCalculator'
import './App.css'

const TenderMap = lazy(() => import('./pages/TenderMap.jsx').then(({ TenderMap: page }) => ({ default: page })))

function App() {
  useEffect(() => {
    document.title = 'TenderSaathi | Public tender discovery'
  }, [])

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route element={<AppShell />}>
        <Route path="/tenders" element={<TenderExplorer />} />
        <Route path="/tenders/:id" element={<TenderDetails />} />
        <Route path="/map" element={<Suspense fallback={<div className="dashboard-loading">Loading map…</div>}><TenderMap /></Suspense>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route element={<ProtectedRoute roles={['contractor']} />}>
            <Route path="/profile" element={<ContractorProfile />} />
            <Route path="/recommendations" element={<Recommendations />} />
            <Route path="/saved-tenders" element={<SavedTenders />} />
            <Route path="/calculator" element={<ProfitabilityCalculator />} />
          </Route>
          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="/admin" element={<Dashboard />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
