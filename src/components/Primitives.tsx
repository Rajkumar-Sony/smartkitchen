import type { ReactNode } from 'react'
import { ArrowUpRight, Clock3 } from 'lucide-react'
export function PageTitle({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) { return <div className="page-title-row"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action && <div className="page-action">{action}</div>}</div> }
export function MetricCard({ label, value, change, changeLabel, icon, tone = 'sage', trend = true }: { label: string; value: string; change?: string; changeLabel?: string; icon: ReactNode; tone?: string; trend?: boolean }) {
  void tone
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{label}</span>
        <span className="metric-icon">{icon}</span>
      </div>
      <div className="metric-value tabular-nums">{value}</div>
      <div className="metric-foot">
        {trend ? (
          <>
            <span className="trend-up tabular-nums">
              <ArrowUpRight size={14} />
              {change}
            </span>
            <span>{changeLabel}</span>
          </>
        ) : (
          <span className="metric-neutral">{changeLabel}</span>
        )}
      </div>
    </div>
  )
}
export function StatusPill({ status }: { status: string }) { const label: Record<string, string> = { new: 'New', preparing: 'Preparing', ready: 'Ready', served: 'Served', occupied: 'Occupied', available: 'Open', reserved: 'Reserved', open: 'Needs help', done: 'Resolved', awaitingPayment: 'Awaiting payment', pickedUp: 'Picked up', cancelled: 'Cancelled' }; return <span className={`status-pill status-${status.replace(' ', '-')}`}><i />{label[status] ?? status}</span> }
export function SectionHeading({ title, meta, action }: { title: string; meta?: string; action?: ReactNode }) { return <div className="section-heading"><div><h2>{title}</h2>{meta && <span>{meta}</span>}</div>{action}</div> }
export function EmptyState({ title, detail }: { title: string; detail: string }) { return <div className="empty-state"><span className="empty-icon"><Clock3 size={20} /></span><strong>{title}</strong><p>{detail}</p></div> }
