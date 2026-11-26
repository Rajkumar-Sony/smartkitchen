import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initialOrders, initialTables } from '../data/demo'
import { orderBalance, tableBalance, useRestaurant } from './restaurant-store'

beforeEach(() => {
  vi.stubGlobal('window', {
    clearTimeout: vi.fn(),
    setTimeout: (callback: () => void) => {
      callback()
      return 1
    },
  })
  useRestaurant.getState().reset()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('restaurant order state', () => {
  it('creates a unique order and updates its table total', () => {
    const addOrder = useRestaurant.getState().addOrder
    const firstId = addOrder('T15', [{ name: 'Charred paneer', qty: 2, price: 360 }])
    const secondId = addOrder('T15', [{ name: 'Masala chai', qty: 1, price: 120 }])
    const state = useRestaurant.getState()

    expect(firstId).toBe('ORD-1054')
    expect(secondId).toBe('ORD-1055')
    expect(state.tables.find((table) => table.id === 'T15')).toMatchObject({ status: 'occupied', total: 840 })
    expect(state.orders.find((order) => order.id === firstId)).toMatchObject({ status: 'new', fulfillment: 'dineIn', paymentStatus: 'unpaid' })
  })

  it('advances kitchen orders and marks takeaway orders picked up', () => {
    const orderId = useRestaurant.getState().addOrder('TAKEAWAY', [{ name: 'Masala chai', qty: 1, price: 120 }], { fulfillment: 'takeaway' })
    const { advanceOrder, markPickedUp } = useRestaurant.getState()

    advanceOrder(orderId)
    expect(useRestaurant.getState().orders.find((order) => order.id === orderId)?.status).toBe('preparing')
    advanceOrder(orderId)
    expect(useRestaurant.getState().orders.find((order) => order.id === orderId)?.status).toBe('ready')
    markPickedUp(orderId)
    expect(useRestaurant.getState().orders.find((order) => order.id === orderId)?.status).toBe('pickedUp')
  })

  it('keeps discount rounding balanced and caps approved payments at the amount due', () => {
    const orderId = useRestaurant.getState().addOrder('T15', [
      { name: 'First item', qty: 1, price: 100 },
      { name: 'Second item', qty: 1, price: 100 },
    ], { discountAmount: 1 })
    const pay = useRestaurant.getState().recordDemoPayment

    pay({ tableId: 'T15', orderId, amount: 50, method: 'card', outcome: 'approved', allocations: [{ orderId, itemIndex: 0, amount: 50 }] })
    let order = useRestaurant.getState().orders.find((candidate) => candidate.id === orderId)!
    expect(order.paymentStatus).toBe('partiallyPaid')
    expect(orderBalance(order)).toBe(149)

    pay({ tableId: 'T15', orderId, amount: 1_000, method: 'upi', outcome: 'approved' })
    order = useRestaurant.getState().orders.find((candidate) => candidate.id === orderId)!
    expect(order.paymentStatus).toBe('paid')
    expect(orderBalance(order)).toBe(0)
    expect(order.payments.filter((payment) => payment.outcome === 'approved').reduce((sum, payment) => sum + payment.amount, 0)).toBe(199)
    expect(useRestaurant.getState().tables.find((table) => table.id === 'T15')?.total).toBe(0)
  })

  it('records a declined payment without reducing the balance', () => {
    const before = tableBalance(useRestaurant.getState().orders, 'T01')
    const order = useRestaurant.getState().orders.find((candidate) => candidate.tableId === 'T01')!

    useRestaurant.getState().recordDemoPayment({ tableId: 'T01', amount: 100, method: 'upi', outcome: 'declined' })

    const updated = useRestaurant.getState().orders.find((candidate) => candidate.id === order.id)!
    expect(tableBalance(useRestaurant.getState().orders, 'T01')).toBe(before)
    expect(updated.payments.at(-1)?.outcome).toBe('declined')
    expect(updated.paymentStatus).toBe('unpaid')
  })

  it('moves an open check to an available table and frees the source', () => {
    const before = useRestaurant.getState().tables.find((table) => table.id === 'T01')!.total

    useRestaurant.getState().transferCheck('T01', 'T15')

    const state = useRestaurant.getState()
    expect(state.orders.find((order) => order.id === 'ORD-1048')?.tableId).toBe('T15')
    expect(state.tables.find((table) => table.id === 'T01')).toMatchObject({ status: 'available', total: 0 })
    expect(state.tables.find((table) => table.id === 'T15')).toMatchObject({ status: 'occupied', total: before })
  })

  it('seats a booked reservation and a called waitlist party', () => {
    const { seatReservation, addToWaitlist, setWaitStatus } = useRestaurant.getState()

    seatReservation('RSV-01', 'T12')
    expect(useRestaurant.getState().reservations.find((item) => item.id === 'RSV-01')?.status).toBe('seated')
    expect(useRestaurant.getState().tables.find((table) => table.id === 'T12')).toMatchObject({ status: 'occupied', guests: 4 })

    addToWaitlist('  Mira Patel  ', 2)
    const party = useRestaurant.getState().waitlist.find((item) => item.name === 'Mira Patel')!
    setWaitStatus(party.id, 'called')
    setWaitStatus(party.id, 'seated', 'T15')
    expect(useRestaurant.getState().waitlist.find((item) => item.id === party.id)?.status).toBe('seated')
    expect(useRestaurant.getState().tables.find((table) => table.id === 'T15')).toMatchObject({ status: 'occupied', guests: 2 })
  })

  it('keeps same-millisecond generated IDs unique across state records', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    const { addToWaitlist, addMenuItem, requestHelp, recordDemoPayment } = useRestaurant.getState()

    addToWaitlist('Mira', 2)
    addToWaitlist('Ravi', 3)
    addMenuItem({ name: 'Special one', price: 100, category: 'Mains' })
    addMenuItem({ name: 'Special two', price: 100, category: 'Mains' })
    requestHelp('T01')
    requestHelp('T01')
    recordDemoPayment({ tableId: 'T01', amount: 1, method: 'upi', outcome: 'declined' })
    recordDemoPayment({ tableId: 'T01', amount: 1, method: 'upi', outcome: 'declined' })

    const state = useRestaurant.getState()
    const pairs = [
      state.waitlist.slice(0, 2).map((entry) => entry.id),
      state.menu.slice(-2).map((item) => item.id),
      state.requests.slice(0, 2).map((request) => request.id),
      state.orders.find((order) => order.id === 'ORD-1048')!.payments.map((payment) => payment.id),
    ]
    for (const ids of pairs) expect(new Set(ids).size).toBe(ids.length)
  })

  it('toggles menu availability and adds an item', () => {
    const { toggleMenu, addMenuItem } = useRestaurant.getState()
    toggleMenu('cake')
    addMenuItem({ name: '  Daily special  ', price: 250, category: 'Mains' })

    expect(useRestaurant.getState().menu.find((item) => item.id === 'cake')?.available).toBe(true)
    expect(useRestaurant.getState().menu.at(-1)).toMatchObject({ name: 'Daily special', price: 250, category: 'Mains', available: true })
  })

  it('keeps notification reads idempotent and reset restores the seeded service', () => {
    const id = useRestaurant.getState().readNotificationIds[0]
    useRestaurant.getState().markNotificationRead(id)
    useRestaurant.getState().markNotificationRead(id)
    expect(useRestaurant.getState().readNotificationIds.filter((candidate) => candidate === id)).toHaveLength(1)

    useRestaurant.getState().setScenario('busy')
    expect(useRestaurant.getState().scenario).toBe('busy')
    useRestaurant.getState().reset()
    expect(useRestaurant.getState().scenario).toBe('standard')
    expect(useRestaurant.getState().servicePeriod).toBe('dinner')
    expect(useRestaurant.getState().orders).toEqual(initialOrders)
    expect(useRestaurant.getState().tables).toEqual(initialTables)
  })
})
