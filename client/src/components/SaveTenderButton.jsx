import { useState } from 'react'
import { Bookmark, Check, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'

export function SaveTenderButton({ tenderId, compact = false }) {
  const { user } = useAuth()
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  if (!user) {
    return <Link className={`save-tender-button ${compact ? 'save-tender-compact' : ''}`} to="/login">Sign in to save</Link>
  }
  if (user.role !== 'contractor') return null

  async function saveTender() {
    if (saving || saved) return
    setSaving(true)
    setError('')
    try {
      await api.post(`/contractor/saved-tenders/${tenderId}`)
      setSaved(true)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to save this tender.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="save-tender-action">
      <button
        className={`save-tender-button ${compact ? 'save-tender-compact' : ''} ${saved ? 'save-tender-done' : ''}`}
        type="button"
        onClick={saveTender}
        disabled={saving || saved}
        aria-label={saved ? 'Tender saved' : 'Save tender'}
      >
        {saving ? <LoaderCircle size={15} className="save-spinner" /> : saved ? <Check size={15} /> : <Bookmark size={15} />}
        {saved ? 'Saved' : 'Save tender'}
      </button>
      {error && <span className="save-tender-error" role="alert">{error}</span>}
    </div>
  )
}
