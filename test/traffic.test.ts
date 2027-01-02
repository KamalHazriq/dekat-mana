import { describe, expect, it } from 'vitest'
import { busyAt, inTraffic, paceOf } from '../src/lib/traffic'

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

describe('usual traffic in the rest of the country', () => {
  const KL = { lat: 3.14, lng: 101.69 }, PENANG = { lat: 5.41, lng: 100.33 }, KUANTAN = { lat: 3.81, lng: 103.33 }, KOTA_BHARU = { lat: 6.12, lng: 102.24 }, GERIK = { lat: 5.43, lng: 101.13 }
  const at = (p: { lat: number; lng: number }, when: Date) => Math.round(inTraffic(600, when, paceOf(p)) / 60)
  it('stays as it was all over the Klang Valley, and on the way in and out of it', () => {
    for (const p of [KL, { lat: 2.61, lng: 101.21 }, { lat: 3.74, lng: 102.04 }, { lat: 2.72, lng: 101.94 }]) expect(paceOf(p)).toEqual({ share: 1 })
    expect(paceOf(GERIK, KL).share).toBe(1)
    for (let h = 0; h < 168; h++) expect(inTraffic(900, on(0, h), paceOf(KL))).toBe(inTraffic(900, on(0, h)))
  })
  it('is milder in other towns, and little where there is no town', () => {
    const six = on(1, 18, 30)
    const all = [KL, PENANG, KUANTAN, GERIK].map((p) => at(p, six))
    expect(all).toEqual([23, 22, 17, 14])
    expect(at(GERIK, on(1, 3))).toBe(at(KL, on(1, 3)))
  })
  it('knows which towns have their weekend on Friday and Saturday', () => {
    const busy = (day: number, hour: number) => busyAt(on(day, hour), paceOf(KOTA_BHARU))
    expect(busy(6, 8)).toBeCloseTo(busy(0, 8), 5)
    expect(busy(6, 8)).toBeGreaterThan(busy(4, 8) + 0.2)
    expect(busyAt(on(6, 8), paceOf(PENANG))).toBeLessThan(0.1)
  })
  it('has no edge where the minutes jump', () => {
    for (const [a, b] of [[KL, GERIK], [PENANG, KOTA_BHARU], [{ lat: 2.7, lng: 101.9 }, { lat: 1.5, lng: 103.7 }]]) {
      let last = paceOf(a).share
      for (let i = 1; i <= 2000; i++) {
        const now = paceOf({ lat: a.lat + ((b.lat - a.lat) * i) / 2000, lng: a.lng + ((b.lng - a.lng) * i) / 2000 }).share
        expect(Math.abs(now - last)).toBeLessThan(0.05)
        expect(now).toBeGreaterThanOrEqual(0.2)
        last = now
      }
    }
  })
})
