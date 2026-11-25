import { isOpenOrderStatus } from './orders'
import { elapsed, tableNumber } from './utils'
import type { Reservation, RestaurantOrder, StaffNote, WaitlistEntry } from '../types'

type RequestLike = { id: string; tableId: string; kind: string; status: 'open' | 'done'; createdAt: number }

const LATE_MS = 20 * 60_000

export function buildNotifications(input: {
  requests: RequestLike[]
  orders: RestaurantOrder[]
  reservations: Reservation[]
  waitlist: WaitlistEntry[]
  readIds: string[]
}): StaffNote[] {
  const notes: StaffNote[] = []
  for (const request of input.requests) {
    if (request.status !== 'open') continue
    notes.push({
      id: `help-${request.id}`,
      title: `Table ${tableNumber(request.tableId)} needs a hand`,
      body: request.kind,
      href: `/?table=${request.tableId}`,
      createdAt: request.createdAt,
      read: false,
    })
  }
  for (const order of input.orders) {
    if (!isOpenOrderStatus(order.status) || Date.now() - order.createdAt <= LATE_MS) continue
    notes.push({
      id: `late-${order.id}`,
      title: `${order.id} is running long`,
      body: `${order.tableId === 'TAKEAWAY' ? 'Takeaway' : `Table ${tableNumber(order.tableId)}`} · open ${elapsed(order.createdAt)}`,
      href: '/?tab=orders',
      createdAt: order.createdAt,
      read: false,
    })
  }
  for (const reservation of input.reservations) {
    if (reservation.status !== 'booked') continue
    notes.push({
      id: `reservation-${reservation.id}`,
      title: `${reservation.name} is booked`,
      body: `Party of ${reservation.party} · ${reservation.time}`,
      href: '/?tab=reservations',
      createdAt: 0,
      read: false,
    })
  }
  for (const entry of input.waitlist) {
    if (entry.status !== 'waiting' && entry.status !== 'called') continue
    notes.push({
      id: `wait-${entry.id}`,
      title: entry.status === 'called' ? `${entry.name} was called` : `${entry.name} is waiting`,
      body: `Party of ${entry.party} · about ${entry.quotedMinutes} min`,
      href: '/?tab=waitlist',
      createdAt: entry.createdAt,
      read: false,
    })
  }
  return notes
    .map((note) => ({ ...note, read: input.readIds.includes(note.id) }))
    .sort((a, b) => Number(a.read) - Number(b.read) || b.createdAt - a.createdAt)
}
