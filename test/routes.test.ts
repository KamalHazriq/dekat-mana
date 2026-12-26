import { afterEach, describe, expect, it, vi } from 'vitest'

const home = { lat: 3.07, lng: 101.6 }
const cafe = { lat: 3.09, lng: 101.62 }

afterEach(() => {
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
    expect(knownDrive(home, cafe)).toEqual({ seconds: 600, metres: 4000 })
    await fetchDrives({ ...home, lat: 3.071 }, [cafe])
    expect(calls).toHaveLength(1)
    const on = { ...home, lat: 3.076 }
    expect(knownDrive(on, cafe)?.seconds).toBe(600)
    await fetchDrives(on, [cafe])
    expect(calls).toHaveLength(2)
    expect(knownDrive({ ...home, lat: 3.2 }, cafe)).toBeUndefined()
  })
  it('sends a rounded position, and drops a road shorter than a straight line', async () => {
    const { calls, fetchDrives, knownDrive } = await fresh(60, 100)
    await fetchDrives({ lat: 3.0712345, lng: 101.6054321 }, [cafe])
    expect(calls[0]).toContain('/101.605,3.071;')
    expect(knownDrive(home, cafe)).toBeUndefined()
  })
  it('guesses more minutes for a longer trip, always', async () => {
    const { guessMinutes } = await fresh()
    const m = [900, 5000, 14_999, 15_001, 80_000].map(guessMinutes)
    expect([...m].sort((a, b) => a - b)).toEqual(m)
  })
})
