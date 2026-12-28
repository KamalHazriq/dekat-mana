// many.cjs : writes out/many.json, a list of about 150 made-up places, for the pages that only say something about a long list.
// The same every time. No place in it is real: the words are put together by a counter, and the pins are scattered around towns.
const fs = require('fs'), path = require('path')
let seed = 20261228
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
const pick = (l) => l[Math.floor(random() * l.length)]
const TOWNS = [['Bandar Sunway', 3.0733, 101.6067, 16], ['SS15 Subang Jaya', 3.0759, 101.5884, 18], ['Petaling Jaya', 3.1073, 101.6067, 14], ['Damansara', 3.1352, 101.6235, 16], ['Bangsar', 3.1302, 101.6712, 14], ['Bukit Bintang', 3.1466, 101.7108, 22], ['Shah Alam', 3.0733, 101.5185, 14], ['Puchong', 3.0327, 101.6188, 10], ['Ampang', 3.1503, 101.7604, 8], ['Kajang', 2.9935, 101.7874, 6], ['Putrajaya', 2.9264, 101.6964, 6], ['Rawang', 3.3213, 101.5767, 4]]
const KINDS = [['food', 'Japanese', ['Ramen', 'Sushi', 'Udon']], ['food', 'Japanese', ['Donburi', 'Izakaya']], ['food', 'Malay', ['Warung', 'Nasi', 'Dapur']], ['food', 'Indian', ['Kandar', 'Banana Leaf']], ['food', 'Korean', ['Kimchi', 'Bulgogi']], ['food', 'Burgers', ['Burger']], ['food', 'Dessert', ['Aiskrim', 'Cendol']], ['food', 'Seafood', ['Ikan Bakar', 'Ketam']], ['food', '', ['Rumah Makan', 'Meja']], ['cafe', 'Coffee', ['Kopi', 'Kafe', 'Roastery']], ['cafe', 'Bakery', ['Roti', 'Doh']], ['activity', '', ['Muzium', 'Taman Tema', 'Galeri']], ['date', '', ['Studio', 'Kebun']]]
const WORDS = ['Bulan', 'Angin', 'Senja', 'Hujan', 'Bintang', 'Kabus', 'Ombak', 'Lampu', 'Kucing', 'Awan', 'Embun', 'Pelangi', 'Kunang', 'Dahan', 'Batu', 'Layang'], MORE = ['Tiga', 'Biru', 'Sembilan', 'Merah', 'Kecil', 'Lama', 'Baru', 'Atas', 'Tepi', 'Dua Belas']
const HEAD = ['id', 'name', 'category', 'area', 'city', 'cuisine', 'price_raw', 'lat', 'lng', 'address', 'geo_confidence', 'google_name', 'place_id', 'google_rating', 'google_reviews', 'primary_type', 'visited', 'visited_at', 'rating', 'earlier_visits', 'notes', 'source_tabs', 'hours', 'plan_at', 'people', 'picture', 'picture_page']
const seen = new Set(), rows = []
for (const [area, lat, lng, n] of TOWNS) for (let i = 0; i < n; i++) {
  const [category, cuisine, starts] = pick(KINDS)
  let name
  do name = `${pick(starts)} ${pick(WORDS)} ${pick(MORE)}`
  while (seen.has(name) && seen.size < 1500)
  seen.add(name)
  // Half of them stand together in the middle of the town, as shops do.
  const by = i % 2 ? 0.022 : 0.0035
  const been = random() < 0.17, month = Math.floor(random() * 10) + 3, day = Math.floor(random() * 26) + 1
  const on = (m) => `2026-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const wrong = !been && random() < 0.03
  const row = { id: `yy-${String(rows.length).padStart(8, '0')}`, name, category, area, cuisine, lat: +(lat + (random() - 0.5) * by).toFixed(5), lng: +(lng + (random() - 0.5) * by).toFixed(5), geo_confidence: wrong ? 'low' : 'high', google_name: wrong ? `Tokong ${pick(WORDS)}` : name, google_rating: +(3.6 + random() * 1.3).toFixed(1), google_reviews: Math.floor(random() * 3000) + 20, primary_type: category === 'activity' ? 'Museum' : category === 'date' ? 'Garden' : '', visited: been, visited_at: been ? on(month) : '', rating: been && random() < 0.75 ? pick([2, 3, 4, 4, 5, 5]) : '', earlier_visits: been && month > 5 && random() < 0.3 ? on(month - 2) : '', hours: random() < 0.25 ? pick(['Mo-Su 10:00-22:00', 'Tu-Su 11:00-21:00', 'Mo-Su 17:00-01:00', 'Mo-Fr 08:00-17:00']) : '' }
  rows.push(HEAD.map((h) => row[h] ?? ''))
}
for (const name of ['Boling', 'Karaoke malam', 'Kelas tembikar']) rows.push(HEAD.map((h) => ({ id: `yy-${String(rows.length).padStart(8, '0')}`, name, category: 'date', geo_confidence: 'skipped', visited: false })[h] ?? ''))
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true })
fs.writeFileSync(path.join(__dirname, 'out/many.json'), JSON.stringify({ dekat: 1, values: [HEAD, ...rows] }))
if (require.main === module) console.log(rows.length, 'made-up places in out/many.json')
