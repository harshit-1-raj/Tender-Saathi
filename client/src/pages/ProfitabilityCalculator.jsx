import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Calculator, CircleHelp } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { calculateProfitability } from '../lib/profitability'

const costFields = [
  ['materials', 'Materials and supplies'],
  ['labour', 'Labour and subcontractors'],
  ['equipment', 'Equipment and machinery'],
  ['logistics', 'Transport and logistics'],
  ['tenderFee', 'Non-refundable tender fee'],
  ['other', 'Other estimated costs and taxes'],
]

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value)
}

export function ProfitabilityCalculator() {
  const [searchParams] = useSearchParams()
  const tenderId = searchParams.get('tenderId')
  const [revenue, setRevenue] = useState('')
  const [costs, setCosts] = useState(Object.fromEntries(costFields.map(([key]) => [key, ''])))
  const [tender, setTender] = useState(null)
  const [error, setError] = useState('')
  const [loadedTenderId, setLoadedTenderId] = useState(null)
  const loadingTender = Boolean(tenderId) && loadedTenderId !== tenderId
  const result = useMemo(() => calculateProfitability(revenue, costs), [revenue, costs])
  const activeTender = tenderId && loadedTenderId === tenderId ? tender : null

  useEffect(() => {
    if (!tenderId) return undefined

    let active = true
    api.get(`/tenders/${tenderId}`)
      .then(({ data }) => {
        if (!active) return
        setTender(data.data)
        setLoadedTenderId(tenderId)
        setError('')
        if (data.data.estimatedValue != null) setRevenue(String(data.data.estimatedValue))
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || 'Unable to load the tender estimate.')
          setLoadedTenderId(tenderId)
        }
      })
    return () => { active = false }
  }, [tenderId])

  function updateCost(field, value) {
    setCosts((current) => ({ ...current, [field]: value }))
  }

  return (
    <main className="feature-page">
      <Link className="back-link" to={tenderId ? `/tenders/${tenderId}` : '/saved-tenders'}><ArrowLeft size={16} /> {tenderId ? 'Back to tender' : 'Saved tenders'}</Link>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Bid planning tool</p>
          <h1>Profitability calculator</h1>
          <p>Estimate your potential margin using your own revenue and cost assumptions.</p>
        </div>
        <span className="model-banner-icon"><Calculator size={19} /></span>
      </header>

      {tenderId && error && <div className="page-alert" role="alert">{error}</div>}
      {activeTender && (
        <div className="calculator-tender-context">
          <strong>{activeTender.title}</strong>
          <span>Published estimated value: {activeTender.estimatedValue == null ? 'Not provided' : formatCurrency(activeTender.estimatedValue)}. Review and replace the revenue input with your own bid assumption.</span>
          {activeTender.emdAmount != null && <span>EMD: {formatCurrency(activeTender.emdAmount)} — treated as a refundable cash requirement, not an expense.</span>}
        </div>
      )}
      {loadingTender && <div className="dashboard-loading">Loading tender context…</div>}
      <div className="calculator-layout">
        <section className="calculator-panel">
          <div className="detail-section-heading"><span className="detail-section-icon"><Calculator size={17} /></span><h2>Your assumptions</h2></div>
          <label className="calculator-field">
            <span>Expected contract revenue (INR)</span>
            <input aria-label="Expected contract revenue" type="number" min="0" max="999999999999999" step="0.01" value={revenue} onChange={(event) => setRevenue(event.target.value)} />
          </label>
          <div className="calculator-costs">
            {costFields.map(([key, label]) => (
              <label className="calculator-field" key={key}>
                <span>{label} (INR)</span>
                <input aria-label={label} type="number" min="0" max="999999999999999" step="0.01" value={costs[key]} onChange={(event) => updateCost(key, event.target.value)} />
              </label>
            ))}
          </div>
          <div className="calculator-disclaimer"><CircleHelp size={16} /><p>Planning estimate only. Verify taxes, contract conditions, working capital and all bid costs before making a decision. Refundable EMD is excluded from expense totals.</p></div>
        </section>

        <aside className="calculator-result-card" aria-live="polite">
          <p className="eyebrow">Estimate</p>
          <h2>Potential outcome</h2>
          {!revenue && <p className="calculator-empty">Enter an expected contract revenue to see an estimate.</p>}
          {result && revenue && (
            <>
              <div><span>Total estimated costs</span><strong>{formatCurrency(result.totalCosts)}</strong></div>
              <div className={result.netProfit < 0 ? 'calculator-negative' : 'calculator-positive'}>
                <span>Estimated net profit</span><strong>{formatCurrency(result.netProfit)}</strong>
              </div>
              <div><span>Profit margin</span><strong>{result.margin == null ? 'Not available' : `${result.margin.toFixed(1)}%`}</strong></div>
            </>
          )}
          {!result && revenue && <p className="page-alert" role="alert">Enter valid non-negative amounts.</p>}
        </aside>
      </div>
    </main>
  )
}
