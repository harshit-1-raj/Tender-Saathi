import { useEffect, useState } from 'react'
import { ArrowRight, Check, Save, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'

const categories = ['Civil Works', 'IT Services', 'Healthcare', 'Electrical', 'Mechanical', 'Consulting', 'Supplies', 'Other']

function profileFromApi(profile = {}) {
  return {
    businessName: profile.businessName || '',
    categories: profile.categories || [],
    state: profile.state || 'Bihar',
    district: profile.district || '',
    coverageDistricts: (profile.coverageDistricts || []).join(', '),
    minTenderValue: profile.minTenderValue == null ? '' : String(profile.minTenderValue),
    maxTenderValue: profile.maxTenderValue == null ? '' : String(profile.maxTenderValue),
    eligibilityTerms: (profile.eligibilityTerms || []).join('\n'),
    minimumPreparationDays: String(profile.minimumPreparationDays ?? 14),
  }
}

function splitList(value) {
  return [...new Set(value.split(/[,\n]/).map((part) => part.trim()).filter(Boolean))]
}

export function ContractorProfile() {
  const [form, setForm] = useState(profileFromApi())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let active = true
    api.get('/contractor/profile')
      .then(({ data }) => {
        if (active) setForm(profileFromApi(data.profile))
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Unable to load your business profile.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  function update(field, value) {
    setSaved(false)
    setForm((current) => ({ ...current, [field]: value }))
  }

  function toggleCategory(category) {
    const categories = form.categories.includes(category)
      ? form.categories.filter((item) => item !== category)
      : [...form.categories, category]
    update('categories', categories)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSaved(false)
    if (form.minTenderValue && form.maxTenderValue && Number(form.minTenderValue) > Number(form.maxTenderValue)) {
      setError('Minimum tender value cannot exceed maximum tender value.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        businessName: form.businessName.trim(),
        categories: form.categories,
        state: form.state.trim(),
        district: form.district.trim(),
        coverageDistricts: splitList(form.coverageDistricts),
        eligibilityTerms: splitList(form.eligibilityTerms),
        minimumPreparationDays: Number(form.minimumPreparationDays),
      }
      if (form.minTenderValue !== '') payload.minTenderValue = Number(form.minTenderValue)
      if (form.maxTenderValue !== '') payload.maxTenderValue = Number(form.maxTenderValue)
      const { data } = await api.put('/contractor/profile', payload)
      setForm(profileFromApi(data.profile))
      setSaved(true)
    } catch (requestError) {
      const validationMessage = requestError.response?.data?.errors?.[0]?.message
      setError(validationMessage || requestError.response?.data?.message || 'Unable to save your profile.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="profile-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Contractor workspace</p>
          <h1>Business profile</h1>
          <p>Tell us what your business does and where it can work. Your profile powers transparent tender matches.</p>
        </div>
        <Link className="button button-outline" to="/recommendations">See recommendations <ArrowRight size={15} /></Link>
      </header>

      <div className="profile-layout">
        <form className="profile-form" onSubmit={handleSubmit}>
          {error && <div className="page-alert" role="alert">{error}</div>}
          {saved && <div className="profile-success" role="status"><Check size={16} /> Business profile saved.</div>}
          {loading ? <div className="dashboard-loading">Loading your saved profile…</div> : (
            <>
              <section className="profile-section">
                <div className="profile-section-title"><span>01</span><div><h2>Business details</h2><p>Basic information for your contractor profile.</p></div></div>
                <label className="profile-field">
                  <span>Business name <small>Optional</small></span>
                  <input maxLength={150} value={form.businessName} onChange={(event) => update('businessName', event.target.value)} placeholder="Registered or trading name" />
                </label>
                <fieldset className="profile-fieldset">
                  <legend>Business categories <small>Select all that apply</small></legend>
                  <div className="category-choice-grid">
                    {categories.map((category) => (
                      <label className={`category-choice ${form.categories.includes(category) ? 'category-choice-selected' : ''}`} key={category}>
                        <input type="checkbox" checked={form.categories.includes(category)} onChange={() => toggleCategory(category)} />
                        <span className="choice-check">{form.categories.includes(category) && <Check size={12} />}</span>
                        {category}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </section>

              <section className="profile-section">
                <div className="profile-section-title"><span>02</span><div><h2>Location & coverage</h2><p>Used as a district-level coverage proxy, not a travel distance.</p></div></div>
                <div className="profile-inline-fields">
                  <label className="profile-field">
                    <span>Home district</span>
                    <input maxLength={100} value={form.district} onChange={(event) => update('district', event.target.value)} placeholder="e.g. Patna" />
                  </label>
                  <label className="profile-field">
                    <span>State</span>
                    <input maxLength={100} value={form.state} onChange={(event) => update('state', event.target.value)} placeholder="e.g. Bihar" />
                  </label>
                </div>
                <label className="profile-field">
                  <span>Other service districts <small>Comma-separated</small></span>
                  <input maxLength={2000} value={form.coverageDistricts} onChange={(event) => update('coverageDistricts', event.target.value)} placeholder="Gaya, Nalanda, Muzaffarpur" />
                  <small className="field-help">Same district scores highest; declared service districts score well; other same-state districts receive a lower proxy score.</small>
                </label>
              </section>

              <section className="profile-section">
                <div className="profile-section-title"><span>03</span><div><h2>Commercial fit</h2><p>Set the estimated contract values your business typically pursues.</p></div></div>
                <div className="profile-inline-fields">
                  <label className="profile-field">
                    <span>Minimum tender value <small>INR · Optional</small></span>
                    <input type="number" min="0" step="1" value={form.minTenderValue} onChange={(event) => update('minTenderValue', event.target.value)} placeholder="0" />
                  </label>
                  <label className="profile-field">
                    <span>Maximum tender value <small>INR · Optional</small></span>
                    <input type="number" min="0" step="1" value={form.maxTenderValue} onChange={(event) => update('maxTenderValue', event.target.value)} placeholder="No maximum" />
                  </label>
                </div>
              </section>

              <section className="profile-section">
                <div className="profile-section-title"><span>04</span><div><h2>Eligibility & preparation</h2><p>Use exact phrases from your capabilities; these are not independently verified.</p></div></div>
                <label className="profile-field">
                  <span>Eligibility terms <small>One per line</small></span>
                  <textarea rows={4} maxLength={4000} value={form.eligibilityTerms} onChange={(event) => update('eligibilityTerms', event.target.value)} placeholder={'GST registration\nRegistered civil contractor\nMinimum 3 years of experience'} />
                  <small className="field-help">The score compares these self-declared phrases with listed tender criteria. Always review official eligibility rules yourself.</small>
                </label>
                <label className="profile-field preparation-field">
                  <span>Minimum preparation time</span>
                  <span className="days-input"><input type="number" min="0" max="180" value={form.minimumPreparationDays} onChange={(event) => update('minimumPreparationDays', event.target.value)} /><span>days</span></span>
                </label>
              </section>

              <div className="profile-form-footer">
                <p><ShieldCheck size={15} /> Your profile is used to calculate recommendations for your account.</p>
                <button className="button button-dark" type="submit" disabled={saving}>
                  <Save size={15} /> {saving ? 'Saving…' : 'Save business profile'}
                </button>
              </div>
            </>
          )}
        </form>

        <aside className="profile-info-column">
          <section className="profile-score-info">
            <p className="eyebrow">Recommendation model</p>
            <h2>Clear signals, visible weights.</h2>
            <p>Each tender score combines the available profile and tender details. Missing inputs are marked unavailable and the remaining weights are normalized.</p>
            <ul>
              <li><span>Category fit</span><strong>25%</strong></li>
              <li><span>District distance proxy</span><strong>20%</strong></li>
              <li><span>Budget fit</span><strong>20%</strong></li>
              <li><span>Eligibility phrase match</span><strong>20%</strong></li>
              <li><span>Deadline preparation fit</span><strong>15%</strong></li>
            </ul>
          </section>
          <div className="profile-integrity-note"><ShieldCheck size={17} /><p>Recommendation scores help prioritize review. They do not confirm eligibility, tender authenticity, or award likelihood.</p></div>
        </aside>
      </div>
    </main>
  )
}
