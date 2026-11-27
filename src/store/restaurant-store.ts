import { create } from 'zustand'
import { initialOrders, initialReadNotificationIds, initialRequests, initialReservations, initialTables, initialWaitlist, menuItems } from '../data/demo'
import { buildNotifications } from '../lib/notifications'
import { persist, persistQuietly } from '../api/persist'
import type { AddOrderOptions, MenuItem, OrderItem, OrderStatus, PaymentAllocation, PaymentMethod, PaymentOutcome, PaymentRecord, PaymentStatus, Reservation, RestaurantOrder, RestaurantTable, ServicePeriod, WaitlistEntry } from '../types'

type Request = { id: string; tableId: string; kind: string; status: 'open' | 'done'; createdAt: number }
type Scenario = 'standard' | 'quiet' | 'busy' | 'error'
type PaymentInput = { tableId: string; orderId?: string; amount: number; tip?: number; method: PaymentMethod; outcome: PaymentOutcome; allocations?: PaymentAllocation[]; publicDemo?: boolean }
type RestaurantState = {
  tables: RestaurantTable[]
  orders: RestaurantOrder[]
  requests: Request[]
  menu: MenuItem[]
  reservations: Reservation[]
  waitlist: WaitlistEntry[]
  readNotificationIds: string[]
  servicePeriod: ServicePeriod
  scenario: Scenario
  refreshing: boolean
  locale: 'en' | 'hi'
  addOrder: (tableId: string, items: OrderItem[], options?: AddOrderOptions) => string
  recordDemoPayment: (input: PaymentInput) => void
  advanceOrder: (id: string) => void
  markPickedUp: (id: string) => void
  acknowledge: (id: string) => void
  seatTable: (id: string) => void
  settleTable: (tableId: string, method: PaymentMethod) => void
  transferCheck: (fromId: string, toId: string) => void
  seatReservation: (reservationId: string, tableId: string) => void
  setReservationStatus: (reservationId: string, status: Reservation['status']) => void
  addToWaitlist: (name: string, party: number) => void
  setWaitStatus: (id: string, status: WaitlistEntry['status'], tableId?: string) => void
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  setServicePeriod: (period: ServicePeriod) => void
  toggleMenu: (id: string) => void
  addMenuItem: (input: Pick<MenuItem, 'name' | 'price' | 'category'> & Partial<Omit<MenuItem, 'id' | 'available' | 'name' | 'price' | 'category'>> & { id?: string }) => void
  requestHelp: (tableId: string, publicDemo?: boolean) => void
  setScenario: (scenario: Scenario) => void
  setLocale: (locale: 'en' | 'hi') => void
  reset: () => void
}

const copy = <T,>(value: T): T => structuredClone(value)
let generatedIdSequence = 0
const generatedId = (prefix: string) => `${prefix}-${Date.now()}-${++generatedIdSequence}`
const pendingOrderSaves = new Map<string, Promise<unknown>>()
const persistedOrderIds = new Map<string, string>()
const persistOrderStatus = (id: string, status: OrderStatus) => {
  const pending = pendingOrderSaves.get(id)
  const update = (result?: unknown) => {
    const serverId = persistedOrderIds.get(id) || (result as { id?: string } | undefined)?.id || id
    return persist(`/orders/${encodeURIComponent(serverId)}/status`, 'PATCH', { status })
  }
  if (pending) void pending.then(update).catch((error: unknown) => console.error('[order status]', error instanceof Error ? error.message : 'request failed'))
  else persistQuietly(`/orders/${encodeURIComponent(persistedOrderIds.get(id) || id)}/status`, 'PATCH', { status })
}
const statusNext: Record<OrderStatus, OrderStatus> = { awaitingPayment: 'awaitingPayment', new: 'preparing', preparing: 'ready', ready: 'served', served: 'served', pickedUp: 'pickedUp', cancelled: 'cancelled' }
const lineTotal = (item: OrderItem) => item.price * item.qty
const linePayable = (order: RestaurantOrder, itemIndex: number) => {
  const subtotal = order.items.reduce((sum, item) => sum + lineTotal(item), 0)
  const netTotal = Math.max(0, subtotal - order.discountAmount)
  if (subtotal <= 0) return 0
  if (itemIndex === order.items.length - 1) return Math.max(0, netTotal - order.items.slice(0, -1).reduce((sum, item) => sum + Math.round(lineTotal(item) * netTotal / subtotal), 0))
  return Math.max(0, Math.round(lineTotal(order.items[itemIndex]) * netTotal / subtotal))
}
const amountPaid = (order: RestaurantOrder, itemIndex: number) => order.payments.reduce((total, payment) => payment.outcome === 'approved' ? total + payment.allocations.filter((allocation) => allocation.orderId === order.id && allocation.itemIndex === itemIndex).reduce((sum, allocation) => sum + allocation.amount, 0) : total, 0)
const dueForOrder = (order: RestaurantOrder) => order.items.reduce((sum, _item, index) => sum + Math.max(0, linePayable(order, index) - amountPaid(order, index)), 0)
const paymentStatusFor = (order: RestaurantOrder): PaymentStatus => {
  const total = Math.max(0, order.items.reduce((sum, item) => sum + lineTotal(item), 0) - order.discountAmount)
  const due = dueForOrder(order)
  return due <= 0 ? 'paid' : due < total ? 'partiallyPaid' : 'unpaid'
}
const openOnTable = (order: RestaurantOrder, tableId: string) => order.tableId === tableId && order.status !== 'cancelled' && order.status !== 'served' && order.status !== 'pickedUp'

function freeTable(state: RestaurantState, tableId: string) {
  return {
    tables: state.tables.map((table) => table.id === tableId ? { ...table, status: 'available' as const, guests: 0, total: 0, server: '—', since: Date.now() } : table),
    orders: state.orders.map((order) => openOnTable(order, tableId) ? { ...order, status: 'served' as const } : order),
  }
}

let refreshTimer: number | undefined
const flashRefresh = (set: (partial: Partial<RestaurantState>) => void) => {
  window.clearTimeout(refreshTimer)
  set({ refreshing: true })
  refreshTimer = window.setTimeout(() => set({ refreshing: false }), 350)
}

const freshFloor = () => ({
  tables: copy(initialTables),
  orders: copy(initialOrders),
  requests: copy(initialRequests) as Request[],
  reservations: copy(initialReservations),
  waitlist: copy(initialWaitlist),
  readNotificationIds: copy(initialReadNotificationIds),
})

export const useRestaurant = create<RestaurantState>((set, get) => ({
  ...freshFloor(),
  menu: copy(menuItems),
  servicePeriod: 'dinner',
  scenario: 'standard',
  refreshing: false,
  locale: 'en',
  addOrder: (tableId, items, options = {}) => {
    let createdId = ''
    set((state) => {
      const nextNumber = Math.max(1053, ...state.orders.map((order) => Number(order.id.replace('ORD-', '')))) + 1
      createdId = `ORD-${nextNumber}`
      const createdAt = Date.now()
      const subtotal = items.reduce((sum, item) => sum + lineTotal(item), 0)
      const discountAmount = Math.min(subtotal, options.discountAmount ?? 0)
      const table = state.tables.find((candidate) => candidate.id === tableId)
      const order: RestaurantOrder = {
        id: createdId, tableId, status: options.status ?? 'new', items, createdAt,
        server: table?.server && table.server !== '—' ? table.server : 'Asha',
        source: options.source ?? 'counter', fulfillment: options.fulfillment ?? (tableId === 'TAKEAWAY' ? 'takeaway' : 'dineIn'),
        paymentStatus: options.paymentStatus ?? 'unpaid', payments: [], discountAmount,
      }
      const tables = state.tables.map((candidate) => candidate.id === tableId ? {
        ...candidate, status: 'occupied' as const, guests: Math.max(candidate.guests, 2),
        since: candidate.status === 'available' || candidate.status === 'reserved' ? createdAt : candidate.since,
        total: candidate.total + subtotal - discountAmount,
        server: candidate.server === '—' ? 'Asha' : candidate.server,
      } : candidate)
      return { tables, orders: [order, ...state.orders] }
    })
    const state = get()
    const sourceMenu = options.publicDemo ? menuItems : state.menu
    const apiItems = items.map((item) => ({ menuItemId: sourceMenu.find((menuItem) => menuItem.name === item.name)?.id, quantity: item.qty, note: item.note, modifiers: item.modifiers }))
    if (apiItems.every((item) => item.menuItemId)) {
      const publicDemo = options.publicDemo === true
      const save = persist(publicDemo ? '/demo/orders' : '/orders', 'POST', { tableId: tableId === 'TAKEAWAY' ? null : tableId, source: options.source ?? 'counter', fulfillment: options.fulfillment ?? (tableId === 'TAKEAWAY' ? 'takeaway' : 'dineIn'), items: apiItems, discountPaise: Math.round((options.discountAmount ?? 0) * 100), requiresPayment: publicDemo && options.status === 'awaitingPayment' }, { refreshWorkspace: !publicDemo })
        .then(async (result) => {
          const serverId = (result as { id?: string }).id
          if (serverId) persistedOrderIds.set(createdId, serverId)
          if (!publicDemo && options.status === 'awaitingPayment' && serverId) await persist(`/orders/${encodeURIComponent(serverId)}/status`, 'PATCH', { status: 'awaitingPayment' })
          return result
        })
        .catch((error: unknown) => { console.error('[order create]', error instanceof Error ? error.message : 'request failed'); return undefined })
      pendingOrderSaves.set(createdId, save)
      void save.then(() => pendingOrderSaves.delete(createdId))
    }
    return createdId
  },
  recordDemoPayment: (input) => {
    const current = get()
    const paymentPath = input.publicDemo ? '/demo/payments' : '/payments'
    const persistOptions = { refreshWorkspace: !input.publicDemo }
    const eligible = current.orders.filter((order) => input.orderId ? order.id === input.orderId : order.tableId === input.tableId && order.status !== 'cancelled').sort((a, b) => a.createdAt - b.createdAt)
    if (input.outcome === 'declined' && eligible[0]) {
      const order = eligible[0]
      const save = pendingOrderSaves.get(order.id)
      if (save) void save.then((result) => persist(paymentPath, 'POST', { orderId: persistedOrderIds.get(order.id) || (result as { id?: string } | undefined)?.id || order.id, method: input.method, amount: input.amount, tip: input.tip ?? 0, outcome: 'declined' }, persistOptions)).catch((error: unknown) => console.error('[payment]', error instanceof Error ? error.message : 'request failed'))
      else persistQuietly(paymentPath, 'POST', { orderId: persistedOrderIds.get(order.id) || order.id, method: input.method, amount: input.amount, tip: input.tip ?? 0, outcome: 'declined' }, persistOptions)
    }
    if (input.outcome === 'approved') {
      let remaining = Math.max(0, input.amount)
      const allocationsByOrder = input.allocations?.length
        ? eligible.map((order) => ({ order, amount: input.allocations!.filter((allocation) => allocation.orderId === order.id).reduce((sum, allocation) => sum + allocation.amount, 0) }))
        : eligible.map((order) => ({ order, amount: Math.min(orderBalance(order), remaining) }))
      for (const { order, amount } of allocationsByOrder) {
        const paymentAmount = Math.min(orderBalance(order), amount, remaining)
        if (paymentAmount <= 0) continue
        const payment = { orderId: order.id, method: input.method, amount: paymentAmount, tip: order.id === eligible[0]?.id ? input.tip ?? 0 : 0, outcome: 'approved' }
        const save = pendingOrderSaves.get(order.id)
        if (save) void save.then((result) => persist(paymentPath, 'POST', { ...payment, orderId: persistedOrderIds.get(order.id) || (result as { id?: string } | undefined)?.id || order.id }, persistOptions)).catch((error: unknown) => console.error('[payment]', error instanceof Error ? error.message : 'request failed'))
        else persistQuietly(paymentPath, 'POST', { ...payment, orderId: persistedOrderIds.get(order.id) || order.id }, persistOptions)
        remaining -= paymentAmount
      }
    }
    return set((state) => {
    const eligible = state.orders.filter((order) => input.orderId ? order.id === input.orderId : order.tableId === input.tableId && order.status !== 'cancelled').sort((a, b) => a.createdAt - b.createdAt)
    if (!eligible.length) return state
    const paymentId = generatedId('PAY')
    const createdAt = Date.now()
    if (input.outcome === 'declined') {
      const first = eligible[0]
      const failed: PaymentRecord = { id: paymentId, method: input.method, amount: input.amount, tip: input.tip ?? 0, outcome: 'declined', createdAt, allocations: [] }
      return { orders: state.orders.map((order) => order.id === first.id ? { ...order, payments: [...order.payments, failed] } : order) }
    }
    const allocations: PaymentAllocation[] = []
    let remaining = Math.max(0, input.amount)
    if (input.allocations?.length) {
      for (const selected of input.allocations) {
        const order = eligible.find((candidate) => candidate.id === selected.orderId)
        const item = order?.items[selected.itemIndex]
        if (!order || !item || remaining <= 0) continue
        const available = Math.max(0, linePayable(order, selected.itemIndex) - amountPaid(order, selected.itemIndex))
        const paid = Math.min(available, selected.amount, remaining)
        if (paid > 0) { allocations.push({ orderId: order.id, itemIndex: selected.itemIndex, amount: paid }); remaining -= paid }
      }
    } else {
      for (const order of eligible) {
        for (const itemIndex of order.items.keys()) {
          if (remaining <= 0) break
          const available = Math.max(0, linePayable(order, itemIndex) - amountPaid(order, itemIndex))
          const paid = Math.min(available, remaining)
          if (paid > 0) { allocations.push({ orderId: order.id, itemIndex, amount: paid }); remaining -= paid }
        }
        if (remaining <= 0) break
      }
    }
    if (!allocations.length) return state
    const payment: PaymentRecord = { id: paymentId, method: input.method, amount: allocations.reduce((sum, allocation) => sum + allocation.amount, 0), tip: input.tip ?? 0, outcome: 'approved', createdAt, allocations }
    const orders = state.orders.map((order) => {
      const orderAllocations = allocations.filter((allocation) => allocation.orderId === order.id)
      if (!orderAllocations.length) return order
      const orderPayment: PaymentRecord = { ...payment, amount: orderAllocations.reduce((sum, allocation) => sum + allocation.amount, 0), tip: order.id === allocations[0].orderId ? payment.tip : 0, allocations: orderAllocations }
      const updated = { ...order, payments: [...order.payments, orderPayment] }
      const paymentStatus = paymentStatusFor(updated)
      return { ...updated, paymentStatus, status: updated.status === 'awaitingPayment' && paymentStatus === 'paid' ? 'new' as const : updated.status }
    })
    const paidAmount = allocations.reduce((sum, allocation) => sum + allocation.amount, 0)
    const tables = state.tables.map((table) => table.id === input.tableId ? { ...table, total: Math.max(0, table.total - paidAmount) } : table)
    return { orders, tables }
    })
  },
  advanceOrder: (id) => {
    const order = get().orders.find((candidate) => candidate.id === id)
    if (order) persistOrderStatus(id, statusNext[order.status])
    set((state) => ({ orders: state.orders.map((candidate) => candidate.id === id ? { ...candidate, status: statusNext[candidate.status] } : candidate) }))
  },
  markPickedUp: (id) => { persistOrderStatus(id, 'pickedUp'); set((state) => ({ orders: state.orders.map((order) => order.id === id ? { ...order, status: 'pickedUp' } : order) })) },
  acknowledge: (id) => { persistQuietly(`/requests/${encodeURIComponent(id)}`, 'PATCH', { status: 'done' }); set((state) => ({ requests: state.requests.map((request) => request.id === id ? { ...request, status: 'done' as const } : request) })) },
  seatTable: (id) => set((state) => {
    const current = state.tables.find((table) => table.id === id)
    if (!current) return state
    const opening = current.status !== 'occupied'
    persistQuietly(`/tables/${encodeURIComponent(id)}`, 'PATCH', { status: opening ? 'occupied' : 'available', ...(opening ? { guests: Math.max(2, current.guests || 2), server: current.server === '—' ? 'Asha' : current.server } : {}) })
    if (!opening) state.orders.filter((order) => openOnTable(order, id)).forEach((order) => persistOrderStatus(order.id, 'served'))
    return {
      tables: state.tables.map((table) => table.id === id ? {
        ...table,
        status: opening ? 'occupied' as const : 'available' as const,
        guests: opening ? Math.max(2, table.guests || 2) : 0,
        total: opening ? table.total : 0,
        since: Date.now(),
        server: opening ? (table.server === '—' ? 'Asha' : table.server) : '—',
      } : table),
      orders: opening ? state.orders : state.orders.map((order) => openOnTable(order, id) ? { ...order, status: 'served' as const } : order),
      reservations: opening ? state.reservations.map((reservation) => reservation.tableId === id && reservation.status === 'booked' ? { ...reservation, status: 'seated' as const } : reservation) : state.reservations,
    }
  }),
  settleTable: (tableId, method) => {
    const due = tableBalance(get().orders, tableId)
    if (due > 0) get().recordDemoPayment({ tableId, amount: due, method, outcome: 'approved' })
    if (tableBalance(get().orders, tableId) <= 0) set((state) => freeTable(state, tableId))
    if (due > 0) persistQuietly(`/tables/${encodeURIComponent(tableId)}`, 'PATCH', { status: 'available' })
  },
  transferCheck: (fromId, toId) => set((state) => {
    const from = state.tables.find((table) => table.id === fromId)
    const to = state.tables.find((table) => table.id === toId)
    if (!from || !to || fromId === toId || to.status !== 'available' || from.status !== 'occupied') return state
    persistQuietly('/tables/transfer', 'POST', { fromId, toId })
    return {
      orders: state.orders.map((order) => openOnTable(order, fromId) ? { ...order, tableId: toId } : order),
      requests: state.requests.map((request) => request.tableId === fromId && request.status === 'open' ? { ...request, tableId: toId } : request),
      reservations: state.reservations.map((reservation) => reservation.tableId === fromId && reservation.status === 'booked' ? { ...reservation, tableId: toId } : reservation),
      tables: state.tables.map((table) => {
        if (table.id === toId) return { ...table, status: 'occupied' as const, guests: from.guests, server: from.server, since: from.since, total: from.total }
        if (table.id === fromId) return { ...table, status: 'available' as const, guests: 0, server: '—', total: 0, since: Date.now() }
        return table
      }),
    }
  }),
  seatReservation: (reservationId, tableId) => set((state) => {
    const reservation = state.reservations.find((item) => item.id === reservationId)
    const table = state.tables.find((item) => item.id === tableId)
    if (!reservation || reservation.status !== 'booked' || !table || table.status === 'occupied') return state
    persistQuietly(`/reservations/${encodeURIComponent(reservationId)}`, 'PATCH', { status: 'seated' })
    persistQuietly(`/tables/${encodeURIComponent(tableId)}`, 'PATCH', { status: 'occupied', guests: reservation.party })
    return {
      reservations: state.reservations.map((item) => item.id === reservationId ? { ...item, status: 'seated' as const, tableId } : item),
      tables: state.tables.map((item) => item.id === tableId ? { ...item, status: 'occupied' as const, guests: reservation.party, server: item.server === '—' ? 'Asha' : item.server, since: Date.now() } : item),
    }
  }),
  setReservationStatus: (reservationId, status) => set((state) => {
    persistQuietly(`/reservations/${encodeURIComponent(reservationId)}`, 'PATCH', { status })
    const current = state.reservations.find((item) => item.id === reservationId)
    const reservations = state.reservations.map((item) => item.id === reservationId ? { ...item, status } : item)
    if (!current?.tableId || status !== 'left') return { reservations }
    const stillBooked = reservations.some((item) => item.tableId === current.tableId && item.status === 'booked')
    if (stillBooked) return { reservations }
    persistQuietly(`/tables/${encodeURIComponent(current.tableId)}`, 'PATCH', { status: 'available' })
    return {
      reservations,
      tables: state.tables.map((table) => table.id === current.tableId && table.status === 'reserved' ? { ...table, status: 'available' as const } : table),
    }
  }),
  addToWaitlist: (name, party) => { persistQuietly('/waitlist', 'POST', { name, party }); set((state) => ({
    waitlist: [{ id: generatedId('WL'), name: name.trim(), party, quotedMinutes: 20, status: 'waiting' as const, createdAt: Date.now() }, ...state.waitlist],
  })) },
  setWaitStatus: (id, status, tableId) => set((state) => {
    const entry = state.waitlist.find((item) => item.id === id)
    if (!entry) return state
    persistQuietly(`/waitlist/${encodeURIComponent(id)}`, 'PATCH', { status })
    if (status === 'seated' && tableId) persistQuietly(`/tables/${encodeURIComponent(tableId)}`, 'PATCH', { status: 'occupied', guests: entry.party })
    const table = tableId ? state.tables.find((item) => item.id === tableId) : undefined
    const seating = status === 'seated' && table && table.status !== 'occupied'
    return {
      waitlist: state.waitlist.map((item) => item.id === id ? { ...item, status } : item),
      tables: seating ? state.tables.map((item) => item.id === tableId ? { ...item, status: 'occupied' as const, guests: entry.party, server: item.server === '—' ? 'Asha' : item.server, since: Date.now() } : item) : state.tables,
    }
  }),
  markNotificationRead: (id) => { persistQuietly('/notifications/read', 'POST', { ids: [id] }); set((state) => ({ readNotificationIds: state.readNotificationIds.includes(id) ? state.readNotificationIds : [...state.readNotificationIds, id] })) },
  markAllNotificationsRead: () => {
    const state = get()
    const ids = buildNotifications({ requests: state.requests, orders: state.orders, reservations: state.reservations, waitlist: state.waitlist, readIds: state.readNotificationIds }).map((note) => note.id)
    if (ids.length) persistQuietly('/notifications/read', 'POST', { ids })
    set({ readNotificationIds: ids })
  },
  setServicePeriod: (servicePeriod) => { persistQuietly('/settings/service-period', 'PATCH', { servicePeriod }); set({ servicePeriod }) },
  toggleMenu: (id) => { const item = get().menu.find((candidate) => candidate.id === id); if (item) persistQuietly(`/menu/${encodeURIComponent(id)}/availability`, 'PATCH', { available: !item.available }); set((state) => ({ menu: state.menu.map((candidate) => candidate.id === id ? { ...candidate, available: !candidate.available } : candidate) })) },
  addMenuItem: (input) => { set((state) => ({
    menu: [...state.menu, { ...input, id: input.id || generatedId('custom'), name: input.name.trim(), description: input.description || '', available: true }],
  })) },
  requestHelp: (tableId, publicDemo = false) => { persistQuietly(publicDemo ? '/demo/requests' : '/requests', 'POST', publicDemo ? { tableId } : { tableId, kind: 'Guest assistance' }, { refreshWorkspace: !publicDemo }); set((state) => ({ requests: [{ id: generatedId('REQ'), tableId, kind: 'Guest assistance', status: 'open' as const, createdAt: Date.now() }, ...state.requests] })) },
  setScenario: (scenario) => {
    flashRefresh(set)
    const base = freshFloor()
    let { tables, orders, requests, reservations, waitlist, readNotificationIds } = base
    if (scenario === 'quiet') {
      tables = tables.map((table) => [1, 2, 8].includes(Number(table.id.slice(1))) ? table : { ...table, status: 'available', guests: 0, total: 0, server: '—' })
      orders = orders.slice(0, 2)
      requests = []
      reservations = []
      waitlist = []
      readNotificationIds = []
    }
    if (scenario === 'busy') {
      tables = tables.map((table) => table.status === 'available' ? { ...table, status: 'occupied', guests: Math.max(table.seats, 2), total: 980, since: Date.now() - 18 * 60_000, server: 'Marco' } : table)
      orders = [...orders, ...['T13', 'T14', 'T15', 'T16'].map((tableId, index): RestaurantOrder => ({
        id: `ORD-${1054 + index}`, tableId, status: index < 2 ? 'new' : 'preparing', items: [{ name: 'Charred paneer', qty: 1, price: 360 }], createdAt: Date.now() - (index + 2) * 60_000,
        server: 'Marco', source: 'counter', fulfillment: 'dineIn', paymentStatus: 'unpaid', payments: [], discountAmount: 0,
      }))]
    }
    set({ scenario, tables, orders, requests, reservations, waitlist, readNotificationIds })
  },
  setLocale: (locale) => set({ locale }),
  reset: () => { flashRefresh(set); set({ ...freshFloor(), menu: copy(menuItems), scenario: 'standard', servicePeriod: 'dinner' }) },
}))

export const orderTotal = (order: RestaurantOrder) => Math.max(0, order.items.reduce((sum, item) => sum + lineTotal(item), 0) - order.discountAmount)
export const orderBalance = (order: RestaurantOrder) => dueForOrder(order)
export const tableBalance = (orders: RestaurantOrder[], tableId: string) => orders.filter((order) => order.tableId === tableId && order.status !== 'cancelled').reduce((sum, order) => sum + orderBalance(order), 0)
export const lineBalance = (order: RestaurantOrder, itemIndex: number) => Math.max(0, linePayable(order, itemIndex) - amountPaid(order, itemIndex))
