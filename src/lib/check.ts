export const SERVICE_RATE = 0.1
export const GST_RATE = 0.05

export function quoteCheck(subtotal: number) {
  const service = Math.round(Math.max(0, subtotal) * SERVICE_RATE)
  const gst = Math.round(Math.max(0, subtotal) * GST_RATE)
  return { subtotal, service, gst, total: Math.max(0, subtotal) + service + gst }
}
