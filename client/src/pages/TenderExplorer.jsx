import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, FileSearch, Filter, RotateCcw, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { getTenderProvenance } from '../lib/tenderProvenance'
import { SaveTenderButton } from '../components/SaveTenderButton'

const categories = ['', 'Civil Works', 'IT Services', 'Healthcare', 'Electrical', 'Mechanical', 'Consulting', 'Supplies', 'Other',
  'Electrical Works', 'Mechanical Works', 'Consultancy Services',
  'Road Construction', 'Building Construction', 'Civil Engineering', 'Water Supply', 'Sanitation', 'Drainage and Sewerage',
  'IT and Software', 'Networking and Hardware', 'Medical Equipment', 'Hospital Services', 'Education Infrastructure',
  'Furniture Supply', 'Transportation', 'Security Services', 'Cleaning and Maintenance', 'Solar Energy', 'Renewable Energy',
  'Agriculture', 'Irrigation', 'Railway Infrastructure', 'Public Works', 'Urban Development', 'Smart City Projects',
  'Government Vehicle Procurement', 'Printing and Stationery', 'Food Supply', 'Waste Management']
const statuses = ['', 'open', 'closed', 'cancelled', 'unverified', 'draft']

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

export function TenderExplorer() {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = searchParams.get('search') || ''
  const [tenders, setTenders] = useState([])
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [filters, setFilters] = useState(() => ({
    category: '',
    state: '',
    district: '',
    status: '',
    isDemo: '',
    sort: 'createdAt',
    page: 1,
  }))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const params = { limit: 9, page: filters.page, sort: filters.sort }
    if (search) params.search = search
    for (const key of ['category', 'state', 'district', 'status', 'isDemo']) {
      if (filters[key]) params[key] = filters[key]
    }
    api.get('/tenders', { params })
      .then(({ data }) => {
        if (!active) return
        setTenders(data.data)
        setPagination(data.pagination)
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Unable to load tenders.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [filters, search])

  function updateFilter(name, value) {
    setError('')
    if (name === 'search') {
      setLoading(true)
      const next = new URLSearchParams(searchParams)
      if (value) next.set('search', value)
      else next.delete('search')
      setSearchParams(next, { replace: true })
      return
    }
    setLoading(true)
    setFilters((current) => ({ ...current, [name]: value, page: name === 'page' ? value : 1 }))
  }

  function resetFilters() {
    setError('')
    setLoading(true)
    setSearchParams({}, { replace: true })
    setFilters({ category: '', state: '', district: '', status: '', isDemo: '', sort: 'createdAt', page: 1 })
  }

  return (
    <main className="explorer-page">
      <header className="page-heading explorer-heading">
        <div>
          <p className="eyebrow">Tender discovery</p>
          <h1>Find your next opportunity.</h1>
          <p>Search public procurement listings and inspect the source details.</p>
        </div>
        <div className="catalog-count"><strong>{pagination.total.toLocaleString('en-IN')}</strong><span>matching tenders</span></div>
      </header>

      <section className="explorer-filter-panel" aria-label="Tender filters">
        <div className="filter-title"><span><Filter size={17} /> Refine listings</span><button type="button" onClick={resetFilters}><RotateCcw size={14} /> Reset</button></div>
        <div className="explorer-filters">
          <label className="explorer-search">
            <span>Search</span>
            <div className="input-with-icon"><Search size={16} /><input aria-label="Search tenders" placeholder="Title, department or reference" maxLength={100} value={search} onChange={(event) => updateFilter('search', event.target.value)} /></div>
          </label>
          <label>
            <span>Category</span>
            <select aria-label="Category" value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}>
              {categories.map((category) => <option key={category} value={category}>{category || 'All categories'}</option>)}
            </select>
          </label>
          <label>
            <span>State</span>
            <input aria-label="State" placeholder="Any state or territory" maxLength={100} value={filters.state} onChange={(event) => updateFilter('state', event.target.value)} />
          </label>
          <label>
            <span>District</span>
            <input aria-label="District" placeholder="Any district" maxLength={100} value={filters.district} onChange={(event) => updateFilter('district', event.target.value)} />
          </label>
          <label>
            <span>Status</span>
            <select aria-label="Status" value={filters.status} onChange={(event) => updateFilter('status', event.target.value)}>
              {statuses.map((status) => <option key={status} value={status}>{status ? status[0].toUpperCase() + status.slice(1) : 'Any status'}</option>)}
            </select>
          </label>
          <label>
            <span>Data type</span>
            <select aria-label="Data type" value={filters.isDemo} onChange={(event) => updateFilter('isDemo', event.target.value)}>
              <option value="">All records</option>
              <option value="false">Non-demo records</option>
              <option value="true">Demo records</option>
            </select>
          </label>
          <label>
            <span>Sort by</span>
            <select aria-label="Sort tenders" value={filters.sort} onChange={(event) => updateFilter('sort', event.target.value)}>
              <option value="createdAt">Newest added</option>
              <option value="deadline">Submission deadline</option>
              <option value="valueAsc">Value: low to high</option>
              <option value="valueDesc">Value: high to low</option>
            </select>
          </label>
        </div>
      </section>

      <div className="results-toolbar">
        <span>{loading ? 'Updating results…' : `Showing ${tenders.length} of ${pagination.total.toLocaleString('en-IN')} tenders`}</span>
        <span className="results-source-note"><span className="source-key" /> Provenance labels shown on each listing</span>
      </div>

      {error && <div className="page-alert" role="alert">{error}</div>}
      {!loading && !error && tenders.length === 0 && (
        <div className="explorer-empty">
          <span><FileSearch size={24} /></span>
          <h2>No tenders found</h2>
          <p>Try changing your search or clearing one or more filters.</p>
          <button className="button button-outline" onClick={resetFilters}>Clear filters</button>
        </div>
      )}
      {loading && tenders.length === 0 && <div className="dashboard-loading">Loading tender listings…</div>}

      {tenders.length > 0 && (
        <section className={`explorer-grid ${loading ? 'explorer-grid-loading' : ''}`} aria-label="Tender results">
          {tenders.map((tender) => {
            const provenance = getTenderProvenance(tender)
            return (
              <article className="explorer-card" key={tender._id}>
                <div className="explorer-card-top">
                  <span className="explorer-category">{tender.category || 'Category not provided'}</span>
                  <span className={`tender-status status-${tender.status || 'unverified'}`}>{tender.status || 'unverified'}</span>
                </div>
                <div className="explorer-provenance"><span className={provenance.className}>{provenance.label}</span></div>
                <h2><Link to={`/tenders/${tender._id}`}>{tender.title}</Link></h2>
                <p className="explorer-department">{tender.department || 'Department not provided'}</p>
                <div className="explorer-reference">
                  <span>Source reference</span>
                  <strong>{provenance.sourceReference || tender.tenderNumber || 'Not provided'}</strong>
                </div>
                <div className="explorer-facts">
                  <div><span>Location</span><strong>{tender.location?.district || tender.location?.state || 'Not provided'}</strong></div>
                  <div><span>Estimated value</span><strong>{formatCurrency(tender.estimatedValue)}</strong></div>
                  <div><span>Submission deadline</span><strong>{formatDate(tender.submissionDeadline)}</strong></div>
                </div>
                {provenance.sourceName && <p className="explorer-source-name">Source: {provenance.sourceName}</p>}
                <div className="explorer-card-actions">
                  <Link className="explorer-card-link" to={`/tenders/${tender._id}`}>View details <ArrowUpRight size={15} /></Link>
                  <SaveTenderButton tenderId={tender._id} compact />
                </div>
              </article>
            )
          })}
        </section>
      )}

      {pagination.pages > 1 && (
        <nav className="pagination" aria-label="Tender pagination">
          <button className="button button-outline" disabled={pagination.page <= 1 || loading} onClick={() => updateFilter('page', pagination.page - 1)}>Previous</button>
          <span>Page <strong>{pagination.page}</strong> of <strong>{pagination.pages}</strong></span>
          <button className="button button-outline" disabled={pagination.page >= pagination.pages || loading} onClick={() => updateFilter('page', pagination.page + 1)}>Next <ArrowRight size={14} /></button>
        </nav>
      )}
    </main>
  )
}
