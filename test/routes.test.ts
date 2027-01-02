import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inTraffic } from '../src/lib/traffic'
import { there } from '../src/lib/visits'

const home = { lat: 3.07, lng: 101.6 }
const cafe = { lat: 3.09, lng: 101.62 }

/** A Tuesday evening. */
// The road fills by the clock in Malaysia, wherever this runs.
const then = new Date('2026-12-29T18:30:00+08:00')
beforeEach(() => void vi.useFakeTimers({ now: then, toFake: ['Date'] }))
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetModules()
})
async function fresh(seconds = 600, metres = 4000) {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url)
    return { ok: true, json: async () => ({ durations: [[0, seconds]], distances: [[0, metres]] }) }
  })
  return { calls, ...(await import('../src/data/routes')) }
}

describe('driving times', () => {
  it('stand while you move a little, and are asked for again further on', async () => {
    const { calls, fetchDrives, knownDrive } = await fresh()
    expect(knownDrive(home, cafe)).toBeUndefined()
    await fetchDrives(home, [cafe])
    expect(knownDrive(home, cafe)).toEqual({ seconds: inTraffic(600, there(then)), clear: 600, metres: 4000 })
    await fetchDrives({ ...home, lat: 3.071 }, [cafe])
    expect(calls).toHaveLength(1)
    const on = { ...home, lat: 3.076 }
    expect(knownDrive(on, cafe)?.clear).toBe(600)
    await fetchDrives(on, [cafe])
    expect(calls).toHaveLength(2)
    expect(knownDrive({ ...home, lat: 3.2 }, cafe)).toBeUndefined()
  })
  it('take longer at half past six than at night, from the same answer', async () => {
    const { calls, fetchDrives, knownDrive } = await fresh()
    await fetchDrives(home, [cafe])
    const evening = knownDrive(home, cafe)!.seconds
    vi.setSystemTime(new Date('2026-12-30T03:00:00+08:00'))
    expect(knownDrive(home, cafe)!.seconds).toBeLessThan(evening * 0.7)
    expect(calls).toHaveLength(1)
  })
  it('sends a rounded position, and drops a road shorter than a straight line', async () => {
    const { calls, fetchDrives, knownDrive } = await fresh(60, 100)
    await fetchDrives({ lat: 3.0712345, lng: 101.6054321 }, [cafe])
    expect(calls[0]).toContain('/101.605,3.071;')
    expect(knownDrive(home, cafe)).toBeUndefined()
  })
  it('does not ask again about a place no road leads to', async () => {
    const { calls, fetchDrives, hasNoRoad } = await fresh(60, 100)
    await fetchDrives(home, [cafe])
    expect(hasNoRoad(home, cafe)).toBe(true)
    await fetchDrives(home, [cafe])
    expect(calls).toHaveLength(1)
  })
  it('does not write places off when the answer holds no table', async () => {
    const { fetchDrives, hasNoRoad, wantsDrive } = await fresh()
    vi.stubGlobal('fetch', async () => new Response('{"code":"Ok"}'))
    await expect(fetchDrives(home, [cafe])).rejects.toThrow()
    expect(hasNoRoad(home, cafe)).toBe(false)
    expect(wantsDrive(home, cafe)).toBe(true)
  })
  it('of a day out say which of them are guesses', async () => {
    const { fetchTable } = await fresh()
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ durations: [[0, 600], [null, 0]] })))
    const some = await fetchTable([home, cafe])
    expect([some.minutes[0][1], some.guessed[0][1], some.guessed[1][0]]).toEqual([10, false, true])
    expect([some.cut[0][1], some.cut[1][0], some.cut[0][0]]).toEqual([false, true, false])
    vi.stubGlobal('fetch', async () => { throw new Error('no signal') })
    const none = await fetchTable([home, cafe])
    expect([none.guessed[0][1], none.cut[0][1]]).toEqual([true, false])
  })
  it('guesses more minutes for a longer trip, always', async () => {
    const { guessMinutes } = await fresh()
    const m = [900, 5000, 14_999, 15_001, 80_000].map(guessMinutes)
    expect([...m].sort((a, b) => a - b)).toEqual(m)
  })
})
