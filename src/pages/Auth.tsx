import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { ArrowRight, Check, Eye, EyeOff, Utensils } from 'lucide-react'
import { toast } from 'sonner'
import { demoCredentials } from '../../shared/demo-credentials'
import { useAuth } from '../auth/AuthProvider'

function AuthFrame({ children, mode }: { children: ReactNode; mode: 'login' | 'signup' }) {
  return <main className="auth-page" data-mode={mode}>
    <section className="auth-photo-panel" aria-label="SmartKitchen restaurant operations">
      <img src="/images/smartkitchen-auth.jpg" alt="A warm neighborhood restaurant dining room" />
      <div className="auth-photo-shade" />
      <Link to="/login" className="auth-brand"><span><Utensils size={17} /></span><strong>smartkitchen</strong></Link>
      <div className="auth-photo-copy"><p>THE CALM IN THE SERVICE</p><h1>A better service<br />starts with a clearer view.</h1><span>Bring your floor, kitchen and team into one thoughtful workspace.</span></div>
      <div className="auth-photo-foot"><span>Restaurant operations, in rhythm.</span><span>01 / 04</span></div>
    </section>
    <section className="auth-form-panel"><div className="auth-mobile-brand"><span><Utensils size={16} /></span><strong>smartkitchen</strong></div><div className="auth-form-wrap">{children}</div><footer>© 2026 smartkitchen <span>•</span> Built for the people who make service feel easy.</footer></section>
  </main>
}

export function LoginPage() {
  const { signIn, session } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const from = (location.state as { from?: string } | null)?.from || '/'
  const inviteToken = new URLSearchParams(location.search).get('invite') || (typeof window !== 'undefined' ? sessionStorage.getItem('smartkitchen-staff-invite') || undefined : undefined)
  if (session) return <Navigate to={from} replace />
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setBusy(true)
    try { await signIn(email, password, inviteToken); if (inviteToken) sessionStorage.removeItem('smartkitchen-staff-invite'); navigate(from, { replace: true }) } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to sign in.') } finally { setBusy(false) }
  }
  const useDemo = async (demoEmail: string, demoPassword: string, role: string) => {
    setError(''); setBusy(true)
    try { await signIn(demoEmail, demoPassword); navigate(role === 'Kitchen' ? '/kitchen' : '/', { replace: true }) } catch (failure) { setError(failure instanceof Error ? failure.message : 'Demo sign-in is unavailable right now.') } finally { setBusy(false) }
  }
  return <AuthFrame mode="login"><div className="auth-eyebrow">WELCOME BACK</div><h2>Good to have you here.</h2><p className="auth-intro">Sign in to pick up where your team left off.</p>
    <form className="auth-form" onSubmit={submit}>
      <label>Email address<input autoComplete="email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@restaurant.com" /></label>
      <label>Password<div className="auth-password"><input autoComplete="current-password" type={showPassword ? 'text' : 'password'} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}<ArrowRight size={17} /></button>
    </form>
    <div className="auth-switch">New to smartkitchen? <Link to="/signup">Create an account</Link></div>
    <div className="demo-box"><div className="demo-box-head"><span className="demo-status"><i /> PUBLIC INTERACTIVE DEMO</span><span>Resets daily at 02:00 UTC</span></div><h3>Explore the workspace</h3><p>Demo accounts are isolated from every restaurant workspace.</p>
      <div className="demo-account-list">{demoCredentials.map((credential) => <div className="demo-account" key={credential.email}><div><strong>{credential.role}</strong><small>{credential.email}</small></div><button type="button" disabled={busy} onClick={() => void useDemo(credential.email, credential.password, credential.role)}>Open <ArrowRight size={13} /></button></div>)}</div>
      <div className="demo-password"><span>Password</span><code>{demoCredentials[0].password}</code><button type="button" onClick={() => { navigator.clipboard?.writeText(demoCredentials[0].password); toast.success('Demo password copied') }}>Copy</button></div>
    </div>
  </AuthFrame>
}

export function SignupPage() {
  const { signUp, session } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState('')
  const [restaurantName, setRestaurantName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const inviteToken = new URLSearchParams(location.search).get('invite') || undefined
  if (session) return <Navigate to="/" replace />
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setSuccess(''); setBusy(true)
    try { const result = await signUp({ displayName, ...(inviteToken ? {} : { restaurantName }), email, password, ...(inviteToken ? { inviteToken } : {}) }); if (inviteToken) sessionStorage.setItem('smartkitchen-staff-invite', inviteToken); if (result.confirmationRequired) setSuccess(result.message || 'Check your email to confirm your account.'); else navigate('/', { replace: true }) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to create your account.') }
    finally { setBusy(false) }
  }
  return <AuthFrame mode="signup"><div className="auth-eyebrow">{inviteToken ? 'JOIN YOUR RESTAURANT TEAM' : 'YOUR NEXT SERVICE, IN SYNC'}</div><h2>{inviteToken ? 'Your team is expecting you.' : 'Make room for a smoother shift.'}</h2><p className="auth-intro">{inviteToken ? 'Create your account to accept this single-use team invitation.' : 'Create your restaurant workspace. Your data stays private to your team.'}</p>
    <form className="auth-form" onSubmit={submit}>
      <label>Your name<input autoComplete="name" required minLength={2} maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Aditya Rao" /></label>
      {!inviteToken && <label>Restaurant name<input autoComplete="organization" required minLength={2} maxLength={100} value={restaurantName} onChange={(event) => setRestaurantName(event.target.value)} placeholder="Morrow House" /></label>}
      <label>Work email<input autoComplete="email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@restaurant.com" /></label>
      <label>Password <span className="auth-field-hint">12 characters minimum</span><input autoComplete="new-password" type="password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Create a secure password" /></label>
      {error && <div className="auth-error" role="alert">{error}</div>}{success && <div className="auth-success" role="status"><Check size={16} />{success}</div>}
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Creating workspace…' : 'Create workspace'}<ArrowRight size={17} /></button>
    </form>
    <div className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></div>
  </AuthFrame>
}
