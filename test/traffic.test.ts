import { describe, expect, it } from 'vitest'
import { busyAt, inTraffic } from '../src/lib/traffic'

/** 28 December 2026 is a Monday. */
const on = (day: number, hour: number, min = 0) => new Date(2026, 11, 28 + day, hour, min)
const minutes = (clear: number, when: Date) => Math.round(inTraffic(clear * 60, when) / 60)

describe('usual traffic', () => {
  it('is worst on a weekday evening, and gone at night', () => {
    expect(busyAt(on(1, 18, 30))).toBeCloseTo(1, 1)
    expect(busyAt(on(1, 8, 30))).toBeCloseTo(0.75, 1)
    expect(busyAt(on(1, 4))).toBeLessThan(0.08)
    expect(busyAt(on(6, 8))).toBeLessThan(0.1)
    expect(busyAt(on(1, 18, 30))).toBeGreaterThan(busyAt(on(5, 18, 30)))
  })
  it('has a figure for every minute of the week, with no jumps', () => {
    let last = busyAt(on(-1, 23, 59))
    for (let m = 0; m < 7 * 24 * 60; m++) {
      const b = busyAt(new Date(on(0, 0).getTime() + m * 60_000))
      expect(b).toBeGreaterThanOrEqual(0)
      expect(b).toBeLessThanOrEqual(1.05)
      expect(Math.abs(b - last)).toBeLessThan(0.12)
      last = b
    }
  })
  it('makes ten clear minutes about fifteen on a Monday morning, and about double at six', () => {
    expect(minutes(10, on(0, 10, 50))).toBe(16)
    expect(minutes(10, on(0, 18))).toBeGreaterThanOrEqual(20)
    expect(minutes(10, on(1, 3))).toBe(12)
  })
  it('counts the jam once on a long way, and never makes a longer road quicker', () => {
    expect(minutes(180, on(0, 18, 30))).toBeLessThan(180 + 45)
    const all = [1, 3, 9, 10, 11, 39, 40, 41, 200].map((m) => inTraffic(m * 60, on(0, 18, 30)))
    expect([...all].sort((a, b) => a - b)).toEqual(all)
  })
})
