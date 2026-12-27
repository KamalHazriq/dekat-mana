import { fold, type Place } from './places'

/**
 * Many date ideas are a thing to do, not a place: "Bowling", "Aquarium". These are
 * the words to look for in the directory of real places, in English and Malay,
 * with the slips people make when they type.
 */
const IDEAS: [RegExp, string[]][] = [
  [/bowl/, ['bowl', 'bowling']],
  [/movie|cinema|wayang|filem/, ['gsc', 'tgv', 'cinema', 'cinemas', 'mbo', 'dadi']],
  [/kara?[ou]?ke|kerok|karouk/, ['karaoke', 'ktv', 'red box']],
  [/water ?park|taman air/, ['waterpark', 'water park', 'water theme', 'sunway lagoon', 'splash']],
  [/fun ?fair|theme park|taman tema/, ['theme park', 'funfair', 'sunway lagoon']],
  [/national museum|muzium negara/, ['muzium negara', 'national museum']],
  [/wax/, ['wax', 'red carpet']],
  [/museum|muzium/, ['muzium', 'museum', 'gallery']],
  [/pusat sains|science/, ['pusat sains', 'science centre', 'petrosains', 'science discovery']],
  [/pasar seni|central market/, ['central market', 'pasar seni']],
  [/aquari/, ['aquaria', 'aquarium']],
  [/hik|mendaki|trail/, ['hiking', 'trail', 'bukit kiara', 'bukit gasing', 'broga', 'forest']],
  [/beach|pantai/, ['pantai', 'beach']],
  [/picnic|piknik/, ['botanical', 'taman tasik', 'taman botani', 'lake gardens', 'lake park', 'park']],
  [/pottery|clay|tembikar/, ['pottery', 'ceramic', 'ceramics', 'clay']],
  [/paint|lukis|melukis/, ['art jamming', 'jamming', 'painting', 'paint', 'art studio']],
  [/arcade/, ['arcade', 'timezone', 'game centre', 'amusement']],
  [/ice ?skat|ice rink/, ['ice skating', 'ice rink', 'icescape', 'skating']],
  [/roller/, ['roller', 'skate', 'skating']],
  [/golf/, ['driving range', 'mini golf', 'golf']],
  [/\bpool\b|billiard|snooker/, ['pool', 'snooker', 'billiard']],
  [/swim|renang/, ['swimming', 'kolam renang']],
  [/haunted|hantu/, ['haunted', 'horror', 'escape room']],
  [/escape/, ['escape room', 'escape']],
  [/stargaz|planetari|bintang/, ['planetarium', 'observatory', 'planetarium negara']],
  [/stadium/, ['stadium']],
  [/exercis|gym|senaman/, ['gym', 'fitness', 'sports complex']],
  [/grocer/, ['grocer', 'supermarket', 'hypermarket']],
  [/cruise/, ['cruise', 'boat']],
  [/bak(e|ing)/, ['baking', 'bake', 'cooking class', 'culinary']],
  [/zoo/, ['zoo']],
  [/kart/, ['karting', 'go kart']],
  [/climb/, ['climbing', 'boulder']],
  [/farm|ladang/, ['farm', 'agro']],
]

/** What to look for. A known idea is looked for as a thing to do; anything else, such as "Ikea", may be a place already. */
export function wordsFor(name: string): { words: string[]; thing: boolean } {
  const known = IDEAS.find(([re]) => re.test(fold(name)))
  return { words: known ? known[1] : [name.trim()], thing: Boolean(known) }
}

/** Ideas still without a place, that nobody has said can be done anywhere. A trip abroad is not one spot, so it is not asked about. */
export const placeless = (places: Place[]): Place[] => places.filter((p) => p.lat === null && !p.anywhere && !p.visited && p.category !== 'travel')
