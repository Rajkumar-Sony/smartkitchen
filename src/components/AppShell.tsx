import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { Bell, BookOpen, ChartColumnIncreasing, ChefHat, LayoutDashboard, Menu, MonitorPlay, PanelLeftClose, Search, Settings, Store, Utensils, Users, WalletCards, X } from 'lucide-react'
import { OverviewSkeleton } from './Skeletons'
import { CustomSelect } from './CustomSelect'
import { buildNotifications } from '../lib/notifications'
import { tableNumber } from '../lib/utils'
import { isOpenOrderStatus } from '../lib/orders'
import { useRestaurant } from '../store/restaurant-store'
import type { ServicePeriod } from '../types'
import { useAuth } from '../auth/AuthProvider'

const links = [
  { label: 'Overview', to: '/', icon: LayoutDashboard },
  { label: 'Take an order', to: '/pos', icon: Utensils },
  { label: 'Live orders', to: '/orders', icon: Utensils },
  { label: 'Floor plan', to: '/floor', icon: Users },
  { label: 'Menu', to: '/menu', icon: BookOpen },
  { label: 'Insights', to: '/insights', icon: WalletCards },
]
const ops = [
  { label: 'Kitchen display', to: '/kitchen', icon: ChefHat },
  { label: 'Pickup display', to: '/pickup', icon: Store },
]
const periods: Array<{ id: ServicePeriod; label: string }> = [
  { id: 'lunch', label: 'Lunch service' },
  { id: 'dinner', label: 'Dinner service' },
  { id: 'late', label: 'Late night' },
]

export function AppShell({ children }: { children: ReactNode }) {
  const { session, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const { orders, requests, reservations, waitlist, readNotificationIds, menu, tables, servicePeriod, setServicePeriod, markNotificationRead, markAllNotificationsRead, refreshing } = useRestaurant()
  const openOrderCount = orders.filter((order) => isOpenOrderStatus(order.status)).length
  const [navOpen, setNavOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeResult, setActiveResult] = useState(0)
  const notes = useMemo(() => buildNotifications({ requests, orders, reservations, waitlist, readIds: readNotificationIds }), [requests, orders, reservations, waitlist, readNotificationIds])
  const unread = notes.filter((note) => !note.read).length
  const titles: Record<string, string> = { '/': 'Restaurant operations', '/orders': 'Live orders', '/pos': 'Point of sale', '/floor': 'Floor plan', '/menu': 'Menu management', '/insights': 'Insights', '/settings': 'Settings' }
  const title = titles[location.pathname] ?? 'Restaurant'
  const isManager = session?.role === 'owner' || session?.role === 'manager'
  const visibleLinks = links.filter((link) => {
    if (session?.role === 'kitchen') return false
    if (['/menu','/insights'].includes(link.to)) return isManager
    if (['/pos','/floor'].includes(link.to)) return isManager || session?.role === 'server'
    return true
  })
  const visibleOps = ops.filter((link) => link.to !== '/kitchen' || ['owner','manager','kitchen'].includes(session?.role || ''))
  const jumps = useMemo(() => {
    const pages = [
      ...visibleLinks.map((link) => ({ label: link.label, hint: 'Page', to: link.to })),
      ...visibleOps.map((link) => ({ label: link.label, hint: 'Page', to: link.to })),
      { label: 'Self-order kiosk', hint: 'Page', to: '/kiosk' },
      ...(isManager ? [{ label: 'Settings', hint: 'Page', to: '/settings' }] : []),
    ]
    const tableJumps = tables.map((table) => ({ label: `Table ${tableNumber(table.id)}`, hint: table.status, to: `/?table=${table.id}` }))
    const dishes = menu.map((item) => ({ label: item.name, hint: item.category, to: '/menu' }))
    const needle = query.trim().toLowerCase()
    return [...pages, ...tableJumps, ...dishes].filter((item) => !needle || `${item.label} ${item.hint}`.toLowerCase().includes(needle)).slice(0, 8)
  }, [query, tables, menu, visibleLinks, visibleOps])

  useEffect(() => { setNavOpen(false); setNotesOpen(false); setSearchOpen(false) }, [location.pathname, location.search])
  useEffect(() => { setActiveResult(0) }, [query, searchOpen])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
        setNotesOpen(false)
      }
      if (event.key === 'Escape') {
        setSearchOpen(false)
        setNotesOpen(false)
        setNavOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (location.pathname.startsWith('/guest') || location.pathname === '/kitchen' || location.pathname === '/pickup' || location.pathname === '/kiosk') return <>{children}</>

  const go = (to: string) => { setSearchOpen(false); setQuery(''); navigate(to) }

  return (
    <div className={`app-frame ${navOpen ? 'nav-open' : ''} ${collapsed ? 'is-collapsed' : ''}`}>
      {navOpen && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setNavOpen(false)} />}
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark"><Utensils size={17} strokeWidth={2.1} /></div>
          <div><div className="brand-name">smartkitchen</div><div className="brand-sub">Restaurant OS</div></div>
          <button className="sidebar-collapse" type="button" aria-pressed={collapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed((value) => !value)}><PanelLeftClose size={16} /></button>
        </div>
        <div className="venue-switch" aria-label="Current venue">
          <span className="venue-avatar">{session?.restaurant.name.slice(0, 1).toUpperCase() || 'S'}</span>
          <span className="venue-info"><strong>{session?.restaurant.name || 'Restaurant'}</strong><small>Private workspace</small></span>
        </div>
        <div className="nav-caption">Workspace</div>
        <nav className="nav-list">
          {visibleLinks.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={17} /><span>{label}</span>
              {to === '/orders' && openOrderCount > 0 && <span className="nav-badge tabular-nums">{openOrderCount}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="nav-caption nav-caption-gap">Operations</div>
        <nav className="nav-list">
          {visibleOps.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={17} /><span>{label}</span><span className="live-dot" /></NavLink>
          ))}
        </nav>
        <div className="nav-caption nav-caption-gap">Experience preview</div>
        <nav className="nav-list">
          <NavLink to="/kiosk" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><MonitorPlay size={17} /><span>Self-order kiosk</span></NavLink>
          <NavLink to="/guest/T08" className="nav-link"><Store size={17} /><span>Table QR menu</span></NavLink>
          <NavLink to="/pickup" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><ChefHat size={17} /><span>Pickup / expo</span></NavLink>
        </nav>
        <div className="sidebar-spacer" />
        {isManager && <div className="upgrade-card">
          <div className="upgrade-icon"><ChartColumnIncreasing size={16} /></div>
          <strong>Service insights</strong>
          <p>Review sales, order volume and guest feedback.</p>
          <button type="button" onClick={() => navigate('/insights')}>Open insights <span>↗</span></button>
        </div>}
        {isManager && <NavLink to="/settings" className={({ isActive }) => `nav-link settings-link ${isActive ? 'active' : ''}`}><Settings size={17} /><span>Settings</span></NavLink>}
        <button className="user-profile" type="button" onClick={() => { void signOut().then(() => navigate('/login')) }} aria-label="Sign out of smartkitchen">
          <span className="profile-avatar">{session?.user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'SK'}</span>
          <span className="profile-info"><strong>{session?.user.name || 'Team member'}</strong><small>{session?.role || 'Restaurant staff'} · Sign out</small></span>
        </button>
      </aside>
      <main className="main-shell">
        <header className="topbar">
          <button className="nav-toggle" type="button" aria-label="Open navigation" onClick={() => setNavOpen(true)}><Menu size={18} /></button>
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{title}</strong></div>
          <div className="topbar-actions">
            {isManager && <div className="service-menu">
              <CustomSelect
                className="service-menu-select"
                value={servicePeriod}
                onValueChange={(value) => setServicePeriod(value as ServicePeriod)}
                options={periods.map(({ id, label }) => ({ value: id, label }))}
                ariaLabel="Service period"
              />
            </div>}
            <span className="service-status"><span /> Service is live</span>
            <button className="icon-button search-trigger" type="button" aria-label="Search" onClick={() => { setSearchOpen(true); setNotesOpen(false) }}><Search size={17} /><kbd>⌘K</kbd></button>
            <div className="note-anchor">
              <button className="icon-button notification-button" type="button" aria-label={unread ? `${unread} unread notifications` : 'Notifications'} aria-expanded={notesOpen} onClick={() => { setNotesOpen((value) => !value); setSearchOpen(false) }}>
                <Bell size={17} />
                {unread > 0 && <i className="note-count">{unread}</i>}
              </button>
              {notesOpen && (
                <div className="chrome-pop note-pop">
                  <div className="note-pop-head"><strong>Notifications</strong><button type="button" onClick={markAllNotificationsRead}>Mark all read</button></div>
                  {notes.length === 0 && <p className="note-empty">Nothing needs you right now.</p>}
                  <ul>
                    {notes.map((note) => (
                      <li key={note.id}>
                        <button type="button" className={note.read ? 'read' : ''} onClick={() => { markNotificationRead(note.id); setNotesOpen(false); navigate(note.href) }}>
                          <strong>{note.title}</strong>
                          <span>{note.body}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </header>
        {(notesOpen || searchOpen) && <button className="chrome-scrim" aria-label="Close menu" onClick={() => { setNotesOpen(false); setSearchOpen(false) }} />}
        {searchOpen && (
          <div className="search-pop" role="dialog" aria-label="Search the workspace">
            <div className="search-pop-bar"><Search size={16} /><input autoFocus value={query} placeholder="Jump to a page, table, or dish" onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => {
              if (event.key === 'ArrowDown') { event.preventDefault(); setActiveResult((index) => Math.min(jumps.length - 1, index + 1)) }
              if (event.key === 'ArrowUp') { event.preventDefault(); setActiveResult((index) => Math.max(0, index - 1)) }
              if (event.key === 'Enter' && jumps[activeResult]) go(jumps[activeResult].to)
            }} /><button type="button" aria-label="Close search" onClick={() => setSearchOpen(false)}><X size={15} /></button></div>
            <ul>
              {jumps.map((item, index) => (
                <li key={`${item.to}-${item.label}`}>
                  <button type="button" className={index === activeResult ? 'selected' : ''} onMouseEnter={() => setActiveResult(index)} onClick={() => go(item.to)}>
                    <strong>{item.label}</strong><span>{item.hint}</span>
                  </button>
                </li>
              ))}
              {jumps.length === 0 && <li className="note-empty">No matches.</li>}
            </ul>
          </div>
        )}
        {refreshing ? <OverviewSkeleton /> : children}
        <footer className="app-footer"><span>© 2024 Morrow House</span><span>Restaurant OS <i /> <span className="footer-live">All systems operational</span></span></footer>
      </main>
    </div>
  )
}
