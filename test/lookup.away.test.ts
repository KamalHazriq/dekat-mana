import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'

/** With a sheet, a name near home is enough for a search, unless the search names a town far away. */
const KL = { lat: 3.14, lng: 101.69 }
afterEach(() => vi.unstubAllGlobals())
it('asks the sheet about a town far away, and not about a shop near home', async () => {
  const asked: string[] = []
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.startsWith('./places/')) return new Response(readFileSync(`public/${url.slice(2)}`, 'utf8'))
    if (url.includes('example')) asked.push(JSON.parse(String(init?.body)).query)
    return new Response(JSON.stringify({ ok: true, data: [{ name: 'Gerai Contoh', lat: 5.42, lng: 100.33, address: '', placeId: 'x', area: '', city: '', exact: true }] }))
  })
  const { bridge } = await import('../src/data/bridge')
  const b = bridge({ url: 'https://example.test/exec', key: 't', owner: 'Aina' })
  await b.lookup!('nasi lemak', KL)
  expect(asked).toEqual([])
  const got = await b.lookup!('nasi kandar penang', KL)
  expect(asked).toEqual(['nasi kandar penang'])
  expect(got.some((c) => c.lat > 5)).toBe(true)
})
