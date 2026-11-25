import { useState } from 'react'
import { Check, Clock3, CookingPot, Ellipsis, PackageCheck, RotateCcw } from 'lucide-react'
import { Link } from 'react-router'
import { DropdownMenu } from 'radix-ui'
import { Button } from '../components/ui/button'
import { elapsed, money } from '../lib/utils'
import { useRestaurant } from '../store/restaurant-store'

export function Pickup() {
  const { orders, markPickedUp, reset } = useRestaurant()
  const [completed, setCompleted] = useState(false)
  const ready = orders.filter((order) => order.fulfillment === 'takeaway' && order.status === 'ready').sort((a, b) => a.createdAt - b.createdAt)
  const preparing = orders.filter((order) => order.fulfillment === 'takeaway' && (order.status === 'new' || order.status === 'preparing')).sort((a, b) => a.createdAt - b.createdAt)
  const pickupOrder = (id: string) => { markPickedUp(id); setCompleted(true); window.setTimeout(() => setCompleted(false), 2400) }
  const resetDemo = () => {
    if (window.confirm('Reset the restaurant demo to its starting state?')) reset()
  }
  return <main className="pickup-page">
    <header className="pickup-header"><div className="pickup-brand"><span><PackageCheck size={21}/></span><div><strong>Morrow House <i>·</i> Pickup</strong><small>Pickup display <b/> Live</small></div></div><div className="pickup-header-meta"><span className="pickup-ready-total"><b>{ready.length}</b> ready to collect</span><Link className="pickup-manager-link" to="/">Back to manager</Link><DropdownMenu.Root><DropdownMenu.Trigger asChild><button className="pickup-more-trigger" type="button" aria-label="More actions"><Ellipsis size={18} aria-hidden="true"/><span aria-hidden="true">More actions</span></button></DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content className="custom-menu-content" align="end" sideOffset={8} collisionPadding={12}><DropdownMenu.Item className="custom-menu-item" onSelect={resetDemo}><RotateCcw size={18}/><span>Reset demo</span></DropdownMenu.Item></DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root></div></header>
    {completed && <div className="pickup-toast" role="status"><Check size={17}/> Order marked as picked up</div>}
    <div className="pickup-main"><div className="pickup-page-title"><div><span className="kiosk-eyebrow">Order handoff</span><h1>Ready when they are.</h1><p>Call the number, hand it over, then mark it picked up.</p></div><div className="pickup-live-count"><span/> {ready.length} waiting</div></div>
      <section className="pickup-ready-section"><div className="pickup-section-heading"><div className="pickup-section-icon ready"><Check size={18}/></div><div><h2>Ready for pickup <span>{ready.length}</span></h2><p>At the pass · sorted by oldest first</p></div></div>
        {ready.length ? <div className="pickup-ready-grid">{ready.map((order) => <article className="pickup-ticket ready-ticket" key={order.id}><div className="pickup-ticket-top"><div><span>Order number</span><strong>{order.id.replace('ORD-', '#')}</strong></div><span className="pickup-ready-badge"><i/> Ready</span></div><div className="pickup-ticket-divider"/><div className="pickup-ticket-items">{order.items.map((item, index) => <div key={index}><span><b>{item.qty}×</b> {item.name}</span><strong>{money(item.qty * item.price)}</strong>{item.modifiers?.length ? <small>{item.modifiers.join(' · ')}</small> : null}</div>)}</div><div className="pickup-ticket-meta"><span><Clock3 size={14}/> {elapsed(order.createdAt)}</span><span>{order.source === 'kiosk' ? 'Self-order kiosk' : order.source === 'qr' ? 'Table QR' : 'Counter order'}</span></div><Button className="pickup-complete-button" onClick={() => pickupOrder(order.id)}><PackageCheck size={17}/> Mark picked up</Button></article>)}</div> : <div className="pickup-empty"><span><PackageCheck size={22}/></span><strong>Nothing waiting just yet</strong><small>Ready takeaway orders will appear here.</small></div>}
      </section>
      <section className="pickup-preparing-section"><div className="pickup-section-heading"><div className="pickup-section-icon cooking"><CookingPot size={18}/></div><div><h2>In the kitchen <span>{preparing.length}</span></h2><p>On the way to the pickup counter</p></div></div><div className="pickup-preparing-list">{preparing.map((order) => <article key={order.id}><span className="pickup-preparing-number">{order.id.replace('ORD-', '#')}</span><span className="pickup-preparing-items">{order.items.reduce((count, item) => count + item.qty, 0)} items · {order.items.map((item) => item.name).join(', ')}</span><span className={`pickup-preparing-status ${order.status}`}><i/>{order.status === 'new' ? 'New' : 'Preparing'}</span><span className="pickup-preparing-time"><Clock3 size={13}/>{elapsed(order.createdAt)}</span></article>)}{!preparing.length && <div className="pickup-preparing-empty">No takeaway orders in preparation.</div>}</div></section>
    </div><footer className="pickup-footer"><span><i/> Syncing with kitchen display</span><strong>Morrow House <b>·</b> Pickup</strong></footer>
  </main>
}
