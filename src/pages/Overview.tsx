import { useEffect, useRef, useState } from 'react'
import { ChefHat, IndianRupee, UsersRound } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { FloorPlan } from '../components/FloorPlan'
import { ReservationBoard, WaitlistBoard } from '../components/ServiceBoards'
import { TableCheckPanel } from '../components/TableCheckPanel'
import { isOpenOrderStatus } from '../lib/orders'
import { money } from '../lib/utils'
import { Orders } from './Orders'
import { useRestaurant } from '../store/restaurant-store'

const tabs = ['current', 'orders', 'reservations', 'waitlist'] as const
type ServiceTab = (typeof tabs)[number]

const periodName = { lunch: 'Lunch', dinner: 'Dinner', late: 'Late night' }

export function Overview() {
  const { tables, orders, requests, reservations, waitlist, acknowledge, seatTable, scenario, servicePeriod } = useRestaurant()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab')
  const tab: ServiceTab = tabs.includes(requested as ServiceTab) ? requested as ServiceTab : 'current'
  const [selected, setSelected] = useState(params.get('table') || 'T08')
  const tabsRef = useRef<HTMLDivElement>(null)
  const [underline, setUnderline] = useState({ left: 0, width: 0 })
  const tableParam = params.get('table')
  useEffect(() => {
    if (tableParam && tables.some((table) => table.id === tableParam)) setSelected(tableParam)
  }, [tableParam, tables])
  const current = tables.find((table) => table.id === selected) ?? tables[0]
  const currentOrders = orders.filter((order) => order.tableId === selected && isOpenOrderStatus(order.status))
  const openRequests = requests.filter((request) => request.status === 'open')
  const openOrders = orders.filter((order) => isOpenOrderStatus(order.status))
  const covers = tables.reduce((sum, table) => sum + table.guests, 0)
  const revenue = orders.filter((order) => order.status !== 'cancelled').reduce((sum, order) => sum + order.items.reduce((line, item) => line + item.price * item.qty, 0) - order.discountAmount, 0)
  const booked = reservations.filter((item) => item.status === 'booked').length
  const waiting = waitlist.filter((item) => item.status === 'waiting' || item.status === 'called').length
  useEffect(() => {
    const root = tabsRef.current
    const active = root?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!root || !active) return
    const place = () => {
      const rootBox = root.getBoundingClientRect()
      const box = active.getBoundingClientRect()
      setUnderline({ left: box.left - rootBox.left, width: box.width })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [tab, openOrders.length, booked, waiting])
  const setTab = (next: ServiceTab) => {
    const nextParams = new URLSearchParams(params)
    if (next === 'current') nextParams.delete('tab')
    else nextParams.set('tab', next)
    setParams(nextParams, { replace: true })
  }

  if (!current) return null

  return (
    <div className="page-content overview-page">
      {scenario === 'error' && (
        <div className="simulated-error">
          <strong>Live sync temporarily unavailable</strong>
          <span>Showing the last saved demo snapshot. Try the connection again in Settings.</span>
        </div>
      )}
      <header className="ops-head">
        <div>
          <h1>Restaurant operations</h1>
          <p>Morrow House · Bengaluru · {periodName[servicePeriod]} service</p>
        </div>
      </header>
      <div className="ops-kpis">
        <article>
          <span className="ops-kpi-icon"><UsersRound size={18} /></span>
          <div><span>Covers (so far)</span><strong className="tabular-nums">{covers}</strong><small>Seated this service</small></div>
        </article>
        <article>
          <span className="ops-kpi-icon"><ChefHat size={18} /></span>
          <div><span>Checks (open)</span><strong className="tabular-nums">{openOrders.length}</strong><small>Avg. check {money(Math.round(revenue / Math.max(1, orders.filter((order) => order.status !== 'cancelled').length)))}</small></div>
        </article>
        <article>
          <span className="ops-kpi-icon"><IndianRupee size={18} /></span>
          <div><span>Revenue (so far)</span><strong className="tabular-nums">{money(revenue)}</strong><small>Food total this service</small></div>
        </article>
      </div>
      <div className="service-tabs" role="tablist" aria-label="Service" ref={tabsRef}>
        <button type="button" role="tab" aria-selected={tab === 'current'} className={tab === 'current' ? 'active' : ''} onClick={() => setTab('current')}>Current service</button>
        <button type="button" role="tab" aria-selected={tab === 'orders'} className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>Live orders <span>{openOrders.length}</span></button>
        <button type="button" role="tab" aria-selected={tab === 'reservations'} className={tab === 'reservations' ? 'active' : ''} onClick={() => setTab('reservations')}>Reservations <span>{booked}</span></button>
        <button type="button" role="tab" aria-selected={tab === 'waitlist'} className={tab === 'waitlist' ? 'active' : ''} onClick={() => setTab('waitlist')}>Waitlist <span>{waiting}</span></button>
        <i className="service-tab-bar" style={{ transform: `translateX(${underline.left}px)`, width: underline.width }} />
      </div>
      <div className="service-tab-panel" role="tabpanel" key={tab}>
        {tab === 'current' && (
          <div className="ops-current">
            <FloorPlan selectedId={current.id} onSelect={setSelected} />
            <aside className="panel detail-panel">
              <div className="panel-inner">
                <TableCheckPanel key={current.id} table={current} orders={currentOrders} tableRequests={openRequests.filter((request) => request.tableId === current.id)} onAcknowledge={acknowledge} onSeatOrClose={seatTable} />
              </div>
            </aside>
          </div>
        )}
        {tab === 'orders' && <Orders embedded />}
        {tab === 'reservations' && <ReservationBoard />}
        {tab === 'waitlist' && <WaitlistBoard />}
      </div>
    </div>
  )
}
