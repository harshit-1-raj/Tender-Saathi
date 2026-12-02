import { useState } from 'react'
import {
  ArrowUpRight,
  ChevronRight,
  Compass,
  LayoutDashboard,
  Bookmark,
  Calculator,
  Map,
  Menu,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

function GlobalTenderSearch() {
  const location = useLocation()
  const navigate = useNavigate()
  const [search, setSearch] = useState(() => new URLSearchParams(location.search).get('search') || '')

  function handleSearch(event) {
    event.preventDefault()
    const query = search.trim()
    navigate(query ? `/tenders?search=${encodeURIComponent(query)}` : '/tenders')
  }

  return (
    <form className="topbar-search" onSubmit={handleSearch} role="search">
      <Search size={16} />
      <input
        aria-label="Search tenders"
        placeholder="Search tenders..."
        maxLength={100}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <kbd>↵</kbd>
    </form>
  )
}

const navigation = [
  { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, authenticated: true },
  { label: 'Tender explorer', to: '/tenders', icon: Compass },
  { label: 'Tender map', to: '/map', icon: Map },
  { label: 'Business profile', to: '/profile', icon: SlidersHorizontal, contractor: true },
  { label: 'Recommendations', to: '/recommendations', icon: Sparkles, contractor: true },
  { label: 'Saved tenders', to: '/saved-tenders', icon: Bookmark, contractor: true },
  { label: 'Profitability calculator', to: '/calculator', icon: Calculator, contractor: true },
]

function pageTitle(pathname) {
  if (pathname.startsWith('/tenders/')) return 'Tender details'
  if (pathname.startsWith('/tenders')) return 'Tender explorer'
  if (pathname.startsWith('/map')) return 'Tender map'
  if (pathname.startsWith('/profile')) return 'Business profile'
  if (pathname.startsWith('/recommendations')) return 'Recommendations'
  if (pathname.startsWith('/saved-tenders')) return 'Saved tenders'
  if (pathname.startsWith('/calculator')) return 'Profitability calculator'
  if (pathname.startsWith('/admin')) return 'Admin overview'
  return 'Overview'
}

export function AppShell() {
  const { user, logout, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  async function handleLogout() {
    setLogoutError('')
    try {
      await logout()
      navigate('/')
    } catch (error) {
      setLogoutError(error.response?.data?.message || 'Unable to sign out. Please try again.')
    }
  }

  return (
    <div className="workspace min-h-screen">
      {menuOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <Link className="brand-lockup" to="/" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark"><ShieldCheck size={21} strokeWidth={2.2} /></span>
          <span className="brand-name">Tender<span>Saathi</span></span>
          <button className="sidebar-close" aria-label="Close navigation" onClick={(event) => {
            event.preventDefault()
            setMenuOpen(false)
          }}><X size={19} /></button>
        </Link>

        <div className="sidebar-label">Workspace</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.filter((item) => (!item.authenticated || user) && (!item.contractor || user?.role === 'contractor')).map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => `side-link ${isActive ? 'side-link-active' : ''}`}
            >
              <Icon size={18} strokeWidth={1.9} />
              <span>{label}</span>
              {label === 'Tender explorer' && <ArrowUpRight className="side-link-trailing" size={15} />}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-note">
          <span className="sidebar-note-icon"><ShieldCheck size={17} /></span>
          <p>Source-aware tender discovery</p>
          <span>Records are labeled by their data provenance.</span>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-portal"><ShieldCheck size={14} /> Source-aware listings</div>
          <div className="sidebar-version">TenderSaathi · Public procurement</div>
        </div>
      </aside>

      <div className="workspace-main">
        <header className="topbar">
          <div className="topbar-leading">
            <button className="icon-button mobile-menu-button" aria-label="Open navigation" onClick={() => setMenuOpen(true)}>
              <Menu size={20} />
            </button>
            <div className="breadcrumbs">
              <span>Workspace</span>
              <ChevronRight size={14} />
              <strong>{pageTitle(location.pathname)}</strong>
            </div>
          </div>
          <GlobalTenderSearch key={location.search} />
          <div className="topbar-actions">
            <span className="topbar-divider" />
            {!loading && user ? (
              <>
                <div className="user-identity">
                  <span className="user-avatar">{user.name?.slice(0, 1).toUpperCase() || 'U'}</span>
                  <span className="user-name">{user.name}</span>
                </div>
                <button className="topbar-signout" onClick={handleLogout}>Sign out</button>
              </>
            ) : !loading && (
              <Link className="topbar-login" to="/login">Sign in</Link>
            )}
          </div>
        </header>
        {logoutError && <p className="shell-error" role="alert">{logoutError}</p>}
        <div className="workspace-content">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
