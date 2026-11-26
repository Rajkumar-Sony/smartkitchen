export const SERVICE_RATE = 0.1
export const GST_RATE = 0.05

export function quoteCheck(subtotal: number) {
  const normalizedSubtotal = Math.max(0, subtotal)
  const service = Math.round(normalizedSubtotal * SERVICE_RATE)
  const gst = Math.round(normalizedSubtotal * GST_RATE)
  return { subtotal: normalizedSubtotal, service, gst, total: normalizedSubtotal + service + gst }
}
