import { useState } from 'react'
import { ArrowRight, ChefHat, Clock3, Plus, Search } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../components/ui/button'
import { EmptyState, PageTitle, SectionHeading, StatusPill } from '../components/Primitives'
import { elapsed, money, tableNumber } from '../lib/utils'
import { isOpenOrderStatus } from '../lib/orders'
import { orderBalance, useRestaurant } from '../store/restaurant-store'

const tabs = ['All orders', 'Awaiting payment', 'New', 'Preparing', 'Ready'] as const

export function Orders({ embedded = false }: { embedded?: boolean }) {
  const { orders, advanceOrder, recordDemoPayment } = useRestaurant()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<(typeof tabs)[number]>('All orders')
  const [query, setQuery] = useState('')
  const all = orders.filter((order) => isOpenOrderStatus(order.status))
  const needle = query.trim().toLowerCase()
  const list = all.filter((order) => {
    const tabOk = filter === 'All orders'
      || (filter === 'Awaiting payment' && order.status === 'awaitingPayment')
      || (filter === 'New' && order.status === 'new')
      || (filter === 'Preparing' && order.status === 'preparing')
      || (filter === 'Ready' && order.status === 'ready')
    const text = `${order.id} ${order.tableId} ${order.server} ${order.items.map((item) => item.name).join(' ')}`.toLowerCase()
    return tabOk && (!needle || text.includes(needle))
  })
  const count = (name: (typeof tabs)[number]) => {
    if (name === 'All orders') return all.length
    if (name === 'Awaiting payment') return all.filter((order) => order.status === 'awaitingPayment').length
    return all.filter((order) => order.status === name.toLowerCase()).length
  }
  const body = (
    <>
      <div className="kpi-inline">
        <div><span>Open tickets</span><strong>{all.length}</strong></div>
        <div><span>New</span><strong>{count('New')}</strong></div>
        <div><span>Preparing</span><strong>{count('Preparing')}</strong></div>
        <div><span>Ready to serve</span><strong>{count('Ready')}</strong></div>
      </div>
      <section className="panel orders-panel">
        <div className="panel-inner">
          <SectionHeading title="Order queue" meta="Live updates" action={
            <div className="order-tools">
              <label className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search orders" aria-label="Search orders" /></label>
            </div>
          } />
          <div className="tabs-row" role="group" aria-label="Filter orders by status">
            {tabs.map((name) => (
              <button key={name} type="button" aria-pressed={filter === name} className={`tab-button ${filter === name ? 'active' : ''}`} onClick={() => setFilter(name)}>{name}<span>{count(name)}</span></button>
            ))}
          </div>
          {list.length ? (
            <div className="orders-list">
              {list.map((order, index) => {
                const delay = Date.now() - order.createdAt > 20 * 60_000
                const due = orderBalance(order)
                return (
                  <article className={`order-card rise-in ${delay ? 'order-delayed' : ''}`} style={{ animationDelay: `${Math.min(index, 7) * 30}ms` }} key={order.id}>
                    <div className="order-card-leading">
                      <div className={`order-card-icon ${order.status}`}><ChefHat size={17} /></div>
                      <div>
                        <div className="order-title-row"><strong>{order.id}</strong><StatusPill status={order.status} />{delay && <span className="late-label">Needs attention</span>}</div>
                        <span className="order-subtitle">{order.tableId === 'TAKEAWAY' ? 'Takeaway' : `Table ${tableNumber(order.tableId)}`} <i /> {order.server} <i /> {order.source === 'kiosk' ? 'Kiosk' : order.source === 'qr' ? 'QR order' : 'POS'}</span>
                      </div>
                    </div>
                    <div className="order-card-items">{order.items.map((item, itemIndex) => <span key={itemIndex}>{item.qty} × {item.name}{item.modifiers?.length ? ` · ${item.modifiers.join(', ')}` : ''}</span>)}</div>
                    <div className="order-card-total">
                      <strong>{money(order.items.reduce((sum, item) => sum + item.price * item.qty, 0) - order.discountAmount)}</strong>
                      <span><Clock3 size={13} /> {elapsed(order.createdAt)}</span>
                      {due > 0 && <small className="order-balance">{money(due)} due</small>}
                    </div>
                    {order.status === 'awaitingPayment'
                      ? <Button variant="outline" onClick={() => recordDemoPayment({ tableId: order.tableId, orderId: order.id, amount: due, method: 'cash', outcome: 'approved' })}>Record payment</Button>
                      : <Button variant="outline" disabled={order.status === 'served' || order.status === 'pickedUp'} onClick={() => advanceOrder(order.id)}>{order.status === 'new' ? 'Start prep' : order.status === 'preparing' ? 'Mark ready' : order.status === 'ready' ? 'Serve' : 'Done'} <ArrowRight size={14} /></Button>}
                    {order.tableId === 'TAKEAWAY' ? null : <Link className="order-table-link" aria-label={`Open table ${tableNumber(order.tableId)} on floor plan`} to={`/?table=${order.tableId}`}>Table</Link>}
                  </article>
                )
              })}
            </div>
          ) : <EmptyState title="No orders in this view" detail={needle ? 'Nothing matches that search.' : 'New tickets will show up here as guests place them.'} />}
          <div className="table-list-footer">Showing {list.length} of {all.length} active tickets <Link to="/kitchen">Open kitchen display <ArrowRight size={13} /></Link></div>
        </div>
      </section>
    </>
  )
  if (embedded) return <div className="orders-embedded">{body}</div>
  return (
    <div className="page-content">
      <PageTitle eyebrow="Service operations" title="Live orders" description="Keep every ticket moving, from the table to the pass." action={<Button className="button-primary" onClick={() => navigate('/pos')}><Plus size={16} /> New order</Button>} />
      {body}
    </div>
  )
}
