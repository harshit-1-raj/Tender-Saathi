import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  BarChart3,
  Building2,
  Database,
  FileText,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import { getTenderProvenance } from '../lib/tenderProvenance'

function formatCurrency(value) {
  if (value == null) return 'Not provided'
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value)
}

function formatDate(value) {
  if (!value) return 'No deadline provided'
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(value))
}

export function Dashboard() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchDashboard = useCallback(async () => {
    const [allResponse, openResponse, demoResponse, recentResponse, healthResponse] = await Promise.all([
      api.get('/tenders', { params: { limit: 1 } }),
      api.get('/tenders', { params: { status: 'open', limit: 1 } }),
      api.get('/tenders', { params: { isDemo: 'true', limit: 1 } }),
      api.get('/tenders', { params: { limit: 4, sort: 'createdAt' } }),
      api.get('/health'),
    ])
    return {
      total: allResponse.data.pagination.total,
      open: openResponse.data.pagination.total,
      demo: demoResponse.data.pagination.total,
      recent: recentResponse.data.data,
      health: healthResponse.data,
    }
  }, [])

  useEffect(() => {
    let active = true
    fetchDashboard()
      .then((dashboardData) => {
        if (active) setData(dashboardData)
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Dashboard data is temporarily unavailable.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [fetchDashboard])

  function loadDashboard() {
    setLoading(true)
    setError('')
    fetchDashboard()
      .then(setData)
      .catch((requestError) => setError(requestError.response?.data?.message || 'Dashboard data is temporarily unavailable.'))
      .finally(() => setLoading(false))
  }

  return (
    <main className="dashboard-page">
      <section className="dashboard-welcome">
        <div>
          <p className="eyebrow">Your workspace</p>
          <h1>Good to see you, {user?.name?.split(' ')[0] || 'there'}.</h1>
          <p>Here’s what’s happening across the TenderSaathi catalog.</p>
        </div>
        <Link className="button button-dark" to="/tenders">Explore tenders <ArrowRight size={16} /></Link>
      </section>

      {error && (
        <div className="page-alert" role="alert">
          <span>{error}</span>
          <button onClick={loadDashboard}><RefreshCw size={15} /> Try again</button>
        </div>
      )}

      {loading && !data ? (
        <div className="dashboard-loading">Loading your workspace data…</div>
      ) : data && (
        <>
          <section className="stat-grid" aria-label="Tender catalog overview">
            <article className="stat-card stat-card-primary">
              <div className="stat-card-top"><span className="stat-icon"><FileText size={18} /></span><span className="stat-trend"><ArrowUpRight size={14} /> Catalog</span></div>
              <p>Total tenders</p>
              <strong>{data.total.toLocaleString('en-IN')}</strong>
              <span className="stat-caption">Records returned by the tender API</span>
            </article>
            <article className="stat-card">
              <div className="stat-card-top"><span className="stat-icon stat-icon-green"><BadgeCheck size={18} /></span><span className="stat-trend">Current status</span></div>
              <p>Open tenders</p>
              <strong>{data.open.toLocaleString('en-IN')}</strong>
              <span className="stat-caption">Listings marked open in the catalog</span>
            </article>
            <article className="stat-card">
              <div className="stat-card-top"><span className="stat-icon stat-icon-amber"><Building2 size={18} /></span><span className="stat-trend">Provenance</span></div>
              <p>Synthetic records</p>
              <strong>{data.demo.toLocaleString('en-IN')}</strong>
              <span className="stat-caption">Clearly labeled sample data</span>
            </article>
            <article className="stat-card">
              <div className="stat-card-top"><span className="stat-icon stat-icon-slate"><Database size={18} /></span><span className={`health-pill health-${data.health.database}`}>{data.health.database}</span></div>
              <p>Database connection</p>
              <strong className="stat-status">{data.health.database}</strong>
              <span className="stat-caption">Reported by the backend health API</span>
            </article>
          </section>

          <section className="dashboard-panels">
            <div className="panel recent-panel">
              <div className="panel-heading">
                <div><p className="eyebrow">Latest additions</p><h2>Recent tenders</h2></div>
                <Link className="text-link" to="/tenders">View catalog <ArrowRight size={15} /></Link>
              </div>
              {data.recent.length === 0 ? (
                <div className="panel-empty">No tenders are available in the catalog yet.</div>
              ) : (
                <div className="recent-list">
                  {data.recent.map((tender) => {
                    const provenance = getTenderProvenance(tender)
                    return (
                      <Link className="recent-row" to={`/tenders/${tender._id}`} key={tender._id}>
                        <span className="recent-file-icon"><FileText size={17} /></span>
                        <span className="recent-main">
                          <strong>{tender.title}</strong>
                          <span>{tender.department || 'Department not provided'}{provenance.sourceName ? ` · ${provenance.sourceName}` : ''}</span>
                        </span>
                        <span className="recent-value"><strong>{formatCurrency(tender.estimatedValue)}</strong><small>{formatDate(tender.submissionDeadline)}</small></span>
                        <span className={provenance.className}>{provenance.label}</span>
                        <ArrowUpRight className="recent-arrow" size={16} />
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>

            <aside className="dashboard-side-column">
              <div className="panel profile-panel">
                <div className="profile-panel-icon"><ShieldCheck size={21} /></div>
                <p className="eyebrow">Account</p>
                <h2>{user?.name}</h2>
                <p className="profile-email">{user?.email}</p>
                <div className="profile-meta"><span>Role</span><strong>{user?.role}</strong></div>
                <div className="profile-meta"><span>API</span><strong className={`api-state api-${data.health.status}`}>{data.health.status}</strong></div>
                {user?.role === 'contractor' && (
                  <div className="dashboard-profile-links">
                    <Link to="/profile">Business profile <ArrowUpRight size={14} /></Link>
                    <Link to="/recommendations">Recommendations <ArrowUpRight size={14} /></Link>
                  </div>
                )}
              </div>
              <div className="catalog-note">
                <div className="catalog-note-head"><BarChart3 size={17} /><span>Data provenance</span></div>
                <p>Listings retain their source labels. Demo and unverified records are never presented as verified government data.</p>
                <Link to="/tenders">Review listings <ArrowRight size={14} /></Link>
              </div>
            </aside>
          </section>
        </>
      )}
    </main>
  )
}
