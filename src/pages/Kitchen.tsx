import { useState } from 'react'
import { ArrowLeft, Check, ChefHat, Clock3, Flame, Maximize2, Pause, Play, RotateCcw } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Link } from 'react-router'
import { elapsed } from '../lib/utils'
import { useRestaurant } from '../store/restaurant-store'

const periodLabel = { lunch: 'Lunch service', dinner: 'Dinner service', late: 'Late service' }

export function Kitchen() {
  const { orders, advanceOrder, reset, servicePeriod } = useRestaurant()
  const [full, setFull] = useState(Boolean(document.fullscreenElement))
  const lanes = [
    { status: 'awaitingPayment', title: 'Held for payment', hint: 'Kiosk tickets waiting on a demo payment', icon: <Pause size={17} /> },
    { status: 'new', title: 'New orders', hint: 'Start cooking', icon: <Flame size={17} /> },
    { status: 'preparing', title: 'In preparation', hint: 'Currently cooking', icon: <ChefHat size={17} /> },
    { status: 'ready', title: 'Ready to serve', hint: 'At the pass', icon: <Check size={17} /> },
  ]
  const visible = orders.filter((order) => ['new', 'preparing', 'ready'].includes(order.status))
  const avg = Math.round(visible.reduce((sum, order) => sum + (Date.now() - order.createdAt) / 60000, 0) / (visible.length || 1))
  const resetDemo = () => {
    if (window.confirm('Reset the restaurant demo to its starting state?')) reset()
  }
  const toggleFullscreen = () => {
    const next = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    Promise.resolve(next).then(() => setFull(Boolean(document.fullscreenElement))).catch(() => undefined)
  }

  return (
    <main className="kitchen-page">
      <header className="kitchen-header">
        <div className="kitchen-brand"><div className="kitchen-mark"><ChefHat size={19} /></div><div><strong>Kitchen</strong><small>Morrow House · {periodLabel[servicePeriod].replace(' service', '')} · Live</small></div></div>
        <div className="kitchen-stats"><span><b>{visible.length}</b> open</span><i /><span><b>{avg}m</b> average</span><i /><span className="kitchen-status"><i /> Stations online</span></div>
        <div className="kitchen-header-right">
          <span className="kitchen-clock">{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
          <Button variant="outline" onClick={resetDemo}><RotateCcw size={14} /> Reset demo</Button>
          <Button asChild variant="outline" className="kitchen-back"><Link to="/" aria-label="Back to manager"><ArrowLeft size={18}/> Manager</Link></Button>
          <button className="kitchen-icon-button" type="button" aria-label={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggleFullscreen}><Maximize2 size={17} /></button>
        </div>
      </header>
      <div className="kitchen-board">
        {lanes.map((lane) => {
          const laneOrders = orders.filter((order) => order.status === lane.status).sort((a, b) => a.createdAt - b.createdAt)
          return (
            <section className={`kitchen-lane lane-${lane.status}`} key={lane.status}>
              <div className="lane-head"><div className={`lane-icon ${lane.status}`}>{lane.icon}</div><div><h2>{lane.title}<span>{laneOrders.length}</span></h2><p>{lane.hint}</p></div></div>
              <div className="lane-cards">
                {laneOrders.map((order) => {
                  const late = Date.now() - order.createdAt > 20 * 60_000
                  return (
                    <article className={`ticket rise-in ${late ? 'ticket-late' : ''}`} key={order.id}>
                      <div className="ticket-head"><div><strong>{order.fulfillment === 'takeaway' ? 'Pickup' : order.tableId}</strong><span>{order.id} · {order.source === 'kiosk' ? 'Kiosk' : order.source === 'qr' ? 'QR' : 'POS'}</span></div><span className={`ticket-time ${late ? 'late' : ''}`}><Clock3 size={13} />{elapsed(order.createdAt)}</span></div>
                      <div className="ticket-rule" />
                      <div className="ticket-items">{order.items.map((item, index) => <div key={index}><span><b>{item.qty}</b> {item.name}</span>{item.modifiers?.length ? <small>↳ {item.modifiers.join(' · ')}</small> : item.note && <small>↳ {item.note}</small>}</div>)}</div>
                      <div className="ticket-foot">
                        <span><i className="chef-avatar">{order.server[0]}</i> {order.server}</span>
                        {lane.status === 'awaitingPayment' ? <span className="held-label">Waiting on payment</span> : lane.status === 'ready' && order.fulfillment === 'takeaway' ? <Button asChild className="serve-button"><Link to="/pickup">Go to pickup</Link></Button> : <Button className={lane.status === 'ready' ? 'serve-button' : 'ticket-action'} onClick={() => advanceOrder(order.id)}>{lane.status === 'new' ? <><Play size={13} fill="currentColor" /> Start</> : lane.status === 'preparing' ? <><Check size={14} /> Mark ready</> : <><Check size={14} /> Served</>}</Button>}
                      </div>
                    </article>
                  )
                })}
                {laneOrders.length === 0 && <div className="lane-empty"><span><Check size={18} /></span><strong>All clear</strong><small>New tickets will appear here.</small></div>}
              </div>
            </section>
          )
        })}
      </div>
      <footer className="kitchen-footer"><span><i /> Syncing with floor · Last update just now</span><span>Kitchen display</span></footer>
    </main>
  )
}
