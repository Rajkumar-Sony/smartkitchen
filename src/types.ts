export type OrderStatus = 'awaitingPayment' | 'new' | 'preparing' | 'ready' | 'served' | 'pickedUp' | 'cancelled'
export type TableStatus = 'occupied' | 'available' | 'reserved'
export type OrderSource = 'counter' | 'kiosk' | 'qr'
export type Fulfillment = 'dineIn' | 'takeaway'
export type PaymentMethod = 'upi' | 'card' | 'cash'
export type PaymentStatus = 'unpaid' | 'partiallyPaid' | 'paid'
export type PaymentOutcome = 'approved' | 'declined'
export type PaymentAllocation = { orderId: string; itemIndex: number; amount: number }
export type PaymentRecord = { id: string; method: PaymentMethod; amount: number; tip: number; outcome: PaymentOutcome; createdAt: number; allocations: PaymentAllocation[] }
export type OrderItem = { name: string; qty: number; price: number; note?: string; modifiers?: string[] }
export type RestaurantOrder = {
  id: string; tableId: string; status: OrderStatus; items: OrderItem[]; createdAt: number; server: string
  source: OrderSource; fulfillment: Fulfillment; paymentStatus: PaymentStatus; payments: PaymentRecord[]; discountAmount: number
}
export type ServicePeriod = 'lunch' | 'dinner' | 'late'
export type TableShape = 'square' | 'rect' | 'round'
export type ReservationStatus = 'booked' | 'seated' | 'left'
export type WaitStatus = 'waiting' | 'called' | 'seated' | 'left'
export type RestaurantTable = {
  id: string; seats: number; status: TableStatus; guests: number; server: string; since: number; total: number
  shape: TableShape; row: number; column: number
}
export type Reservation = { id: string; name: string; party: number; time: string; tableId?: string; status: ReservationStatus }
export type WaitlistEntry = { id: string; name: string; party: number; quotedMinutes: number; status: WaitStatus; createdAt: number }
export type StaffNote = { id: string; title: string; body: string; href: string; createdAt: number; read: boolean }
export type MenuItem = { id: string; name: string; category: string; description: string; price: number; available: boolean; tag?: string; portion?: string; spiceLevel?: 'Mild' | 'Medium' | 'Hot'; allergens?: string[]; modifierOptions?: string[]; dietaryTags?: string[]; photoUrl?: string }
export type AddOrderOptions = { source?: OrderSource; fulfillment?: Fulfillment; status?: OrderStatus; paymentStatus?: PaymentStatus; discountAmount?: number; publicDemo?: boolean }
