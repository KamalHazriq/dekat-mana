import { distance, type Point } from './geo'
import { fold } from './places'

/** A part of town, a town or a mall, as posts call it. */
export interface Area extends Point {
  name: string
  /** How far it reaches, in km. 0 for somewhere the directory does not cover. */
  reach: number
}

/** Name=other name:lat,lng,km. The middle and the reach come from the addresses in the open directory. */
const KNOWN = `Kuala Lumpur=KL=Bandar Kuala Lumpur:3.144,101.7,14;Petaling Jaya=PJ:3.115,101.615,8;Shah Alam:3.076,101.524,11;Subang Jaya=Subang:3.065,101.588,6;Klang:3.02,101.443,11;Ampang:3.15,101.752,5
Ampang Hilir:3.158,101.732,2;Bandar Baru Bangi=BBB:2.96,101.763,4;Bangi:2.953,101.769,7;Bandar Sunway=Sunway:3.071,101.607,3;Bandar Tun Razak:3.089,101.719,2;Bandar Utama:3.148,101.616,2;Bangsar South:3.111,101.666,1;Bangsar:3.129,101.671,2.5
Banting:2.813,101.502,16;Batu Caves:3.24,101.675,4;Brickfields:3.133,101.687,1;Bukit Bintang:3.147,101.71,1.3;Bukit Damansara=Damansara Heights:3.149,101.663,2;Bukit Jalil:3.052,101.672,2.5;Bukit Tinggi Klang:3.003,101.441,3;Changkat:3.147,101.708,1
Cheras:3.06,101.755,7;Chow Kit:3.166,101.698,1;Cyberjaya:2.922,101.651,3;Damansara Jaya:3.127,101.617,1;Damansara Perdana:3.166,101.608,1.2;Damansara Uptown=Damansara Utama=Uptown Damansara:3.136,101.622,1.2;Damansara Damai:3.196,101.592,1.2;Damansara:3.148,101.613,7
Denai Alam:3.161,101.513,2;Dengkil:2.897,101.711,9;Desa ParkCity=Desa Park City:3.187,101.628,1.5;Desa Petaling:3.083,101.706,2;Setia Alam:3.108,101.459,3;Gombak:3.237,101.714,5;Glenmarie:3.089,101.563,3;Jalan Alor:3.145,101.708,1;Jalan Ipoh:3.195,101.68,4
Old Klang Road=Jalan Klang Lama:3.09,101.676,3.5;Kajang:2.99,101.79,8;Kampung Baru=Kg Baru:3.164,101.706,1.3;Kelana Jaya:3.104,101.598,2;Kepong:3.211,101.633,3.5;Keramat:3.166,101.736,2.5;Kinrara=Bandar Kinrara:3.05,101.646,3;KLCC:3.157,101.713,1
Kota Damansara=KD:3.156,101.585,2.5;Kota Kemuning:3.002,101.538,3;Kuala Selangor:3.332,101.259,19;Kuchai Lama:3.09,101.687,2;Mahkota Cheras:3.054,101.788,1.5;Maluri:3.127,101.728,1.5;Taman Melawati=Melawati=Wangsa Melawati:3.208,101.749,3;Mont Kiara=Montkiara:3.168,101.653,1.6
Mutiara Damansara:3.159,101.612,1.4;Nilai:2.817,101.79,5;OUG:3.069,101.658,2.3;Pandan Indah:3.129,101.754,2.5;Pandan Jaya:3.135,101.741,1.5;Petaling Street=Chinatown KL:3.143,101.698,1;Port Dickson=PD:2.52,101.8,15;Puchong Jaya:3.045,101.622,2;Puchong:3.024,101.618,6;Pudu:3.137,101.713,2.5
Puncak Alam:3.233,101.445,4.5;Putra Heights:2.994,101.573,2.5;Putrajaya:2.939,101.695,5;Rawang:3.314,101.554,10;Segambut:3.184,101.674,3;Selayang:3.243,101.656,3;Semenyih:2.947,101.844,8;Sentul:3.189,101.691,2.5;Sepang:2.755,101.704,15;Seremban:2.723,101.937,7;Seri Kembangan=Sri Kembangan:3.015,101.698,5;Serdang:3.01,101.709,5
Setapak:3.202,101.721,3.5;Setiawangsa:3.178,101.743,2;Sri Hartamas=Desa Sri Hartamas=Hartamas:3.162,101.651,1.5;Sri Petaling=Seri Petaling:3.069,101.692,2;SS2=SS 2:3.118,101.622,1.2;SS15=SS 15:3.076,101.588,1;Sungai Besi=Sg Besi:3.07,101.711,5;Sungai Buloh=Sg Buloh:3.21,101.561,8;Sungai Long=Sg Long:3.041,101.793,2.5;Taman Connaught:3.081,101.737,1.2
Taman Desa:3.1,101.684,1.5;Taman Midah:3.101,101.732,1.5;TTDI=Taman Tun Dr Ismail=Taman Tun:3.138,101.629,2;Titiwangsa:3.179,101.703,1.5;USJ:3.048,101.585,3;Wangsa Maju:3.2,101.735,2.3;Genting Highlands=Genting:3.424,101.792,5;Bentong:3.45,101.88,15;Hulu Langat:3.116,101.819,11;Ulu Yam:3.432,101.648,4;Kapar:3.1,101.41,9
Meru:3.129,101.44,6;Port Klang=Pelabuhan Klang:3.005,101.408,6;Ara Damansara:3.117,101.581,2;Tropicana:3.14,101.595,3;Janda Baik:3.33,101.846,4.5;Equine Park:2.995,101.675,1.5;Balakong:3.025,101.747,3;Pantai Dalam:3.097,101.669,1.8;Kerinchi:3.112,101.665,1;Salak South=Salak Selatan:3.09,101.704,2;KL Sentral=Nu Sentral:3.134,101.687,0.7
Sunway Pyramid:3.072,101.607,0.6;Mid Valley=Midvalley=Mid Valley Megamall:3.118,101.677,0.6;Pavilion Bukit Jalil:3.05,101.671,0.7;Pavilion KL=Pavilion Kuala Lumpur:3.149,101.713,0.7;TRX=The Exchange TRX:3.143,101.718,0.8;Suria KLCC:3.157,101.712,0.6;1 Utama=One Utama=1Utama:3.149,101.616,0.8;The Curve:3.157,101.611,0.7;IOI City Mall:2.97,101.714,0.8;IOI Mall Puchong=IOI Mall:3.046,101.618,0.8
Publika:3.171,101.666,0.7;Lalaport=LaLaport BBCC:3.14,101.708,0.6;Sunway Velocity:3.128,101.724,0.7;The Gardens Mall:3.119,101.676,0.6;Paradigm Mall:3.105,101.596,0.6;Setia City Mall:3.11,101.46,0.7;Jaya One:3.118,101.636,0.6;Bangsar Village:3.13,101.671,0.6;Berjaya Times Square=Times Square:3.142,101.71,0.6;The Starling=Starling Mall:3.135,101.623,0.6
Empire Subang:3.082,101.583,0.6;Subang Parade:3.082,101.586,0.6;Central i-City=i-City:3.063,101.482,0.9;MyTown=MyTOWN Cheras:3.134,101.723,0.7;Eko Cheras:3.094,101.739,0.7;KL East Mall:3.225,101.73,0.7;Avenue K:3.159,101.714,0.6;Tropicana Gardens:3.149,101.595,0.7;KLIA:2.755,101.697,8;Bandar Puteri=Bandar Puteri Puchong:3.024,101.616,2;Jinjang:3.212,101.659,1.6
Dang Wangi:3.156,101.7,0.8;Masjid India:3.152,101.697,0.9;Imbi:3.144,101.714,1;Elmina:3.181,101.51,4;Bandar Botanic:2.99,101.445,2.5;Taman Paramount:3.107,101.623,1.2;Seapark=Sea Park:3.111,101.622,1;Jalan Gasing:3.1,101.65,1.8;Seksyen 7 Shah Alam:3.07,101.488,2`

/** Often named in posts, and outside the directory. A shop of the same name near home is another one. */
const AWAY = `Penang=Pulau Pinang=Georgetown=George Town=Batu Ferringhi=Butterworth;Ipoh=Perak=Taiping=Cameron Highlands=Cameron=Lumut=Pangkor;Melaka=Malacca;Johor=JB=Johor Bahru=Batu Pahat=Muar=Kluang=Desaru;Kedah=Langkawi=Alor Setar=Sungai Petani;Perlis=Kangar;Kelantan=Kota Bharu=KB;Terengganu=Kuala Terengganu=Redang=Perhentian=Dungun;Kuantan=Cherating=Temerloh=Raub=Bukit Fraser;Sabah=Kota Kinabalu=Semporna=Kundasang=Sandakan=Tawau;Sarawak=Kuching=Miri=Sibu
Singapore=Singapura;Thailand=Bangkok=Phuket=Krabi=Hatyai=Hat Yai=Chiang Mai=Pattaya;Indonesia=Bali=Jakarta=Bandung=Medan=Yogyakarta=Surabaya=Lombok;Japan=Jepun=Tokyo=Osaka=Kyoto=Hokkaido=Sapporo=Fukuoka;Korea=Seoul=Busan=Jeju;Taiwan=Taipei;China=Shanghai=Beijing=Guangzhou=Chongqing=Hong Kong=Hongkong=Macau;Vietnam=Hanoi=Da Nang=Danang=Ho Chi Minh=Saigon;Turkey=Istanbul=Dubai=London=Paris=Melbourne=Sydney=Perth=Mecca=Makkah=Madinah`

const plain = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const squash = (s: string) => plain(s).replace(/ /g, '')
const byName = new Map<string, Area>()
for (const one of KNOWN.split(/[;\n]/)) {
  const [names, at] = one.split(':')
  const [lat, lng, reach] = at.split(',').map(Number)
  const all = names.split('=')
  if (reach) for (const n of all) byName.set(plain(n), { name: all[0], lat, lng, reach })
}
for (const one of AWAY.split(/[;\n]/)) for (const n of one.split('=')) if (!byName.has(plain(n))) byName.set(plain(n), { name: n, lat: 0, lng: 0, reach: 0 })

const SQUASHED = new Set([...byName.keys()].map((n) => n.replace(/ /g, '')))

const LONGEST = 5
/** The area that begins at a word, the longest name first, and how many words it takes. */
export function areaAt(words: string[], from: number): { area: Area; n: number } | null {
  for (let n = Math.min(LONGEST, words.length - from); n > 0; n--) {
    const area = byName.get(words.slice(from, from + n).join(' '))
    if (area) return { area, n }
  }
  return null
}

/** Every area that a text names, once each, in its order. Hashtags such as #cafecheras count too. */
export function areasIn(text: string): Area[] {
  const out: Area[] = []
  const add = (a: Area) => void (out.some((o) => o.name === a.name) || out.push(a))
  const words = plain(text.replace(/#\S+/g, ' ')).split(' ')
  for (let i = 0; i < words.length; ) {
    const hit = areaAt(words, i)
    if (hit) add(hit.area)
    i += hit?.n ?? 1
  }
  for (const m of text.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
    const tag = squash(m[1])
    let best: { area: Area; long: number } | null = null
    for (const [name, area] of byName) {
      const s = name.replace(/ /g, '')
      // A short name has to be the whole tag, or "#klcafe" and "#pjeats" would be missed and "#makan" would hold one.
      if (!(s.length >= 5 ? tag.includes(s) : tag === s || (s.length === 2 && /^(kl|pj|jb)(cafe|food|eats?|foodie)/.test(tag) && tag.startsWith(s)))) continue
      if (s.length > (best?.long ?? 0)) best = { area, long: s.length }
    }
    // #klfoodie is put under posts from everywhere around.
    if (best && best.area.name !== 'Kuala Lumpur') add(best.area)
  }
  return out
}

/** Whether a spot can be in an area. The edges of an area are soft. */
export const inArea = (p: Point, a: Area) => a.reach > 0 && distance(p, a) / 1000 <= a.reach * 1.15 + 1
export const isAway = (a: Area) => a.reach === 0
/** Whether a name is only the name of an area. */
export const isAreaName = (name: string) => byName.has(plain(name)) || SQUASHED.has(squash(name))
