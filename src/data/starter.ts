import { dayKey } from '../lib/visits'
import type { Look, RawFind } from './finds'

/**
 * The collection that comes with the app, so Discover has something to show
 * before anyone turns on the live search. Read from the pages named in each
 * line on 26 December 2026. Positions are from the open directory and
 * OpenStreetMap. Lines with an end date drop out once it has passed.
 */
type Line = [name: string, area: string, city: string, what: string, why: string, get: string, price: string, at: [number, number] | null, page: keyof typeof PAGES, until?: string, last?: string]

const PAGES = {
  buro: ['https://www.buro247.my/lifestyle/11-new-restaurants-cafes-bars-around-kl-pj-to-pop-the-cork-on-2026.html', 'Buro 24/7: new places for December 2026'],
  tatler: ['https://www.tatlerasia.com/dining/food/new-restaurants-cafes-bars-2026', 'Tatler: new restaurants, cafes and bars in 2026'],
  smart: ['https://thesmartlocal.my/cafes-restaurants-kl-2026/', 'TheSmartLocal: new cafes and restaurants in 2026'],
  esquire: ['https://esquire.my/lifestyle/10-new-restaurants-cafes-and-bars-opening-across-kl-pj-2/', 'Esquire: ten new openings, December 2026'],
  muara: ['https://thesmartlocal.my/muara-arts/', 'TheSmartLocal: Muara Arts'],
  view: ['https://thesmartlocal.my/the-view-at-118/', 'TheSmartLocal: The View at 118'],
  suna: ['https://unaryx.com/events/kuala-lumpur', 'Suna: what is on in Kuala Lumpur'],
  grazia: ['https://www.grazia.my/culture/things-to-do-kl-pj-2026/', 'Grazia: things to do in KL and PJ'],
  parks: ['https://www.misslobang.my/article/best-trampoline-indoor-adventure-parks-kl-2026', 'Miss Lobang: indoor adventure parks in 2026'],
  events: ['https://kualalumpurcity.my/events-in-kuala-lumpur-this-month/', 'Events in Kuala Lumpur this month'],
  pottery: ['https://says.com/my/seismik/good-times-diy-pottery-studio-paradigm-mall', 'SAYS: Good Times DIY'],
} as const

const read = (lines: Line[]): RawFind[] => {
  const today = dayKey()
  return lines.filter((l) => !l[10] || l[10] >= today).map(([name, area, city, what, why, get, price, at, page, until = '']) => ({
    name, area, city, what, why, get, price, until, source: PAGES[page][0], title: PAGES[page][1], ...(at ? { lat: at[0], lng: at[1], exact: true } : {}),
  }))
}
const KL = 'Kuala Lumpur'
const PJ = 'Petaling Jaya'
const TRX: [number, number] = [3.14254, 101.71807]

const food: Line[] = [
  ['Island Kitchen', 'TTDI', KL, 'Malay and Indonesian', 'A Langkawi favourite with its first kitchen in the city. The menu changes every day.', 'Gulai jenahak, ayam kampung sambal hijau', '', [3.13715, 101.63061], 'buro'],
  ['Mezze Mazi', 'Ara Damansara', PJ, 'Middle Eastern', 'A Mediterranean table built for sharing, with a long list of dips.', 'Dips and falafel', '', [3.11685, 101.5877], 'tatler'],
  ['Bangers', 'Ara Damansara', PJ, 'Burgers', 'Meaty burgers from the team behind Born Butcher.', 'Lamb merguez, wagyu beef burger', 'From RM19', [3.11701, 101.58827], 'smart'],
  ['Ampera Raya', 'TTDI', KL, 'Nasi padang', 'Minangkabau nasi padang, now in TTDI.', '', '', [3.14169, 101.62916], 'tatler'],
  ['Bab KL', 'TTDI', KL, 'Shawarma', 'Shawarma and falafel, also as a bowl with fries.', 'Shawarma bowl', '', [3.15229, 101.62095], 'tatler'],
  ['Tendon Kohaku', 'TTDI', KL, 'Japanese', 'Rice bowls stacked with fresh tempura.', 'Tendon', '', [3.15324, 101.62223], 'tatler'],
  ['Modu', 'KLGCC Mall', KL, 'Korean', 'Known for samgyetang, the whole chicken soup.', 'Samgyetang', '', [3.13816, 101.64889], 'tatler'],
  ['Rumoh Mekda', 'Bangsar Village', KL, 'East Coast Malay', 'Home cooking from Pahang, Terengganu and Kelantan.', '', '', [3.12989, 101.67124], 'tatler'],
  ['Memir', 'The Exchange TRX', KL, 'Korean noodles', 'The first Korean buckwheat noodle shop in Malaysia.', 'Perilla oil noodles, wide-cut dipping noodles', 'From RM35', TRX, 'smart'],
  ['Bobby’s Burgers', 'The Exchange TRX', KL, 'Burgers', 'A big name in Indonesia, and its first shop in Malaysia.', 'A burger with tallow fries', 'RM24', [3.14319, 101.71795], 'smart'],
  ['Eat and Cook Villa', 'Imbi', KL, 'Modern Malaysian', 'Back after 18 months away, in a house with its own herb garden.', 'Roasted 28-day-aged duck', '', [3.14596, 101.72092], 'buro'],
  ['Gula Camca', 'Bangunan Sultan Abdul Samad', KL, 'Malaysian', 'Local flavours done new, inside a restored landmark.', 'Pandan gula melaka yoghurt', 'RM13.90 a cup', [3.14852, 101.69488], 'smart'],
  ['One Brick Drop', 'Damai', KL, 'Japanese fusion', 'Brunch by day and live bands at night, in what used to be an embassy.', 'Engawa claypot rice', 'RM88', [3.16312, 101.7228], 'smart'],
]

const cafe: Line[] = [
  ['Homm Dessert', 'SS15', 'Subang Jaya', 'Desserts', 'The avalanche bingsu that went around in Melbourne.', 'Avalanche bingsu, Thai toast', '', [3.07625, 101.58842], 'smart'],
  ['Arve Coffee', 'Ara Damansara', PJ, 'Coffee', 'A coffee bar and a Korean-style clothing shop in one bright room.', 'Einspänner, lemon crème brûlée', '', [3.11701, 101.58827], 'buro'],
  ['Wabi Sabi House', 'Ara Damansara', PJ, 'Japanese cafe', 'A calm Japanese room for onigiri, dango and sandos.', 'Dango, onigiri, hojicha', 'From RM8', [3.11693, 101.58822], 'smart'],
  ['The Old Bakery', 'SS2', PJ, 'Bakery', 'Four generations of one family’s baking, now in a kopitiam-style shop.', 'Kaya butter toast, butter cake', '', [3.11336, 101.62154], 'buro'],
  ['Kefi Kohi', 'Seksyen 19', PJ, 'Coffee', 'Started from a car boot, and now has a home of its own.', 'Seasonal drinks', '', [3.11965, 101.6291], 'smart'],
  ['Yellow Brick Road', 'Bandar Utama', PJ, 'Brunch', 'Its largest cafe yet, with sockets at the tables.', 'Tiramisu, short ribs', 'From RM17', [3.14511, 101.61688], 'smart'],
  ['Padoo', 'Kota Kemuning', 'Shah Alam', 'Coffee', 'Coffee to take away for little money.', 'Coffee and a sandwich', 'From RM7', [3.00375, 101.53512], 'smart'],
  ['Manyflow HQ', 'Jalan Batu Tiga Lama', 'Klang', 'Coffee', 'Coffee inside a greenhouse.', 'Tornado, guava matcha', 'From RM17', [3.05189, 101.45994], 'smart'],
  ['Mykro', 'Bandar Botanik', 'Klang', 'Japandi cafe', 'Drinks you will not find elsewhere.', 'Glutinous rice coffee', 'RM17', [2.98769, 101.45164], 'smart'],
  ['Scrappy Dough', 'Chow Kit', KL, 'Bagels', 'The biggest one yet, over two floors of an old shophouse.', 'Kam heong bagel, sambal chicken bagel', 'From RM23', [3.16342, 101.69475], 'buro'],
  ['Shio Artisans', 'TTDI', KL, 'Bakery', 'Salt bread made with sourdough.', 'Sourdough shio pan', '', [3.14857, 101.62982], 'tatler'],
  ['Chit Chat Bakery', 'Mont Kiara', KL, 'Korean bakery', 'From Seoul. The morning bun can sell out within an hour.', 'Rice crack salt bread, morning bun', '', [3.16784, 101.65182], 'esquire'],
  ['AiFokato', 'The Exchange TRX', KL, 'Affogato', 'Build your own affogato, twelve ways.', 'Affogato, butter tteok', 'RM20', [3.14318, 101.71791], 'smart'],
  ['ONO', 'Medan Pasar', KL, 'Coffee and matcha', 'By the river, in the restored shophouses of Muara Arts.', 'Chicken parmigiana sando', 'RM26', [3.14786, 101.69576], 'smart'],
]

const activity: Line[] = [
  ['The View at 118', 'Merdeka 118', KL, 'Lookout', 'The highest lookout in Southeast Asia. It opened on 15 December.', 'The Glass Capsule', 'From RM55', [3.14186, 101.70086], 'view'],
  ['Charlie and the Chocolate Factory', 'Sunway Square', 'Subang Jaya', 'Musical', 'The musical, on stage at the Jeffrey Cheah arts centre.', '', 'From RM120', [3.06511, 101.60509], 'suna', '10 January', '2027-01-10'],
  ['A–Z of Southeast Asian Art', 'Muara Arts, Medan Pasar', KL, 'Exhibition', 'The first show of a new gallery, in six restored shophouses by the river.', '', 'RM25', [3.14758, 101.6957], 'muara', '4 April', '2027-04-04'],
  ['GameOn Theme Park', 'Melawati Mall', KL, 'Indoor park', 'Said to have the longest indoor slide in Malaysia, with ninja courses and karaoke.', 'The slide', 'From RM34', [3.21048, 101.74856], 'parks'],
  ['Jump Street Asia', 'Seksyen 13', PJ, 'Trampolines', 'Six Olympic trampolines and about 17 things to try.', '', 'RM45 for 3 hours', null, 'parks'],
  ['SuperPark Malaysia', 'Avenue K', KL, 'Indoor park', 'More than twenty games and courses under one roof, next to KLCC.', '', '', [3.15912, 101.71299], 'parks'],
  ['Tatreez', 'Islamic Arts Museum', KL, 'Exhibition', 'Palestinian embroidery, and what each pattern says about where it is from.', '', 'From RM20', [3.14183, 101.68996], 'events', '25 April', '2027-04-25'],
  ['The Infinite-Land', 'GMBB, Bukit Bintang', KL, 'Exhibition', 'Tiny Malaysian scenes in a room of mirrors, by Sim Chan.', '', 'RM15', [3.14475, 101.70452], 'grazia', '24 January', '2027-01-24'],
  ['1MDB: Beyond Ownership', 'National Art Gallery', KL, 'Exhibition', 'On show at the national gallery until May.', '', 'From RM5', [3.17356, 101.70529], 'suna', '1 May', '2027-05-01'],
  ['Omocha: Japanese Toys Today', 'GMBB, Bukit Bintang', KL, 'Exhibition', 'Japanese toys, in the same building as The Infinite-Land.', '', '', [3.14475, 101.70452], 'suna', '10 January', '2027-01-10'],
]

const date: Line[] = [
  ['Monk', 'SS15', 'Subang Jaya', 'Jazz and coffee', 'A room for about ten people, with jazz on vinyl.', 'Hand-drip coffee', '', [3.07597, 101.58956], 'smart'],
  ['Good Times DIY', 'Paradigm Mall', PJ, 'Pottery', 'Throw a pot on the wheel together, and come back for it in two or three weeks.', 'One-hour wheel session', 'About RM95', [3.1058, 101.59557], 'pottery'],
  ['Mizuniwa Aquascape', 'Bandar Sri Damansara', PJ, 'Aquarium cafe', 'An aquarium you can eat in, reopened with a brighter look.', '', '', [3.18666, 101.61563], 'smart'],
  ['Puncak Hauz', 'Ampang', KL, 'Dinner with a view', 'The whole city skyline with nothing in front of it.', 'Something to share', 'From RM25', [3.12969, 101.79495], 'smart'],
  ['Listen HiFi', 'Chow Kit', KL, 'Listening room', 'Ninety minutes with good records and a view of KL Tower.', '90-minute session', 'RM25 each', [3.15672, 101.7], 'smart'],
  ['Strauss & Co. New Year’s Concert', 'Dewan Filharmonik', KL, 'Concert', 'The Malaysian Philharmonic plays in the new year, at 8 pm.', '', '', [3.15802, 101.71168], 'events', '23 January, one night', '2027-01-23'],
  ['Eat and Cook Villa', 'Imbi', KL, 'Tasting menu', 'Ten courses of modern Malaysian cooking in a house with a herb garden.', 'The tasting menu', '', [3.14596, 101.72092], 'buro'],
  ['The View at 118', 'Merdeka 118', KL, 'Lookout', 'The highest lookout in Southeast Asia. Last entry is at 9 pm.', 'The Glass Capsule', 'From RM55', [3.14186, 101.70086], 'view'],
]

const at = new Date(2026, 11, 26, 12).getTime()
export const STARTER: Look[] = [
  { topic: 'food', area: 'the Klang Valley', at, places: read(food) },
  { topic: 'cafe', area: 'the Klang Valley', at, places: read(cafe) },
  { topic: 'activity', area: 'the Klang Valley', at, places: read(activity) },
  { topic: 'date', area: 'the Klang Valley', at, places: read(date) },
]
