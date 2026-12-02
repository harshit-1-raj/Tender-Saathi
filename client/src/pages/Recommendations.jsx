import { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CircleHelp,
  Clock3,
  FileText,
  MapPin,
  Target,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { getTenderProvenance } from '../lib/tenderProvenance'

const weights = [
  ['category', 'Category fit', 25],
  ['distance', 'District distance proxy', 20],
  ['budget', 'Budget fit', 20],
  ['eligibility', 'Eligibility phrase match', 20],
  ['deadline', 'Deadline preparation fit', 15],
]

function currency(value) {
  if (value == null) return 'Not provided'
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value)
}

function daysUntil(value) {
  if (!value) return 'Deadline not provided'
  const days = Math.ceil((new Date(value).getTime() - Date.now()) / (24 * 60 * 60 * 1000))
  if (days < 0) return 'Deadline passed'
  if (days === 0) return 'Deadline today'
  return `${days} day${days === 1 ? '' : 's'} left`
}

export function Recommendations() {
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api.get('/contractor/recommendations', { params: { limit: 30 } })
      .then(({ data }) => {
        if (active) setResult(data)
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Unable to calculate recommendations.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  return (
    <main className="recommendations-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Matched to your business</p>
          <h1>Tender recommendations</h1>
          <p>Understand why a tender may fit, and which details still need your review.</p>
        </div>
        <Link className="button button-outline" to="/profile">Edit business profile <ArrowRight size={15} /></Link>
      </header>

      <section className="recommendation-model-banner">
        <div className="model-banner-icon"><Target size={19} /></div>
        <div>
          <strong>How scoring works</strong>
          <p>Category 25% · Distance proxy 20% · Budget 20% · Eligibility 20% · Deadline 15%. Unavailable signals are excluded and remaining weights are normalized. District scoring does not calculate kilometers.</p>
        </div>
        <Link to="/profile">Scoring details <ArrowUpRight size={14} /></Link>
      </section>

      {error && <div className="page-alert" role="alert">{error}</div>}
      {loading && <div className="dashboard-loading">Matching tenders to your business profile…</div>}
      {!loading && result && !result.profileReady && (
        <div className="recommendation-empty">
          <span><CircleHelp size={23} /></span>
          <h2>Finish your business profile to get matches</h2>
          <p>Add at least one business category and your home district. Other scoring factors become more useful as you add budget, service area, eligibility terms and preparation time.</p>
          <Link className="button button-dark" to="/profile">Complete business profile <ArrowRight size={15} /></Link>
        </div>
      )}
      {!loading && result?.profileReady && result.data.length === 0 && (
        <div className="recommendation-empty">
          <span><FileText size={23} /></span>
          <h2>No current listings to score</h2>
          <p>There are no open or unverified tender records in the catalog right now. Check the explorer again later.</p>
          <Link className="button button-outline" to="/tenders">Explore tender catalog <ArrowRight size={15} /></Link>
        </div>
      )}
      {!loading && result?.profileReady && result.data.length > 0 && (
        <section className="recommendation-list" aria-label="Tender recommendations">
          <div className="recommendation-list-heading">
            <div><p className="eyebrow">Ranked by fit</p><h2>{result.data.length} recommendations</h2></div>
            <span>Scores reflect available data only</span>
          </div>
          {result.data.map(({ tender, match }) => {
            const provenance = getTenderProvenance(tender)
            const location = [tender.location?.district, tender.location?.state].filter(Boolean).join(', ')
            return (
              <article className="recommendation-card" key={tender._id}>
                <div className="recommendation-card-heading">
                  <div className="recommendation-title-block">
                    <div className="recommendation-card-tags">
                      <span className="explorer-category">{tender.category || 'Category not provided'}</span>
                      <span className={provenance.className}>{provenance.label}</span>
                      {tender.status === 'unverified' && <span className="tender-status status-unverified">Status unverified</span>}
                    </div>
                    <p className="recommendation-department">{tender.department || 'Department not provided'}</p>
                    <h3><Link to={`/tenders/${tender._id}`}>{tender.title}</Link></h3>
                    <div className="recommendation-tender-meta">
                      <span><MapPin size={13} /> {location || 'Location not provided'}</span>
                      <span><Clock3 size={13} /> {daysUntil(tender.submissionDeadline)}</span>
                      <span><FileText size={13} /> {tender.sourceReference || tender.tenderNumber || 'Reference not provided'}</span>
                    </div>
                  </div>
                  <div className={`recommendation-score ${match.score >= 75 ? 'recommendation-score-high' : match.score >= 45 ? 'recommendation-score-medium' : 'recommendation-score-low'}`}>
                    <strong>{match.score}<small>%</small></strong>
                    <span>match score</span>
                  </div>
                </div>

                <div className="recommendation-summary">
                  <span><BadgeCheck size={14} /> Based on {match.factorsAvailable} of {match.totalFactors} scoring factors</span>
                  <span>Estimated value: <strong>{currency(tender.estimatedValue)}</strong></span>
                  <span>Source: <strong>{provenance.sourceName || 'Not provided'}</strong></span>
                </div>

                <div className="recommendation-breakdown" aria-label="Score breakdown">
                  {weights.map(([key, label, defaultWeight]) => {
                    const factor = match.breakdown.find((item) => item.key === key)
                    return (
                      <section className={`factor-row ${factor?.available ? '' : 'factor-row-unavailable'}`} key={key}>
                        <div className="factor-heading">
                          <span>{label}</span>
                          <span>{factor?.available ? `${factor.score}%` : 'Unavailable'}</span>
                        </div>
                        <div
                          className="factor-track"
                          role={factor?.available ? 'progressbar' : undefined}
                          aria-label={factor?.available ? `${label} score` : undefined}
                          aria-valuemin={factor?.available ? 0 : undefined}
                          aria-valuemax={factor?.available ? 100 : undefined}
                          aria-valuenow={factor?.available ? factor.score : undefined}
                        >
                          <span style={{ width: `${factor?.score ?? 0}%` }} />
                        </div>
                        <div className="factor-contribution">
                          <span>{factor?.available ? `${factor.contribution} normalized points` : 'Not included in total'}</span>
                          <span>{result.weights?.[key] ?? defaultWeight}% weight</span>
                        </div>
                        <ul>
                          {(factor?.reasons || []).map((reason) => <li key={reason}>{reason}</li>)}
                        </ul>
                      </section>
                    )
                  })}
                </div>

                <div className="recommendation-card-footer">
                  <span>Confirm requirements and dates with the original tender source.</span>
                  <div className="recommendation-card-actions">
                    <Link to={`/map?tenderId=${encodeURIComponent(tender._id)}`}><MapPin size={15} /> View location</Link>
                    <Link to={`/tenders/${tender._id}`}>Review tender <ArrowUpRight size={15} /></Link>
                  </div>
                </div>
              </article>
            )
          })}
        </section>
      )}
    </main>
  )
}
