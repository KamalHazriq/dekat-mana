import { fold, type Place } from './places'

export type Food =
  | 'malay' | 'indian' | 'chinese' | 'japanese' | 'korean' | 'thai' | 'arab' | 'western' | 'grill' | 'burger' | 'pizza' | 'seafood' | 'street'
  | 'bakery' | 'dessert' | 'coffee' | 'cats' | 'games'

/** In the order they are offered. The words are looked for in what the sheet, Google and the name say. */
export const FOODS: { value: Food; label: string }[] = [
  { value: 'malay', label: 'Malay' },
  { value: 'indian', label: 'Indian and mamak' },
  { value: 'chinese', label: 'Chinese' },
  { value: 'japanese', label: 'Japanese' },
  { value: 'korean', label: 'Korean' },
  { value: 'thai', label: 'Thai' },
  { value: 'arab', label: 'Middle Eastern' },
  { value: 'western', label: 'Western' },
  { value: 'grill', label: 'Grill and steak' },
  { value: 'burger', label: 'Burgers and chicken' },
  { value: 'pizza', label: 'Pizza and pasta' },
  { value: 'seafood', label: 'Seafood' },
  { value: 'street', label: 'Street food' },
  { value: 'bakery', label: 'Bakery' },
  { value: 'dessert', label: 'Dessert' },
  { value: 'coffee', label: 'Coffee and tea' },
  { value: 'cats', label: 'Cat cafe' },
  { value: 'games', label: 'Games cafe' },
]
const LABELS = new Map(FOODS.map((f) => [f.label.toLowerCase(), f.value]))
export const foodLabel = (f: Food) => FOODS.find((x) => x.value === f)!.label

/** The first that fits wins, so "nasi kandar" is Indian before "nasi" is Malay, and "roti canai" is never a bakery. */
const RULES: [Food, RegExp][] = [
  ['cats', /\bcats?\b|catfe|kucing|meow|\bneko\b/],
  ['games', /\bgaming\b|board ?games?|nintendo|e-?sports?\b/],
  ['thai', /\bthai|tom ?ya?u?m|mookata|moo ?ka ?ta|som ?tam|boat noodle|\bsiam/],
  ['korean', /korea|bulgogi|bibim|tteok|topokki|kimchi|[gk]imbap|jjajang|samgye|\bseoul\b/],
  ['japanese', /japan|sushi|ramen|\budon|\bsoba\b|izakaya|donburi|omakase|yakiniku|yakitori|tempura|teppan|takoyaki|\bunagi|katsu|\bbento|okonomi|gyudon/],
  ['indian', /\bindian?\b|mamak|kandar|banana leaf|daun pisang|b[ei]?r[iy]+ya?ni|beriani|briani|roti canai|tandoor|\bnaan|chapati|\bto?sai|\bdosa|punjab|chettinad|curry house/],
  ['arab', /\barab|middle east|\bmandh?[iy]\b|kebab|shawa?rma|leban|turk|yemen|syria|persia|hummus|mediterr/],
  ['pizza', /pizz|pasta|spaghet|italia|trattoria|lasagn/],
  ['burger', /burger|chicken tender|fried chicken|\bwings?\b|hot ?dog|fast food|^chicken$|chicken restaurant|korean fried/],
  ['seafood', /seafood|makanan laut|ikan bakar|\bcrabs?\b|ketam|lobster|oyster|shell ?out|udang|prawn/],
  ['grill', /\bbbq\b|barbe[cq]|brisket|grill|steak|smokehouse|\bribs\b|churrasc/],
  ['chinese', /chinese|dim ?sum|hot ?pot|steamboat|\bmala\b|dumpling|wan ?tan|wonton|bak kut|hainan|szechuan|sichuan|hong ?kong|taiwan|yong tau|pan ?mee|hakka|cantonese/],
  ['street', /street food|food court|bazaa?r|night market|pasar malam|hawker|lok ?lok|food truck|medan selera/],
  ['dessert', /dessert|gelato|ice ?cream|aiskrim|waffle|bingsu|cendol|churro|chocolate|coklat|mochi|froyo|yogurt|crepe|pudding/],
  ['bakery', /baker|\bbake(?!d)|baking|\bcakes?\b|\bkek\b|croissant|sourdough|pastr|patisserie|do(ugh)?nuts?|dough|cookie|\bbread|loaf|\boven\b|bagel|pretzel|confection/],
  ['malay', /malay|\bnasi\b|\bsatay|\bsate\b|masakan|kampung|\bwarung|\bgerai\b|\bsoto\b|laksa|lontong|rendang|\bmee (rebus|bandung|kari|goreng)|sambal|gulai|asam pedas|patin|indones|padang|penyet|gepuk|bakso|restoran kak\b|ayam goreng/],
  ['western', /western|american|european|french|spanish|mexican|\btacos?\b|british|fish (&|and|n) chips|\bchops?\b|bistro|brunch|breakfast|fine dining|\bdiner\b/],
  ['coffee', /coffee|\bkopi|kohi\b|\bcafe|\bkafe|latte|espresso|roaster|\bbrew|matcha|\bteh\b|\btea\b|boba|barista|kopitiam/],
]
const ruleOf = (text: string): Food | '' => {
  const t = fold(text)
  return t ? (LABELS.get(t) ?? RULES.find(([, re]) => re.test(t))?.[0] ?? '') : ''
}

/** Whether Google's word for a place is about eating at all. "Hindu Temple" beside a burger shop means the wrong place was found. */
export function saysFood(type: string): boolean {
  let yes = eats.get(type)
  if (yes === undefined) {
    yes = ruleOf(type) !== '' || /restaurant|food|eat|dining|kitchen|\bbar\b|\bpub\b|cater|juice|\bdeli|canteen|market/.test(fold(type))
    eats.set(type, yes)
  }
  return yes
}
/** There are only a few dozen of Google's words, and they are asked about for every line drawn. */
const eats = new Map<string, boolean>()

export const isFoodPlace = (p: Pick<Place, 'category'>) => p.category === 'food' || p.category === 'cafe'

/** What kind of food a place is for: what the person wrote first, then Google's type for it, then its name. '' when nothing says. */
export function foodOf(p: Pick<Place, 'category' | 'cuisine' | 'type' | 'name' | 'matchedName'>): Food | '' {
  if (!isFoodPlace(p)) return ''
  // "Coffee" was filled in for every cafe, so it says no more than "cafe" does.
  const written = p.cuisine === 'Coffee' ? '' : ruleOf(p.cuisine)
  if (written) return written
  for (const said of [p.type, p.name, p.matchedName]) {
    const f = ruleOf(said)
    if (f && f !== 'coffee') return f
  }
  return p.category === 'cafe' || [p.cuisine, p.type, p.name].some((s) => ruleOf(s) === 'coffee') ? 'coffee' : ''
}

/** The kinds in this list, the most common first, with how many. */
export function foodsIn(places: Place[]): { value: Food; label: string; count: number }[] {
  const n = new Map<Food, number>()
  for (const p of places) {
    const f = foodOf(p)
    if (f) n.set(f, (n.get(f) ?? 0) + 1)
  }
  return FOODS.flatMap((f) => (n.has(f.value) ? [{ ...f, count: n.get(f.value)! }] : [])).sort((a, b) => b.count - a.count)
}
