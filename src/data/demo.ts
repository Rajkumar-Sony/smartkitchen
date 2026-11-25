import type { MenuItem, Reservation, RestaurantOrder, RestaurantTable, TableShape, TableStatus, WaitlistEntry } from '../types'

const now = Date.now()
const servers = ['Asha', 'Marco', 'Sam']

const drafts: Array<{ seats: number; shape: TableShape; row: number; column: number; status: TableStatus; guests?: number }> = [
  { seats: 2, shape: 'square', row: 1, column: 2, status: 'occupied', guests: 2 },
  { seats: 2, shape: 'square', row: 1, column: 4, status: 'occupied', guests: 2 },
  { seats: 2, shape: 'square', row: 1, column: 7, status: 'occupied', guests: 2 },
  { seats: 2, shape: 'square', row: 1, column: 9, status: 'occupied', guests: 2 },
  { seats: 4, shape: 'rect', row: 2, column: 1, status: 'occupied', guests: 4 },
  { seats: 4, shape: 'rect', row: 2, column: 3, status: 'occupied', guests: 4 },
  { seats: 4, shape: 'rect', row: 2, column: 8, status: 'occupied', guests: 4 },
  { seats: 4, shape: 'rect', row: 2, column: 6, status: 'occupied', guests: 4 },
  { seats: 4, shape: 'rect', row: 2, column: 10, status: 'occupied', guests: 4 },
  { seats: 6, shape: 'round', row: 3, column: 2, status: 'occupied', guests: 6 },
  { seats: 6, shape: 'round', row: 3, column: 4, status: 'occupied', guests: 6 },
  { seats: 4, shape: 'round', row: 3, column: 6, status: 'reserved' },
  { seats: 6, shape: 'round', row: 3, column: 8, status: 'occupied', guests: 6 },
  { seats: 6, shape: 'round', row: 3, column: 10, status: 'occupied', guests: 5 },
  { seats: 4, shape: 'rect', row: 4, column: 1, status: 'available' },
  { seats: 4, shape: 'rect', row: 4, column: 3, status: 'reserved' },
  { seats: 4, shape: 'rect', row: 4, column: 6, status: 'available' },
  { seats: 4, shape: 'rect', row: 4, column: 8, status: 'available' },
  { seats: 4, shape: 'rect', row: 4, column: 10, status: 'available' },
]

export const initialTables: RestaurantTable[] = drafts.map((draft, index) => {
  const n = index + 1
  const occupied = draft.status === 'occupied'
  return {
    id: `T${String(n).padStart(2, '0')}`,
    seats: draft.seats,
    status: draft.status,
    guests: occupied ? draft.guests ?? 2 : 0,
    server: occupied ? (n === 8 ? 'Asha' : servers[n % 3]) : '—',
    since: occupied ? now - (n === 8 ? 72 : n === 7 ? 48 : 12 + n * 3) * 60_000 : now,
    total: occupied ? 480 + n * 120 : 0,
    shape: draft.shape,
    row: draft.row,
    column: draft.column,
  }
})

const items = (list: Array<[string, number, number]>) => list.map(([name, qty, price]) => ({ name, qty, price }))
const order = (id: string, tableId: string, status: RestaurantOrder['status'], list: Array<[string, number, number]>, minutes: number, server: string): RestaurantOrder => ({
  id, tableId, status, items: items(list), createdAt: now - minutes * 60_000, server, source: 'counter', fulfillment: tableId === 'TAKEAWAY' ? 'takeaway' : 'dineIn', paymentStatus: 'unpaid', payments: [], discountAmount: 0,
})

export const initialOrders: RestaurantOrder[] = [
  order('ORD-1048', 'T01', 'preparing', [['Charred paneer', 1, 360], ['House salad', 1, 280]], 17, 'Marco'),
  order('ORD-1049', 'T02', 'new', [['Truffle mushroom pasta', 1, 420], ['House salad', 1, 280]], 3, 'Asha'),
  order('ORD-1050', 'T04', 'preparing', [['Charred paneer', 2, 360]], 9, 'Sam'),
  order('ORD-1051', 'T07', 'preparing', [['Truffle mushroom pasta', 2, 420], ['House salad', 1, 280]], 48, 'Asha'),
  order('ORD-1052', 'T08', 'preparing', [['Truffle mushroom pasta', 1, 420], ['Charred paneer', 2, 360], ['House salad', 1, 280], ['Masala chai', 2, 120]], 72, 'Asha'),
  order('ORD-1053', 'T11', 'new', [['House salad', 2, 280]], 2, 'Marco'),
]

export const initialRequests = [
  { id: 'REQ-01', tableId: 'T02', kind: 'Water refill', status: 'open' as const, createdAt: now - 4 * 60_000 },
  { id: 'REQ-02', tableId: 'T08', kind: 'Need assistance', status: 'open' as const, createdAt: now - 1 * 60_000 },
]

export const initialReservations: Reservation[] = [
  { id: 'RSV-01', name: 'Meera Shah', party: 4, time: '7:30 PM', tableId: 'T12', status: 'booked' },
  { id: 'RSV-02', name: 'Kabir Menon', party: 2, time: '8:00 PM', tableId: 'T16', status: 'booked' },
  { id: 'RSV-03', name: 'Anika Rao', party: 6, time: '8:45 PM', status: 'booked' },
]

export const initialWaitlist: WaitlistEntry[] = [
  { id: 'WL-01', name: 'Dev Patel', party: 3, quotedMinutes: 15, status: 'waiting', createdAt: now - 12 * 60_000 },
  { id: 'WL-02', name: 'Sara Iqbal', party: 2, quotedMinutes: 25, status: 'waiting', createdAt: now - 6 * 60_000 },
  { id: 'WL-03', name: 'Jon Lee', party: 4, quotedMinutes: 35, status: 'called', createdAt: now - 20 * 60_000 },
]

export const initialReadNotificationIds = ['help-REQ-01', 'late-ORD-1051', 'reservation-RSV-02', 'reservation-RSV-03', 'wait-WL-02', 'wait-WL-03']

export const menuItems: MenuItem[] = [
  { id: 'pasta', name: 'Truffle mushroom pasta', category: 'Mains', description: 'Wild mushrooms, parmesan cream, fresh herbs', price: 420, available: true, tag: 'Bestseller', portion: 'One bowl', spiceLevel: 'Mild', modifierOptions: ['No parmesan', 'Extra herbs', 'Sauce on the side'] },
  { id: 'paneer', name: 'Charred paneer', category: 'Mains', description: 'Tandoor paneer, green chutney, pickled onion', price: 360, available: true, portion: '6 pieces', spiceLevel: 'Medium', modifierOptions: ['Mild spice', 'Extra chutney', 'No onion'] },
  { id: 'salad', name: 'House salad', category: 'Small plates', description: 'Seasonal greens, citrus dressing, toasted seeds', price: 280, available: true, tag: 'Vegan', portion: 'One bowl', spiceLevel: 'Mild', modifierOptions: ['Dressing on the side', 'No seeds'] },
  { id: 'soup', name: 'Roasted tomato soup', category: 'Small plates', description: 'Slow-roasted tomato, basil oil, sourdough', price: 240, available: true, portion: 'One cup', spiceLevel: 'Mild', modifierOptions: ['No sourdough', 'Extra basil oil'] },
  { id: 'cake', name: 'Basque cheesecake', category: 'Desserts', description: 'Burnt honey crust, vanilla bean cream', price: 320, available: false, portion: 'One slice', modifierOptions: ['Add berry compote'] },
  { id: 'chai', name: 'Masala chai', category: 'Drinks', description: 'Assam tea, warming spice, steamed milk', price: 120, available: true, tag: 'Popular', portion: '250 ml', spiceLevel: 'Mild', modifierOptions: ['Less sugar', 'No sugar'] },
  { id: 'lemonade', name: 'House lemonade', category: 'Drinks', description: 'Fresh lemon, mint, a little sparkle', price: 180, available: true, portion: '300 ml', modifierOptions: ['Less sweet', 'No ice'] },
  { id: 'espresso', name: 'Double espresso', category: 'Drinks', description: 'Two shots, rich and balanced', price: 160, available: true, portion: 'Double shot', modifierOptions: ['Single shot'] },
]
