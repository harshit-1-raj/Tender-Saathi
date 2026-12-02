import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CircleDollarSign,
  Download,
  ExternalLink,
  FileText,
  MapPin,
  ShieldCheck,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { getTenderProvenance } from '../lib/tenderProvenance'
import { SaveTenderButton } from '../components/SaveTenderButton'

function formatCurrency(value) {
  if (value == null) return 'Not provided'
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value)
}

function formatDate(value, includeTime = false) {
  if (!value) return 'Not provided'
  return new Intl.DateTimeFormat('en-IN', includeTime
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'medium' }).format(new Date(value))
}

export function TenderDetails() {
  const { id } = useParams()
  const [result, setResult] = useState({ id: null, tender: null, error: '' })

  useEffect(() => {
    let active = true
    api.get(`/tenders/${id}`)
      .then(({ data }) => {
        if (active) setResult({ id, tender: data.data, error: '' })
      })
      .catch((requestError) => {
        if (active) setResult({ id, tender: null, error: requestError.response?.data?.message || 'Unable to load tender details.' })
      })
    return () => { active = false }
  }, [id])

  if (result.id !== id) return <main className="detail-page"><div className="dashboard-loading">Loading tender details…</div></main>
  if (result.error) return (
    <main className="detail-page">
      <Link className="back-link" to="/tenders"><ArrowLeft size={16} /> Back to tenders</Link>
      <div className="detail-error" role="alert"><h1>We couldn’t load this tender.</h1><p>{result.error}</p></div>
    </main>
  )
  const tender = result.tender
  if (!tender) return null

  const provenance = getTenderProvenance(tender)
  const location = [tender.location?.district, tender.location?.state].filter(Boolean).join(', ')

  return (
    <main className="detail-page">
      <Link className="back-link" to="/tenders"><ArrowLeft size={16} /> Back to tender explorer</Link>
      <div className="detail-layout">
        <article className="detail-main-card">
          <div className="detail-hero">
            <div className="detail-kickers">
              <span className="explorer-category">{tender.category || 'Category not provided'}</span>
              <span className={`tender-status status-${tender.status || 'unverified'}`}>{tender.status || 'unverified'}</span>
            </div>
            <div className="detail-action-row">
              <SaveTenderButton tenderId={tender._id} />
              <Link className="button button-outline" to={`/calculator?tenderId=${tender._id}`}>Estimate profitability</Link>
            </div>
            <span className={provenance.className}>{provenance.label}</span>
            <p className="detail-department">{tender.department || 'Department not provided'}</p>
            <h1>{tender.title}</h1>
            <p className="detail-tender-number">Tender number: <strong>{tender.tenderNumber}</strong></p>
          </div>

          <section className="detail-section">
            <div className="detail-section-heading"><span className="detail-section-icon"><FileText size={17} /></span><h2>Overview</h2></div>
            <p className="detail-description">{tender.description || 'No description was provided for this listing.'}</p>
          </section>

          <section className="detail-section">
            <div className="detail-section-heading"><span className="detail-section-icon"><CircleDollarSign size={17} /></span><h2>Financial information</h2></div>
            <div className="detail-facts-grid">
              <div><span>Estimated value</span><strong>{formatCurrency(tender.estimatedValue)}</strong></div>
              <div><span>Earnest money deposit (EMD)</span><strong>{formatCurrency(tender.emdAmount)}</strong></div>
              <div><span>Tender fee</span><strong>{formatCurrency(tender.tenderFeeAmount)}</strong></div>
            </div>
          </section>

          <section className="detail-section">
            <div className="detail-section-heading"><span className="detail-section-icon"><CalendarDays size={17} /></span><h2>Important dates</h2></div>
            <div className="detail-facts-grid">
              <div><span>Published</span><strong>{formatDate(tender.publishDate)}</strong></div>
              <div><span>Submission deadline</span><strong>{formatDate(tender.submissionDeadline, true)}</strong></div>
              <div><span>Opening date</span><strong>{formatDate(tender.openingDate, true)}</strong></div>
            </div>
          </section>

          <section className="detail-section detail-section-last">
            <div className="detail-section-heading"><span className="detail-section-icon"><MapPin size={17} /></span><h2>Organization & location</h2></div>
            <div className="detail-facts-grid">
              <div><span>Organization</span><strong>{tender.organization || 'Not provided'}</strong></div>
              <div><span>Department</span><strong>{tender.department || 'Not provided'}</strong></div>
              <div><span>Location</span><strong>{location || 'Not provided'}</strong></div>
            </div>
          </section>

          {tender.eligibility?.length > 0 && (
            <section className="detail-section">
              <div className="detail-section-heading"><span className="detail-section-icon"><ShieldCheck size={17} /></span><h2>Eligibility</h2></div>
              <ul className="detail-list">{tender.eligibility.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>
          )}

          {tender.documentUrls?.length > 0 && (
            <section className="detail-section detail-documents">
              <div className="detail-section-heading"><span className="detail-section-icon"><Download size={17} /></span><h2>Documents</h2></div>
              <ul>
                {tender.documentUrls.map((url) => (
                  <li key={url}>
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      <FileText size={17} />                      <span>{url.split('/').pop() || 'Open document'}<small>Opens on the source website</small></span><ExternalLink size={15} />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>

        <aside className="detail-aside">
          <section className="detail-source-card">
            <div className="detail-source-heading"><ShieldCheck size={19} /><span>Listing provenance</span></div>
            <span className={provenance.className}>{provenance.label}</span>
            <dl>
              <div><dt>Source name</dt><dd>{provenance.sourceName || 'Not provided'}</dd></div>
              <div><dt>Source reference</dt><dd>{provenance.sourceReference || 'Not provided'}</dd></div>
              <div><dt>Source status</dt><dd>{tender.sourceStatus || 'Not provided'}</dd></div>
              <div><dt>Record status</dt><dd>{tender.status || 'unverified'}</dd></div>
            </dl>
            {tender.sourceUrl ? (
              <a className="button button-dark source-button" href={tender.sourceUrl} target="_blank" rel="noopener noreferrer">
                Open original listing <ArrowUpRight size={15} />
              </a>
            ) : <p className="source-unavailable">An original source URL is not available for this record.</p>}
          </section>
          <div className="detail-note"><ShieldCheck size={17} /><p>Always confirm tender requirements and dates on the original source before submitting a bid.</p></div>
          <Link className="detail-explore-link" to="/tenders">Explore more tenders <ArrowRightIcon /></Link>
        </aside>
      </div>
    </main>
  )
}

function ArrowRightIcon() {
  return <ArrowUpRight size={15} />
}
