import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { AppShell } from './components/AppShell'
import { RouteSkeleton } from './components/Skeletons'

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

function Page({ name, children }: { name: string; children: ReactNode }) {
  return <Suspense fallback={<RouteSkeleton name={name} />}>{children}</Suspense>
}

function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<Page name="overview"><Overview /></Page>} />
          <Route path="/pos" element={<Page name="pos"><Pos /></Page>} />
          <Route path="/orders" element={<Page name="orders"><Orders /></Page>} />
          <Route path="/floor" element={<Page name="floor"><Floor /></Page>} />
          <Route path="/menu" element={<Page name="menu"><Menu /></Page>} />
          <Route path="/insights" element={<Page name="insights"><Insights /></Page>} />
          <Route path="/settings" element={<Page name="settings"><Settings /></Page>} />
          <Route path="/kitchen" element={<Page name="kitchen"><Kitchen /></Page>} />
          <Route path="/pickup" element={<Page name="pickup"><Pickup /></Page>} />
          <Route path="/kiosk" element={<Page name="kiosk"><Kiosk /></Page>} />
          <Route path="/guest/:tableId" element={<Page name="guest"><Guest /></Page>} />
          <Route path="*" element={<Page name="overview"><Overview /></Page>} />
        </Routes>
        <Toaster position="bottom-right" richColors />
      </AppShell>
    </BrowserRouter>
  )
}

export default App
