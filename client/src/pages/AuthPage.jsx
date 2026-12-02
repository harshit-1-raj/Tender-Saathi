import { useState } from 'react'
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

export function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const { login, register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      if (isRegister) await register(form)
      else await login({ email: form.email, password: form.password })
      navigate('/dashboard')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to authenticate. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-visual">
        <Link className="brand-lockup" to="/">
          <span className="brand-mark"><ShieldCheck size={21} /></span>
          <span className="brand-name">Tender<span>Saathi</span></span>
        </Link>
        <div className="auth-visual-copy">
          <p className="eyebrow">TenderSaathi workspace</p>
          <h1>Better opportunities start with a clearer view.</h1>
          <p>Sign in to your account to access your tender workspace.</p>
        </div>
        <div className="auth-visual-footer"><ShieldCheck size={16} /> Listings display their source and verification status.</div>
      </section>
      <section className="auth-form-side">
        <Link className="back-link auth-back-link" to="/"><ArrowLeft size={15} /> Back to TenderSaathi</Link>
        <form className="auth-card" onSubmit={handleSubmit}>
          <span className="auth-card-icon"><ShieldCheck size={20} /></span>
          <p className="eyebrow">{isRegister ? 'Get started' : 'Welcome back'}</p>
          <h2>{isRegister ? 'Create your account' : 'Sign in to your account'}</h2>
          <p className="auth-intro">{isRegister ? 'Create an account to open your TenderSaathi workspace.' : 'Enter your credentials to continue to your workspace.'}</p>
          {isRegister && (
            <label>
              Full name
              <input autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
            </label>
          )}
          <label>
            Email address
            <input type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
          </label>
          <label>
            Password
            <input type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} minLength={8} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="button button-dark auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
            {!submitting && <ArrowRight size={16} />}
          </button>
          <p className="auth-link">
            {isRegister ? 'Already have an account?' : 'New to TenderSaathi?'}{' '}
            <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create account'}</Link>
          </p>
        </form>
        <p className="auth-legal">By continuing, you agree to use listing information responsibly and verify requirements with the original source.</p>
      </section>
    </main>
  )
}
