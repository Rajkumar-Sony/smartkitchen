import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Outlet, Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { AppShell } from './components/AppShell'
import { RouteSkeleton } from './components/Skeletons'
import { AuthProvider, RequireAuth } from './auth/AuthProvider'

const Overview = lazy(() => import('./pages/Overview').then((module) => ({ default: module.Overview })))
const Pos = lazy(() => import('./pages/Pos').then((module) => ({ default: module.Pos })))
const Orders = lazy(() => import('./pages/Orders').then((module) => ({ default: module.Orders })))
const Floor = lazy(() => import('./pages/Floor').then((module) => ({ default: module.Floor })))
const Kitchen = lazy(() => import('./pages/Kitchen').then((module) => ({ default: module.Kitchen })))
const Guest = lazy(() => import('./pages/Guest').then((module) => ({ default: module.Guest })))
const Kiosk = lazy(() => import('./pages/Kiosk').then((module) => ({ default: module.Kiosk })))
const Pickup = lazy(() => import('./pages/Pickup').then((module) => ({ default: module.Pickup })))
const Menu = lazy(() => import('./pages/Management').then((module) => ({ default: module.Menu })))
const Insights = lazy(() => import('./pages/Management').then((module) => ({ default: module.Insights })))
const Settings = lazy(() => import('./pages/Management').then((module) => ({ default: module.Settings })))
const LoginPage = lazy(() => import('./pages/Auth').then((module) => ({ default: module.LoginPage })))
const SignupPage = lazy(() => import('./pages/Auth').then((module) => ({ default: module.SignupPage })))

function Page({ name, children }: { name: string; children: ReactNode }) {
  return <Suspense fallback={<RouteSkeleton name={name} />}>{children}</Suspense>
}

function AuthenticatedShell() {
  return <RequireAuth><AppShell><Outlet /></AppShell></RequireAuth>
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Page name="sign in"><LoginPage /></Page>} />
          <Route path="/signup" element={<Page name="create account"><SignupPage /></Page>} />
          <Route path="/kiosk" element={<Page name="kiosk"><Kiosk /></Page>} />
          <Route path="/guest/:tableId" element={<Page name="guest"><Guest /></Page>} />
          <Route element={<AuthenticatedShell />}>
            <Route index element={<RequireAuth roles={['owner','manager','server']}><Page name="overview"><Overview /></Page></RequireAuth>} />
            <Route path="pos" element={<RequireAuth roles={['owner','manager','server']}><Page name="pos"><Pos /></Page></RequireAuth>} />
            <Route path="orders" element={<RequireAuth roles={['owner','manager','server']}><Page name="orders"><Orders /></Page></RequireAuth>} />
            <Route path="floor" element={<RequireAuth roles={['owner','manager','server']}><Page name="floor"><Floor /></Page></RequireAuth>} />
            <Route path="menu" element={<RequireAuth roles={['owner','manager']}><Page name="menu"><Menu /></Page></RequireAuth>} />
            <Route path="insights" element={<RequireAuth roles={['owner','manager']}><Page name="insights"><Insights /></Page></RequireAuth>} />
            <Route path="settings" element={<RequireAuth roles={['owner','manager']}><Page name="settings"><Settings /></Page></RequireAuth>} />
            <Route path="kitchen" element={<RequireAuth roles={['owner','manager','kitchen']}><Page name="kitchen"><Kitchen /></Page></RequireAuth>} />
            <Route path="pickup" element={<RequireAuth roles={['owner','manager','server','kitchen']}><Page name="pickup"><Pickup /></Page></RequireAuth>} />
            <Route path="*" element={<Page name="overview"><Overview /></Page>} />
          </Route>
        </Routes>
        <Toaster position="bottom-right" richColors />
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
