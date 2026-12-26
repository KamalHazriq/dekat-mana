import type { Cell } from '../lib/places'
import { applyOps } from './store'
import { searchOpenStreetMap } from './osm'
import type { Backend, Op } from './backend'

/** Well-known public places, for trying the app before a sheet is connected. Nobody's real list. */
export const SAMPLE: Cell[][] = [
  ['id', 'name', 'category', 'area', 'city', 'cuisine', 'price_band', 'lat', 'lng', 'address', 'geo_confidence', 'google_name', 'place_id', 'primary_type', 'visited', 'visited_at', 'source_link', 'notes', 'source_tabs'],
  ...(
    [
      ['ac-5a000001', 'KLCC Park', 'activity', 'KLCC', 3.1556, 101.7146, 'Park', false],
      ['fo-5a000002', 'Jalan Alor night market', 'food', 'Bukit Bintang', 3.1458, 101.7085, 'Street food', false],
      ['ac-5a000003', 'Central Market', 'activity', 'Pasar Seni', 3.1455, 101.6953, 'Market', true],
      ['da-5a000004', 'Perdana Botanical Garden', 'date', 'Tasik Perdana', 3.143, 101.6847, 'Garden', false],
      ['ac-5a000005', 'Muzium Negara', 'activity', 'Brickfields', 3.1376, 101.6873, 'Museum', false],
      ['fo-5a000006', 'Kampung Baru food stalls', 'food', 'Kampung Baru', 3.164, 101.706, 'Street food', false],
      ['ac-5a000007', 'Batu Caves', 'activity', 'Gombak', 3.2379, 101.684, 'Temple', false],
      ['ac-5a000008', 'Zoo Negara', 'activity', 'Ampang', 3.2092, 101.7576, 'Zoo', false],
      ['ac-5a000009', 'Sunway Lagoon', 'activity', 'Bandar Sunway', 3.069, 101.6068, 'Theme park', false],
      ['da-5a00000a', 'Thean Hou Temple', 'date', 'Seputeh', 3.1218, 101.6877, 'Temple', false],
      ['ac-5a00000b', 'Putra Mosque', 'activity', 'Putrajaya', 2.936, 101.6893, 'Mosque', false],
      ['da-5a00000c', 'Pottery class', 'date', '', '', '', '', false],
    ] as Cell[][]
  ).map(([id, name, category, area, lat, lng, type, visited]) => [
    id, name, category, area, '', '', '', lat, lng, '', lat === '' ? 'skipped' : 'high', name, '', type, visited, '', '', '', '',
  ]),
]

export function sampleBackend(): Backend {
  let values = SAMPLE
  return {
    canRemove: true,
    list: async () => values,
    send: async (op: Op) => {
      values = applyOps(values, [op])
    },
    lookup: searchOpenStreetMap,
  }
}
