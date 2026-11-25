import { useState } from 'react'
import { FloorPlan } from '../components/FloorPlan'
import { PageTitle } from '../components/Primitives'
import { TableCheckPanel } from '../components/TableCheckPanel'
import { isOpenOrderStatus } from '../lib/orders'
import { useRestaurant } from '../store/restaurant-store'

export function Floor() {
  const { tables, orders, requests, acknowledge, seatTable } = useRestaurant()
  const [selected, setSelected] = useState('T08')
  const active = tables.find((table) => table.id === selected) ?? tables[0]
  const openRequests = requests.filter((request) => request.status === 'open')
  const currentOrders = orders.filter((order) => order.tableId === active?.id && isOpenOrderStatus(order.status))
  const seats = tables.reduce((sum, table) => sum + table.seats, 0)

  if (!active) return null

  return (
    <div className="page-content floor-page">
      <PageTitle eyebrow="Floor management" title="Your floor, at a glance" description={`${tables.length} tables · ${seats} seats across the dining room.`} />
      <div className="floor-workspace ops-current">
        <FloorPlan selectedId={active.id} onSelect={setSelected} />
        <aside className="panel floor-selected">
          <div className="panel-inner">
            <TableCheckPanel
              key={active.id}
              table={active}
              orders={currentOrders}
              tableRequests={openRequests.filter((request) => request.tableId === active.id)}
              onAcknowledge={acknowledge}
              onSeatOrClose={seatTable}
            />
          </div>
        </aside>
      </div>
    </div>
  )
}
