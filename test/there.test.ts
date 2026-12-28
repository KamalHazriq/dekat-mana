import { afterEach, expect, it, vi } from 'vitest'
import { walkThrough } from '../src/lib/dayout'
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

it('adds minutes by that clock too, in the night the phone’s own clock is changed', () => {
  process.env.TZ = 'America/New_York'
  // There the clock jumps from 2 to 3 am on 14 March 2027, and falls back from 2 to 1 am on 7 November. In Malaysia it does not.
  for (const day of ['2027-03-14', '2027-11-07']) {
    vi.useFakeTimers({ now: new Date(`${day}T00:30:00+08:00`), toFake: ['Date'] })
    expect(signOf('Mo-Su 18:00-04:00')?.text).toBe('Open until 4 am')
    const [first, second] = walkThrough([0, 1], () => 30, [180, 60], there(), () => null)
    expect([first.arrive, first.leave, second.arrive].map((d) => `${d.getHours()}:${d.getMinutes()}`)).toEqual(['1:0', '4:0', '4:30'])
  }
})
