import { describe, expect, it } from 'vitest'
import type { Place } from '../src/lib/places'
import { sharing } from '../src/map/spots'

const at = (id: string, lat: number | null, lng: number | null) => ({ ids: [id], name: id, lat, lng }) as unknown as Place
const names = (all: Place[] | undefined) => all?.map((p) => p.ids[0]).sort()

describe('places on one spot', () => {
  it('are found together, two or three of them', () => {
    const s = sharing([at('a', 3.0755, 101.6055), at('b', 3.0755, 101.6055), at('c', 3.0712, 101.609), at('d', 3.0712, 101.609), at('e', 3.0712, 101.609), at('f', 3.0761, 101.6095)])
    expect(names(s.get('a'))).toEqual(['a', 'b'])
    expect(names(s.get('e'))).toEqual(['c', 'd', 'e'])
    expect(s.has('f')).toBe(false)
  })
  it('are found over the edge of a square, and not next door', () => {
    // A metre and a half apart on both sides of a line, and eleven metres apart.
    const s = sharing([at('a', 3.07549999, 101.6055), at('b', 3.07551, 101.6055), at('c', 3.0756, 101.6055)])
    expect(names(s.get('a'))).toEqual(['a', 'b'])
    expect(s.has('c')).toBe(false)
  })
  it('are each counted once, wherever they stand', () => {
    // A coordinate with four decimals lies on the line between two squares, where adding a ten-thousandth can round either way.
    for (let i = 0; i < 4000; i++) {
      const [lat, lng] = [Number((3 + i / 1e4).toFixed(4)), Number((101 + (i * 7) / 1e4).toFixed(4))]
      expect(sharing([at('a', lat, lng)]).size, `${lat}, ${lng}`).toBe(0)
      expect(names(sharing([at('a', lat, lng), at('b', lat - 2e-5, lng - 2e-5)]).get('a')), `${lat}, ${lng}`).toEqual(['a', 'b'])
    }
  })
  it('leave out what has no pin', () => {
    expect(sharing([at('a', null, null), at('b', null, null)]).size).toBe(0)
  })
})
