import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useRestaurant } from '../store/restaurant-store'

export type StaffRole = 'owner' | 'manager' | 'server' | 'kitchen'
export type AuthUser = { id: string; email: string; name: string }
export type RestaurantIdentity = { id: string; name: string; address: string; city: string; is_demo: boolean }
export type AuthSession = { user: AuthUser; role: StaffRole; restaurant: RestaurantIdentity }
type AuthContextValue = { session: AuthSession | null; loading: boolean; workspaceLoading: boolean; workspaceReady: boolean; workspaceError: string | null; refreshWorkspace: () => Promise<void>; refresh: () => Promise<void>; signIn: (email: string, password: string, inviteToken?: string) => Promise<void>; signUp: (data: { email: string; password: string; displayName: string; restaurantName?: string; inviteToken?: string }) => Promise<{ confirmationRequired: boolean; message?: string }>; signOut: () => Promise<void> }
const AuthContext = createContext<AuthContextValue | null>(null)

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  const result = await response.json().catch(() => ({})) as T & { message?: string }
  if (!response.ok) throw new Error(result.message || 'The request could not be completed.')
  return result
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [workspaceLoading, setWorkspaceLoading] = useState(false)
  const [workspaceReady, setWorkspaceReady] = useState(false)
  const [workspaceError, setWorkspaceError] = useState<string | null>(null)
  const workspaceRequest = useRef(0)
  const location = useLocation()
  const previousPath = useRef(location.pathname)
  const refresh = useCallback(async () => {
    setLoading(true)
    setWorkspaceReady(false)
    setWorkspaceError(null)
    try {
      const result = await api<{ user: AuthSession['user'] | null; role?: StaffRole; restaurant?: RestaurantIdentity }>('/auth/session')
      setSession(result.user && result.role && result.restaurant ? { user: result.user, role: result.role, restaurant: result.restaurant } : null)
    } catch {
      setSession(null)
      useRestaurant.getState().reset()
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  const refreshWorkspace = useCallback(async () => {
    const request = ++workspaceRequest.current
    setWorkspaceLoading(true)
    setWorkspaceReady(false)
    setWorkspaceError(null)
    try {
      const response = await fetch('/api/workspace', { credentials: 'same-origin' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || 'Workspace data could not be loaded.')
      if (request !== workspaceRequest.current) return
      useRestaurant.setState({ tables: result.tables, orders: result.orders, requests: result.requests, menu: result.menu, reservations: result.reservations, waitlist: result.waitlist, readNotificationIds: result.readNotificationIds, servicePeriod: result.servicePeriod })
      setWorkspaceReady(true)
    } catch (error) {
      if (request !== workspaceRequest.current) return
      const message = error instanceof Error ? error.message : 'Workspace data could not be loaded.'
      setWorkspaceError(message)
      console.error('[workspace]', error)
    } finally {
      if (request === workspaceRequest.current) setWorkspaceLoading(false)
    }
  }, [])
  useEffect(() => {
    if (loading) return
    if (!session) {
      workspaceRequest.current += 1
      setWorkspaceLoading(false)
      setWorkspaceReady(false)
      setWorkspaceError(null)
      useRestaurant.getState().reset()
      return
    }
    void refreshWorkspace()
    const reload = () => void refreshWorkspace()
    window.addEventListener('smartkitchen:workspace-refresh', reload)
    return () => { window.removeEventListener('smartkitchen:workspace-refresh', reload) }
  }, [loading, session, refreshWorkspace])
  useEffect(() => {
    const wasPublicExperience = previousPath.current === '/kiosk' || previousPath.current.startsWith('/guest/')
    const isPublicExperience = location.pathname === '/kiosk' || location.pathname.startsWith('/guest/')
    if (wasPublicExperience && !isPublicExperience && session) void refreshWorkspace()
    previousPath.current = location.pathname
  }, [location.pathname, session, refreshWorkspace])
  const signIn = useCallback(async (email: string, password: string, inviteToken?: string) => { await api('/auth/signin', { email, password, inviteToken }); await refresh() }, [refresh])
  const signUp = useCallback(async (data: { email: string; password: string; displayName: string; restaurantName?: string; inviteToken?: string }) => {
    const result = await api<{ confirmationRequired: boolean; message?: string }>('/auth/signup', data)
    if (!result.confirmationRequired) await refresh()
    return result
  }, [refresh])
  const signOut = useCallback(async () => { try { await api('/auth/signout', {}) } finally { setSession(null) } }, [])
  const value = useMemo(() => ({ session, loading, workspaceLoading, workspaceReady, workspaceError, refreshWorkspace, refresh, signIn, signUp, signOut }), [session, loading, workspaceLoading, workspaceReady, workspaceError, refreshWorkspace, refresh, signIn, signUp, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}

export function RequireAuth({ children, roles }: { children: ReactNode; roles?: StaffRole[] }) {
  const { session, loading, workspaceLoading, workspaceReady, workspaceError, refreshWorkspace } = useAuth()
  const location = useLocation()
  if (loading) return <div className="auth-loading" role="status">Opening your restaurant workspace…</div>
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (workspaceError) return <div className="auth-loading" role="alert"><p>{workspaceError}</p><button type="button" onClick={() => void refreshWorkspace()}>Retry workspace loading</button></div>
  if (workspaceLoading || !workspaceReady) return <div className="auth-loading" role="status">Loading restaurant data…</div>
  if (roles && !roles.includes(session.role)) return <Navigate to={session.role === 'kitchen' ? '/kitchen' : '/'} replace />
  return <>{children}</>
}
