import { afterEach, expect, it, vi } from 'vitest'
import { signOf } from '../src/lib/hours'
import { busyAt, inTraffic } from '../src/lib/traffic'
import { dayKey, soon, there } from '../src/lib/visits'

const home = process.env.TZ
afterEach(() => {
  process.env.TZ = home
  vi.useRealTimers()
})

// Tuesday 29 December 2026, 6:30 pm in Malaysia: a full road, and a place that closes at 10.
const EVENING = new Date('2026-12-29T18:30:00+08:00')
for (const zone of ['Asia/Kuala_Lumpur', 'Europe/London', 'America/Los_Angeles', 'Pacific/Auckland']) {
  it(`goes by the clock in Malaysia when the phone is set to ${zone}`, () => {
    process.env.TZ = zone
    vi.useFakeTimers({ now: EVENING, toFake: ['Date'] })
    expect(new Date().getTimezoneOffset()).toBe({ 'Asia/Kuala_Lumpur': -480, 'Europe/London': 0, 'America/Los_Angeles': 480, 'Pacific/Auckland': -780 }[zone])
    expect(signOf('Mo-Su 10:00-22:00')?.text).toBe('Open until 10 pm')
    expect(signOf('Tu off; We-Mo 10:00-22:00')?.text).toBe('Closed, opens 10 am tomorrow')
    expect(busyAt(there())).toBe(1)
    expect(inTraffic(600)).toBe(1380)
    expect(soon().slice(0, 2).map((d) => d.day)).toEqual(['2026-12-29', '2026-12-30'])
    // Past midnight there, it is the next day already.
    expect(dayKey(there(new Date('2026-12-29T16:05:00Z')))).toBe('2026-12-30')
  })
}
