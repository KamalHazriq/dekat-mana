/** Writes list.json: about 200 made-up places in the Klang Valley, in the format "Open my list file" takes. Nobody's real list. */
import { writeFileSync } from 'node:fs'
let seed = 7
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
const of = (xs) => xs[Math.floor(rnd() * xs.length)]
const AREAS = [['Bandar Sunway', 3.069, 101.606], ['SS15', 3.076, 101.588], ['Bangsar', 3.13, 101.671], ['TTDI', 3.137, 101.63], ['Mont Kiara', 3.17, 101.652], ['Cheras', 3.09, 101.74], ['Ampang', 3.15, 101.76], ['Seksyen 7', 3.075, 101.49], ['Klang', 3.04, 101.45], ['Puchong', 3.02, 101.62], ['Kepong', 3.21, 101.635], ['Bangi', 2.93, 101.78], ['Kajang', 2.99, 101.79], ['Damansara Utama', 3.135, 101.62], ['Subang Jaya', 3.05, 101.585], ['Setapak', 3.2, 101.71], ['Putrajaya', 2.93, 101.69], ['Cyberjaya', 2.92, 101.65], ['Gombak', 3.23, 101.7], ['Rawang', 3.32, 101.57]]
const A = ['Warung', 'Kedai Kopi', 'Restoran', 'Dapur', 'Gerai', 'Kafe', 'Taman', 'Studio', 'Rumah', 'Pondok']
const B = ['Contoh', 'Rekaan', 'Cuba', 'Ujian', 'Pura-Pura', 'Khayal', 'Angan', 'Olok-Olok', 'Mainan', 'Percubaan']
const FOOD = ['Nasi lemak', 'Ramen', 'Mee tarik', 'Satay', 'Western', 'Coffee', 'Roti canai', 'Thai']
const DO = ['Hike', 'Pottery', 'Museum', 'Park', 'Bowling', 'Climbing']
const HEAD = ['id', 'name', 'category', 'area', 'city', 'cuisine', 'price_raw', 'lat', 'lng', 'address', 'geo_confidence', 'google_name', 'place_id', 'google_rating', 'google_reviews', 'primary_type', 'visited', 'visited_at', 'earlier_visits', 'rating', 'review', 'plan_at', 'source_link', 'notes', 'source_tabs', 'hours']
const day = (back) => { const d = new Date(Date.now() - back * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const LONG = 'A made-up note that is long on purpose. Order the first thing on the board, ask for the sambal on the side, and come before noon because it runs out. '
const rows = Array.from({ length: 200 }, (_, i) => {
  const cat = of(['food', 'food', 'food', 'cafe', 'cafe', 'activity', 'activity', 'date'])
  const [area, la, ln] = AREAS[i % AREAS.length]
  const eat = cat === 'food' || cat === 'cafe'
  const pin = i % 17 !== 5
  const been = i % 5 === 3
  const long = i % 11 === 2
  const near = i < 6
  return {
    id: `${cat.slice(0, 2)}-7e57${String(i).padStart(4, '0')}`, name: `${of(A)} ${of(B)} ${i}${long ? ' yang Sangat Panjang Namanya di Tepi Jalan Besar Berhampiran Stesen LRT Rekaan' : ''}`,
    category: cat, area, city: 'Selangor', cuisine: eat ? ((c) => (i % 9 === 4 ? '' : c))(of(FOOD)) : '', price_raw: i % 3 ? '' : 'RM10-25',
    lat: pin ? (near ? 3.0733 + rnd() * 0.01 : la + (rnd() - 0.5) * 0.03) : '', lng: pin ? (near ? 101.6067 + rnd() * 0.01 : ln + (rnd() - 0.5) * 0.03) : '',
    address: pin ? `${i}, Jalan Rekaan ${i % 9}, ${area}, Selangor` : '', geo_confidence: pin ? (i % 13 === 4 ? 'low' : i % 13 === 6 ? 'medium' : 'high') : 'skipped', google_name: pin ? `Tempat ${i}` : '', place_id: '',
    google_rating: i % 4 ? (3.5 + rnd() * 1.4).toFixed(1) : '', google_reviews: i % 4 ? Math.round(rnd() * 4000) : '', primary_type: eat ? '' : of(DO),
    visited: been, visited_at: been && i % 25 !== 3 ? day(i * 2) : '', earlier_visits: been && i % 15 === 3 ? `${day(i * 2 + 40)}, ${day(i * 2 + 90)}` : '', rating: been && i % 10 === 3 ? 1 + (i % 5) + (i % 3 === 0 ? 1 : 0) : '',
    review: been && i % 10 === 3 ? LONG : '', plan_at: !been && [10, 21, 32, 41].includes(i) ? day(i === 10 ? 2 : -i) : '',
    source_link: i % 6 === 1 ? `https://www.tiktok.com/@made.up/video/70000000000000${1000 + i}` : i % 6 === 4 ? 'https://guide.example/made-up' : '',
    notes: i % 3 === 1 ? LONG.repeat(1 + (i % 4)) : '', source_tabs: i % 2 ? 'App' : 'Foodies', hours: i % 4 === 0 ? 'Mo-Su 10:00-22:00' : i % 4 === 1 ? 'Tu-Su 17:00-02:00; Mo off' : '',
  }
})
export const values = [HEAD, ...rows.map((r) => HEAD.map((h) => r[h]))]
// One plain dot, stretched, so some places have a photo.
const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const pictures = Object.fromEntries(rows.filter((_, i) => i % 3 === 0).map((r) => [r.id, { data: PIC, fit: 'photo', credit: 'Made up', page: '' }]))
if (process.argv[1]?.endsWith('makeList.mjs')) {
  writeFileSync(new URL('./list.json', import.meta.url), JSON.stringify({ dekat: 1, values, pictures }))
  console.log(rows.length, 'places')
}
