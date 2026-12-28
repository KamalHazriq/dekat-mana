import type { Cell } from '../lib/places'
import { keepForLater } from './store'
import { findPlaces } from './directory'
import type { Backend, Op } from './backend'

/** Freely licensed photos, each with the page that names its author. */
const PHOTOS: Record<string, [src: string, page: string]> = {
  'ac-5a000003': ['https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Pasar_Seni_%28Central_Market%29_exterior%2C_Kuala_Lumpur_20231114_102911.jpg/960px-Pasar_Seni_%28Central_Market%29_exterior%2C_Kuala_Lumpur_20231114_102911.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail', 'https://commons.wikimedia.org/wiki/File:Pasar_Seni_(Central_Market)_exterior,_Kuala_Lumpur_20231114_102911.jpg'],
  'da-5a000004': ['https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Lake_Gardens%2C_Kuala_Lumpur_03.jpg/960px-Lake_Gardens%2C_Kuala_Lumpur_03.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail', 'https://commons.wikimedia.org/wiki/File:Lake_Gardens,_Kuala_Lumpur_03.jpg'],
  'ac-5a000005': ['https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/Muzium_Negara%2C_2023_%2801%29.jpg/960px-Muzium_Negara%2C_2023_%2801%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail', 'https://commons.wikimedia.org/wiki/File:Muzium_Negara,_2023_(01).jpg'],
  'fo-5a000006': ['https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Kampong_Bharu_gate_%28220813%29.jpg/960px-Kampong_Bharu_gate_%28220813%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail', 'https://commons.wikimedia.org/wiki/File:Kampong_Bharu_gate_(220813).jpg'],
  'ac-5a000007': ['https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Batu_Caves_stairs_2022-05.jpg/960px-Batu_Caves_stairs_2022-05.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail', 'https://commons.wikimedia.org/wiki/File:Batu_Caves_stairs_2022-05.jpg'],
  'ac-5a000008': ['https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/Zoo_Negara_entrance_with_elephant_sculpture.jpg/960px-Zoo_Negara_entrance_with_elephant_sculpture.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail', 'https://commons.wikimedia.org/wiki/File:Zoo_Negara_entrance_with_elephant_sculpture.jpg'],
  'ac-5a000009': ['https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9e/Sunway_Lagoon_%28220711%29.jpg/960px-Sunway_Lagoon_%28220711%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail', 'https://commons.wikimedia.org/wiki/File:Sunway_Lagoon_(220711).jpg'],
  'da-5a00000a': ['https://thumb.wikimedia.org/wikipedia/commons/thumb/3/36/Thean_Hou_Temple%2C_Kuala_Lumpur-1.jpg/960px-Thean_Hou_Temple%2C_Kuala_Lumpur-1.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail', 'https://commons.wikimedia.org/wiki/File:Thean_Hou_Temple,_Kuala_Lumpur-1.jpg'],
  'ac-5a00000b': ['https://thumb.wikimedia.org/wikipedia/commons/thumb/1/16/Masjid_Putra%2C_Putrajaya%2C_Malaysia.jpg/960px-Masjid_Putra%2C_Putrajaya%2C_Malaysia.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail', 'https://commons.wikimedia.org/wiki/File:Masjid_Putra,_Putrajaya,_Malaysia.jpg'],
}

/** Well-known public places, for trying the app before a sheet is connected. Nobody's real list. */
export const SAMPLE: Cell[][] = [
  ['id', 'name', 'category', 'area', 'city', 'cuisine', 'price_band', 'lat', 'lng', 'address', 'geo_confidence', 'google_name', 'place_id', 'primary_type', 'visited', 'visited_at', 'source_link', 'notes', 'source_tabs', 'picture', 'picture_page'],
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
    id, name, category, area, '', '', '', lat, lng, '', lat === '' ? 'skipped' : 'high', name, '', type, visited, '', '', '', '', ...(PHOTOS[String(id)] ?? ['', '']),
  ]),
]

type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const KEY = 'dekat.tryout'

/** Where changes made before a sheet is connected are kept: apart from the real list, so sample places never mix with it. */
export const tryout = (storage: Shelf): Shelf => ({
  getItem: (k) => storage.getItem(k === 'dekat.list' ? KEY : k),
  // Only the changes. The sample places come with the app.
  setItem: (_, v) => storage.setItem(KEY, JSON.stringify({ values: [], readAt: null, queue: (JSON.parse(v) as { queue: Op[] }).queue })),
  removeItem: () => storage.removeItem(KEY),
})

/** Moves places saved while trying the app to the real list, from where they go to the sheet. Says how many. */
export function carryTryout(storage: Shelf): number {
  try {
    const queue = (JSON.parse(storage.getItem(KEY) ?? 'null') as { queue: Op[] } | null)?.queue ?? []
    storage.removeItem(KEY)
    const mine = new Set(queue.flatMap((op) => (op.type === 'add' ? [op.row.id] : [])))
    // What was done to a sample place stays behind.
    keepForLater(storage, queue.filter((op) => op.type === 'add' || (op.type === 'update' && op.ids.every((id) => mine.has(id))) || (op.type === 'remove' && mine.has(op.id))))
    return mine.size - queue.filter((op) => op.type === 'remove' && mine.has(op.id)).length
  } catch {
    return 0
  }
}

/** For the sample places and a list opened from a file. There is no sheet to talk to, only the map search. */
export const fileBackend: Backend = {
  canRemove: true,
  list: async () => [],
  send: async () => {},
  lookup: findPlaces,
}
