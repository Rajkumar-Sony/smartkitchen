import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)) }
export const money = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount)
export const elapsed = (time: number) => `${Math.max(1, Math.floor((Date.now() - time) / 60_000))}m`
export const elapsedLong = (time: number) => {
  const mins = Math.max(0, Math.floor((Date.now() - time) / 60_000))
  const hours = Math.floor(mins / 60)
  if (hours <= 0) return `${Math.max(1, mins)}m`
  return `${hours}h ${mins % 60}m`
}
export const tableNumber = (id: string) => {
  const raw = id.replace(/^T/i, '')
  return /^\d+$/.test(raw) ? String(Number(raw)) : raw
}
