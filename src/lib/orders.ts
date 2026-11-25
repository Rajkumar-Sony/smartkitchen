import type { OrderStatus } from '../types'

export const isOpenOrderStatus = (status: OrderStatus) => status !== 'served' && status !== 'pickedUp' && status !== 'cancelled'
