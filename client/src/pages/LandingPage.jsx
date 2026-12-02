import { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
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
  if (!value) return 'Not provided'
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(value))
}

export function LandingPage() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [tenders, setTenders] = useState([])
  const [totalTenders, setTotalTenders] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api.get('/tenders', { params: { limit: 3, sort: 'createdAt' } })
      .then(({ data }) => {
        if (!active) return
        setTenders(data.data)
        setTotalTenders(data.pagination.total)
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Tender listings are temporarily unavailable.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  function handleSearch(event) {
    event.preventDefault()
    const value = query.trim()
    navigate(value ? `/tenders?search=${encodeURIComponent(value)}` : '/tenders')
  }

  return (
    <div className="landing-page">
      <header className="landing-nav">
        <Link className="brand-lockup" to="/">
          <span className="brand-mark"><ShieldCheck size={21} strokeWidth={2.2} /></span>
          <span className="brand-name">Tender<span>Saathi</span></span>
        </Link>
        <nav className="landing-nav-links" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#latest-tenders">Latest tenders</a>
        </nav>
        <div className="landing-nav-actions">
          <Link className="landing-signin" to="/login">Sign in</Link>
          <Link className="button button-dark landing-register" to="/register">Create account <ArrowUpRight size={15} /></Link>
        </div>
      </header>

      <main>
        <section className="landing-hero">
          <div className="hero-grid-pattern" aria-hidden="true" />
          <div className="hero-copy">
            <div className="hero-kicker"><span className="hero-kicker-dot" /> Procurement opportunities, made clearer</div>
            <h1>Find the right tender.<br /><span>Build what’s next.</span></h1>
            <p className="hero-description">
              A clearer way to discover public procurement opportunities, understand requirements, and follow the source.
            </p>
            <form className="hero-search" onSubmit={handleSearch}>
              <Search size={19} />
              <input
                aria-label="Search tender opportunities"
                placeholder="Try a department, tender title or reference"
                maxLength={100}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <button type="submit">Search tenders <ArrowRight size={16} /></button>
            </form>
            <div className="hero-trustline">
              <span><ShieldCheck size={15} /> Source-aware listings</span>
              <span className="trust-separator" />
              <span><Building2 size={15} /> Public opportunities</span>
            </div>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="hero-orbit hero-orbit-one" />
            <div className="hero-orbit hero-orbit-two" />
            <div className="hero-glow" />
            <div className="hero-stamp"><Sparkles size={16} /> Built for better discovery</div>
            <div className="hero-document">
              <div className="document-topline"><span /><span /><span /></div>
              <div className="document-emblem"><ShieldCheck size={23} /></div>
              <span className="document-label">PUBLIC PROCUREMENT</span>
              <span className="document-rule document-rule-long" />
              <span className="document-rule" />
              <span className="document-rule document-rule-mid" />
              <div className="document-seal"><BadgeCheck size={27} /></div>
            </div>
            <div className="hero-floating-card">
              <span className="floating-icon"><Search size={16} /></span>
              <span><strong>One place to explore</strong><small>Search public tenders with clarity</small></span>
            </div>
          </div>
        </section>

        <section className="landing-proof" id="how-it-works">
          <div className="proof-item">
            <span className="proof-icon"><Search size={18} /></span>
            <div><strong>Explore with purpose</strong><span>Search, filter and sort listings using the tender data available.</span></div>
          </div>
          <div className="proof-item">
            <span className="proof-icon proof-icon-green"><BadgeCheck size={18} /></span>
            <div><strong>Know the source</strong><span>See when a listing is verified, imported, or marked as demo.</span></div>
          </div>
          <div className="proof-item">
            <span className="proof-icon proof-icon-amber"><Building2 size={18} /></span>
            <div><strong>Details that matter</strong><span>Review deadlines, departments and original source links.</span></div>
          </div>
        </section>

        <section className="latest-section" id="latest-tenders">
          <div className="section-heading">
            <div>
              <p className="eyebrow">From the current listing</p>
              <h2>Explore opportunities</h2>
              <p className="section-subtitle">
                {totalTenders === null ? 'Listings are loaded from the TenderSaathi API.' : `${totalTenders.toLocaleString('en-IN')} tenders currently available in the catalog.`}
              </p>
            </div>
            <Link className="text-link" to="/tenders">Explore all tenders <ArrowRight size={16} /></Link>
          </div>

          {loading && <div className="listing-state">Loading live catalog listings…</div>}
          {error && <div className="listing-state listing-error" role="alert">{error}</div>}
          {!loading && !error && tenders.length === 0 && (
            <div className="listing-state">There are no tender records in the catalog yet.</div>
          )}
          {!loading && tenders.length > 0 && (
            <div className="landing-tender-grid">
              {tenders.map((tender) => {
                const provenance = getTenderProvenance(tender)
                return (
                  <article className="landing-tender-card" key={tender._id}>
                    <div className="landing-card-meta">
                      <span className="landing-category">{tender.category || 'Category not provided'}</span>
                      <span className={provenance.className}>{provenance.label}</span>
                    </div>
                    <p className="landing-tender-dept">{tender.department || 'Department not provided'}</p>
                    <h3>{tender.title}</h3>
                    <div className="landing-tender-facts">
                      <span><small>Reference</small><strong>{tender.sourceReference || tender.tenderNumber}</strong></span>
                      <span><small>Deadline</small><strong>{formatDate(tender.submissionDeadline)}</strong></span>
                      <span><small>Estimated value</small><strong>{formatCurrency(tender.estimatedValue)}</strong></span>
                    </div>
                    <Link to={`/tenders/${tender._id}`} className="landing-card-link">View tender details <ArrowUpRight size={15} /></Link>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="landing-footer">
        <Link className="brand-lockup" to="/">
          <span className="brand-mark"><ShieldCheck size={18} /></span>
          <span className="brand-name">Tender<span>Saathi</span></span>
        </Link>
        <span>Clearer access to public procurement information.</span>
        <Link to="/tenders">Browse tenders <ArrowRight size={14} /></Link>
      </footer>
    </div>
  )
}
