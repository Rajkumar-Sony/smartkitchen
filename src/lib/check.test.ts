import { describe, expect, it } from 'vitest'
import { quoteCheck } from './check'

describe('quoteCheck', () => {
  it('adds rounded service charge and GST to a positive subtotal', () => {
    expect(quoteCheck(1_000)).toEqual({ subtotal: 1_000, service: 100, gst: 50, total: 1_150 })
  })

  it('returns a zero quote for zero or negative input', () => {
    expect(quoteCheck(0)).toEqual({ subtotal: 0, service: 0, gst: 0, total: 0 })
    expect(quoteCheck(-100)).toEqual({ subtotal: 0, service: 0, gst: 0, total: 0 })
  })
})
