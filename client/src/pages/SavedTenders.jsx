import { useEffect, useState } from 'react'
import { Bookmark, ExternalLink, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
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

export function SavedTenders() {
  const [tenders, setTenders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [removingId, setRemovingId] = useState('')

  useEffect(() => {
    let active = true
    api.get('/contractor/saved-tenders')
      .then(({ data }) => {
        if (active) setTenders(data.data)
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Unable to load saved tenders.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  async function removeTender(tenderId) {
    setRemovingId(tenderId)
    setError('')
    try {
      await api.delete(`/contractor/saved-tenders/${tenderId}`)
      setTenders((current) => current.filter((tender) => tender._id !== tenderId))
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to remove the saved tender.')
    } finally {
      setRemovingId('')
    }
  }

  return (
    <main className="feature-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Your shortlist</p>
          <h1>Saved tenders</h1>
          <p>Keep opportunities together while you assess their requirements.</p>
        </div>
        <span className="catalog-count"><strong>{tenders.length}</strong><span>saved opportunities</span></span>
      </header>
      {error && <div className="page-alert" role="alert">{error}</div>}
      {loading && <div className="dashboard-loading">Loading your saved tenders…</div>}
      {!loading && tenders.length === 0 && !error && (
        <div className="explorer-empty">
          <span><Bookmark size={23} /></span>
          <h2>Your shortlist is empty</h2>
          <p>Save tenders from the explorer or a tender detail page to review them here.</p>
          <Link className="button button-dark" to="/tenders">Explore tenders</Link>
        </div>
      )}
      {!loading && tenders.length > 0 && (
        <section className="saved-tender-list" aria-label="Saved tender records">
          {tenders.map((tender) => {
            const provenance = getTenderProvenance(tender)
            return (
              <article className="saved-tender-card" key={tender._id}>
                <div>
                  <span className={provenance.className}>{provenance.label}</span>
                  <p className="eyebrow">{provenance.sourceName || 'Source not provided'}</p>
                  <h2><Link to={`/tenders/${tender._id}`}>{tender.title}</Link></h2>
                  <p>{tender.department || 'Department not provided'} · {tender.tenderNumber}</p>
                  <div className="saved-tender-meta">
                    <span>Value: <strong>{formatCurrency(tender.estimatedValue)}</strong></span>
                    <span>Location: <strong>{[tender.location?.district, tender.location?.state].filter(Boolean).join(', ') || 'Not provided'}</strong></span>
                  </div>
                </div>
                <div className="saved-tender-actions">
                  <Link className="button button-outline" to={`/calculator?tenderId=${tender._id}`}>Estimate costs</Link>
                  <Link className="button button-dark" to={`/tenders/${tender._id}`}>View <ExternalLink size={14} /></Link>
                  <button className="saved-remove-button" type="button" disabled={removingId === tender._id} onClick={() => removeTender(tender._id)}>
                    <Trash2 size={15} /> Remove
                  </button>
                </div>
              </article>
            )
          })}
        </section>
      )}
    </main>
  )
}
