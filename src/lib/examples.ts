import type { Picture } from '../data/pictures'
import { foodOf, type Food } from './foods'
import { sortOf, type Sort } from './kinds'
import { fold, type Place } from './places'
import { PHOTOS, type Example } from './examplePhotos'

/**
 * A real photo of the dish or the kind of outing, for a place that has no picture of its own. The dish or outing that is
 * named comes first, then the kind of food, then the colour of the pin. It always says that it is an example.
 */
const NAMED: [Example, RegExp][] = [
  ['cat', /\bcats?\b|catfe|kucing|meow|\bneko\b/], ['boardgame', /board ?games?/],
  ['nasikandar', /kandar/], ['bananaleaf', /banana leaf|daun pisang/], ['biryani', /b[ei]?r[iy]+ya?ni|beriani|briani/], ['roticanai', /roti canai|mamak/],
  ['nasilemak', /nasi lemak/], ['asampedas', /asam pedas/], ['laksa', /laksa/], ['satay', /\bsatay|\bsate\b/], ['bakso', /bakso/], ['penyet', /penyet|gepuk/], ['padang', /padang/],
  ['meegoreng', /m(?:ee|i|ie) goreng/], ['nasigoreng', /nasi goreng|fried rice/], ['ikanbakar', /ikan bakar/],
  ['charkwayteow', /k(?:ue|way|oay|uey) ?t(?:eow|iau|iaw)/], ['chickenrice', /chicken rice|nasi ayam|hainan/], ['dimsum', /dim ?sum|dumpling/], ['mala', /\bmala\b|malatang/], ['hotpot', /hot ?pot|steamboat|shabu/],
  ['bakkutteh', /bak kut/], ['wantan', /wan ?tan|won ?ton/],
  ['sushi', /sushi|omakase|sashimi/], ['ramen', /ramen/], ['udon', /\budon/], ['yakiniku', /yakiniku/], ['takoyaki', /takoyaki/], ['donburi', /\w*don(?:buri)?\b(?=.*japan)|donburi|gyudon/],
  ['koreanbbq', /korean? (?:bbq|barb|grill)|samgyeop/], ['tteokbokki', /tteok|topokki/], ['bibimbap', /bibim/], ['friedchicken', /fried chicken|korean fried|ayam goreng|chicken tender|\bwings?\b/],
  ['mookata', /mookata|moo ?ka ?ta|mu ?kratha/], ['tomyum', /tom ?ya?u?m/],
  ['shawarma', /shawa?rma/], ['kebab', /kebab/], ['mandi', /\bmandh?[iy]\b/],
  ['pizza', /pizz/], ['pasta', /pasta|spaghet/], ['burger', /burger/], ['taco', /\btacos?\b|mexican/], ['fishchips', /fish (?:&|and|n) chips/], ['steak', /steak/], ['barbecue', /\bbbq\b|barbe[cq]|brisket|smokehouse/],
  ['crab', /\bcrabs?\b|ketam|shell ?out/], ['breakfast', /brunch|breakfast/],
  ['matcha', /matcha/], ['boba', /boba|bubble tea|tealive|milk tea/], ['tehtarik', /\bteh\b|kopitiam/], ['cendol', /cendol/], ['bingsu', /bingsu|shaved ice|\bais kacang/], ['waffle', /waffle/], ['icecream', /gelato|ice ?cream|aiskrim|froyo/],
  ['donut', /do(?:ugh)?nuts?/], ['cake', /\bcakes?\b|\bkek\b|patisserie/], ['bread', /sourdough|\bbread|loaf/], ['croissant', /croissant|pastr/],
]
/** Taman and Bukit are often only the name of a neighbourhood. */
const OUTINGS: [Example, RegExp][] = [
  ['waterfall', /waterfall|air terjun|\blata\b|jeram/], ['hike', /\bhik(?:e|ing)|\btrail|^bukit\b|gunung|mountain/], ['beach', /beach|pantai|island|pulau|snorkel/],
  ['aquarium', /aquari/], ['zoo', /\bzoo\b|safari|wildlife|bird park|deer|alpaca/], ['farm', /\bfarm|ladang|orchard|strawberry/], ['camping', /camp(?:ing|site)?\b|glamping/],
  ['waterpark', /water ?park|splash/], ['themepark', /theme park|amusement park|funfair/], ['cinema', /cinema|movie|\bgsc\b|\btgv\b|wayang/], ['bowling', /bowl(?:ing)?\b/], ['badminton', /badminton/],
  ['karaoke', /karaoke/], ['arcade', /arcade|(?<!board ?)\bgames?\b/], ['boardgame', /board ?game|escape room/], ['climbing', /climb|boulder/], ['skating', /skat(?:e|ing)|\brink\b/], ['gokart', /kart/],
  ['archery', /archery|memanah/], ['pottery', /pottery|ceramic|\bclay|workshop|\bart jam|paint/], ['spa', /\bspa\b|massage|onsen|sauna/], ['swimming', /swim|\bpool\b|hot spring/], ['golf', /golf/], ['cycling', /cycl|\bbik(?:e|ing)/],
  ['museum', /museum|muzium|galler|galeri|exhibit/], ['market', /market|pasar|bazaa?r/], ['bookshop', /\bbook|librar|perpustakaan/], ['mosque', /mosque|masjid|surau/], ['temple', /temple|kuil|tokong/], ['mall', /\bmall\b|shopping/],
  ['picnic', /picnic|piknik/], ['park', /\bpark\b|taman (?:awam|bunga|negara|rekreasi|rimba)|garden|botani|\blake\b|tasik/],
]
const BY_FOOD: Record<Food, Example[]> = {
  malay: ['nasicampur', 'nasilemak', 'satay'], indian: ['bananaleaf', 'roticanai', 'biryani'], chinese: ['dimsum', 'charkwayteow', 'wantan'], japanese: ['sushi', 'ramen', 'udon'], korean: ['bibimbap', 'koreanbbq'],
  thai: ['tomyum'], arab: ['mandi', 'kebab'], western: ['steak', 'pasta'], grill: ['barbecue', 'steak'], burger: ['burger', 'friedchicken'], pizza: ['pizza', 'pasta'], seafood: ['seafood', 'ikanbakar'],
  street: ['streetfood', 'market', 'satay'], bakery: ['croissant', 'bread', 'cake'], dessert: ['icecream', 'waffle', 'cake'], coffee: ['coffee'], cats: ['cat'], games: ['boardgame', 'coffee'],
}
const BY_SORT: Record<Sort, Example[]> = { food: ['nasicampur', 'streetfood', 'seafood'], cafe: ['coffee'], activity: ['park', 'market', 'hike', 'beach'], date: ['beach', 'park', 'waterfall'] }

/** The same place always gets the same one. */
const pick = (from: Example[], id: string) => {
  let n = 0
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0
  const there = from.filter((k) => PHOTOS[k])
  return there[n % there.length]
}

/** `loose` is true when nothing says what an outing is: then the photo stands for a day out, and names no kind of place. */
export function exampleKey(p: Place): { key: Example; loose: boolean } {
  const eats = p.category === 'food' || p.category === 'cafe'
  // What the person wrote, then the name, then what Google calls it.
  for (const said of [p.cuisine, p.name, p.type]) {
    const t = fold(said)
    const hit = t && (eats ? NAMED : [...OUTINGS, ...NAMED]).find(([k, re]) => PHOTOS[k] && re.test(t))
    if (hit) return { key: hit[0], loose: false }
  }
  const food = foodOf(p)
  return { key: pick(food ? BY_FOOD[food] : BY_SORT[sortOf(p)], p.ids[0]), loose: !food }
}

const made = new Map<string, Picture>()
export function exampleOf(p: Place): Picture {
  const { key, loose } = exampleKey(p)
  const says = !loose ? PHOTOS[key]![0] : p.category === 'food' ? 'a meal out' : p.category === 'cafe' ? 'a cafe' : 'a day out'
  let pic = made.get(says + key)
  if (!pic) {
    const [, by, file] = PHOTOS[key]!
    pic = { src: `./examples/${key}.webp`, fit: 'photo', example: says, credit: by, page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}` }
    made.set(says + key, pic)
  }
  return pic
}
