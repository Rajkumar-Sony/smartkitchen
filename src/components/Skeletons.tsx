import { useState } from 'react'

export function Skeleton({ className = '' }: { className?: string }) {
  return <span className={`skeleton ${className}`} />
}

export function MenuPhoto({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <span className={`menu-photo ${loaded ? 'is-loaded' : ''}`}>
      {!loaded && <Skeleton className="menu-photo-bone" />}
      <img src={src} alt={alt} onLoad={() => setLoaded(true)} />
    </span>
  )
}

function BoneRow() {
  return (
    <div className="skeleton-row">
      <Skeleton className="bone-icon" />
      <div><Skeleton className="bone-line" /><Skeleton className="bone-line short" /></div>
    </div>
  )
}

export function RouteSkeleton({ name }: { name: string }) {
  if (name === 'overview' || name === 'floor') {
    return (
      <div className="page-content skeleton-page" aria-busy="true" aria-live="polite">
        <Skeleton className="bone-title" />
        <div className="skeleton-kpis">{[0, 1, 2].map((item) => <Skeleton key={item} className="bone-card" />)}</div>
        <div className="skeleton-split"><Skeleton className="bone-floor" /><Skeleton className="bone-rail" /></div>
      </div>
    )
  }
  if (name === 'orders') {
    return (
      <div className="page-content skeleton-page" aria-busy="true" aria-live="polite">
        <Skeleton className="bone-title" />
        {[0, 1, 2, 3].map((item) => <BoneRow key={item} />)}
      </div>
    )
  }
  if (name === 'pos' || name === 'kiosk') {
    return (
      <div className={`${name === 'kiosk' ? 'kiosk-page' : 'page-content'} skeleton-page`} aria-busy="true" aria-live="polite">
        <div className="skeleton-split">
          <div className="skeleton-grid">{[0, 1, 2, 3, 4, 5].map((item) => <Skeleton key={item} className="bone-product" />)}</div>
          <Skeleton className="bone-rail" />
        </div>
      </div>
    )
  }
  if (name === 'kitchen') {
    return (
      <div className="kitchen-page skeleton-page" aria-busy="true" aria-live="polite">
        <div className="skeleton-lanes">{[0, 1, 2].map((item) => <Skeleton key={item} className="bone-lane" />)}</div>
      </div>
    )
  }
  if (name === 'guest') {
    return (
      <div className="guest-page skeleton-page" aria-busy="true" aria-live="polite">
        <Skeleton className="bone-hero" />
        {[0, 1, 2, 3].map((item) => <BoneRow key={item} />)}
      </div>
    )
  }
  return (
    <div className="page-content skeleton-page" aria-busy="true" aria-live="polite">
      <Skeleton className="bone-title" />
      <div className="skeleton-kpis">{[0, 1, 2].map((item) => <Skeleton key={item} className="bone-card" />)}</div>
    </div>
  )
}

export function OverviewSkeleton() {
  return <RouteSkeleton name="overview" />
}
