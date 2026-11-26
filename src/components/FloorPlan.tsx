import { useMemo, useState } from 'react'
import { Sprout, User } from 'lucide-react'
import { isOpenOrderStatus } from '../lib/orders'
import { tableNumber } from '../lib/utils'
import { useRestaurant } from '../store/restaurant-store'
import type { RestaurantTable } from '../types'

type FloorFilter = 'all' | 'occupied' | 'open' | 'pax'

const filters: Array<{ id: FloorFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'occupied', label: 'Occupied' },
  { id: 'open', label: 'Open' },
  { id: 'pax', label: 'PAX' },
]

const matches = (table: RestaurantTable, filter: FloorFilter) => {
  if (filter === 'occupied') return table.status === 'occupied'
  if (filter === 'open') return table.status === 'available'
  if (filter === 'pax') return table.guests >= 5 || (table.seats >= 6 && table.status !== 'occupied')
  return true
}

const statusLabel = (table: RestaurantTable) => table.status === 'available' ? 'Open' : table.status === 'occupied' ? 'Occupied' : 'Reserved'

const floorNumber = (id: string) => tableNumber(id).padStart(2, '0')

const chairPositions = (seats: number) => seats >= 6 ? ['n1', 'n2', 'n3', 's1', 's2', 's3'] : ['n1', 'n2', 's1', 's2']

export function FloorPlan({ selectedId, onSelect }: { selectedId: string; onSelect: (id: string) => void }) {
  const tables = useRestaurant((state) => state.tables)
  const orders = useRestaurant((state) => state.orders)
  const requests = useRestaurant((state) => state.requests)
  const [filter, setFilter] = useState<FloorFilter>('all')
  const [showList, setShowList] = useState(false)
  const seats = tables.reduce((sum, table) => sum + table.seats, 0)
  const gridColumns = Math.max(12, ...tables.map((table) => table.column * 2))
  const rowRanges = new Map<number, { min: number; max: number }>()
  tables.forEach((table) => {
    const range = rowRanges.get(table.row)
    if (range) {
      range.min = Math.min(range.min, table.column)
      range.max = Math.max(range.max, table.column)
    } else {
      rowRanges.set(table.row, { min: table.column, max: table.column })
    }
  })
  const zoneSpan = Math.max(1, Math.round(gridColumns * 5 / 12))
  const kitchenStart = gridColumns - zoneSpan + 1
  const counts = useMemo(() => ({
    all: tables.length,
    occupied: tables.filter((table) => table.status === 'occupied').length,
    open: tables.filter((table) => table.status === 'available').length,
    pax: tables.filter((table) => matches(table, 'pax')).length,
  }), [tables])
  const visible = tables.filter((table) => matches(table, filter))

  return (
    <section className="panel floor-plan-card">
      <div className="panel-inner">
        <div className="floor-plan-head">
          <div>
            <h2>Floor plan</h2>
            <p>{tables.length} tables · {seats} seats</p>
          </div>
          <div className="floor-plan-filters" role="group" aria-label="Filter tables">
            {filters.map((item) => (
              <button key={item.id} type="button" className={filter === item.id ? 'selected' : ''} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
                {item.label} <span>{counts[item.id]}</span>
              </button>
            ))}
          </div>
        </div>
        {showList ? (
          <ul className="floor-table-list">
            {visible.map((table) => (
              <li key={table.id}>
                <button type="button" className={selectedId === table.id ? 'selected' : ''} aria-pressed={selectedId === table.id} onClick={() => onSelect(table.id)}>
                  <strong className="tabular-nums">{floorNumber(table.id)}</strong>
                  <span>{table.seats} seats</span>
                  <span>{statusLabel(table)}</span>
                  <span>{table.status === 'occupied' ? `${table.guests} guests` : '—'}</span>
                  <span>{table.server === '—' ? 'Unassigned' : table.server}</span>
                </button>
              </li>
            ))}
            {visible.length === 0 && <li className="floor-table-empty">No tables match this filter.</li>}
          </ul>
        ) : (
          <div
            className="floor-plan-room"
            style={{
              ['--grid-columns' as string]: gridColumns,
              ['--zone-span' as string]: zoneSpan,
              ['--kitchen-start' as string]: kitchenStart,
            }}
            role="group"
            aria-label="Dining room floor plan. Scroll horizontally to reach all tables."
            tabIndex={0}
          >
            <span className="floor-plant plant-nw" aria-hidden><Sprout size={16} /></span>
            <span className="floor-plant plant-ne" aria-hidden><Sprout size={16} /></span>
            <span className="floor-plant plant-sw" aria-hidden><Sprout size={16} /></span>
            <span className="floor-plant plant-se" aria-hidden><Sprout size={16} /></span>
            {tables.map((table) => {
              const help = requests.some((request) => request.status === 'open' && request.tableId === table.id)
              const late = orders.some((order) => order.tableId === table.id && isOpenOrderStatus(order.status) && Date.now() - order.createdAt > 20 * 60_000)
              const shown = matches(table, filter)
              const rowRange = rowRanges.get(table.row)!
              const rowSpan = (rowRange.max - rowRange.min + 1) * 2
              const rowOffset = Math.floor((gridColumns - rowSpan) / 2)
              const gridColumn = rowOffset + 1 + (table.column - rowRange.min) * 2
              return (
                <button
                  key={table.id}
                  type="button"
                  className={`plan-table ${table.shape} seats-${table.seats} ${table.status} ${selectedId === table.id ? 'selected' : ''} ${shown ? '' : 'dimmed'}`}
                  style={{ ['--grid-col' as string]: gridColumn, ['--row' as string]: table.row }}
                  aria-pressed={selectedId === table.id}
                  aria-label={`Table ${floorNumber(table.id)}, ${statusLabel(table)}, ${table.seats} seats`}
                  disabled={!shown}
                  onClick={() => onSelect(table.id)}
                >
                  <span className="setting">
                    <span className="place">
                      <span className="chairs" aria-hidden>
                        {chairPositions(table.seats).map((pos) => <span key={pos} className="chair" data-pos={pos} />)}
                      </span>
                      <span className="tabletop">
                        <strong className="tabular-nums">{floorNumber(table.id)}</strong>
                        <span className="table-meta">
                          <User size={12} strokeWidth={2.25} aria-hidden />
                          <small className="tabular-nums">{table.seats}</small>
                        </span>
                      </span>
                    </span>
                  </span>
                  {(help || late) && <em className="plan-dot">{help ? 'Help' : 'Late'}</em>}
                </button>
              )
            })}
            <div className="floor-zone floor-bar">Bar</div>
            <div className="floor-zone floor-kitchen">Kitchen</div>
          </div>
        )}
        <div className="floor-plan-legend">
          <span><i className="swatch occupied" /> Occupied</span>
          <span><i className="swatch open" /> Open</span>
          <span><i className="swatch reserved" /> Reserved</span>
          <span><i className="swatch selected" /> Selected</span>
          <button type="button" className="floor-list-toggle" onClick={() => setShowList((value) => !value)}>{showList ? 'Show floor plan' : 'Show table list'}</button>
        </div>
      </div>
    </section>
  )
}
