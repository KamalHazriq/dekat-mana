import { fold } from './places'

/*
 * Reading a post word by word: which words there are, which of them say nothing about a shop, and which come before a name.
 */

export interface Word {
  /** As it is compared: no capitals, no accents, no apostrophes. "&" is "and". */
  w: string
  raw: string
  /** What stands between it and the word before. */
  gap: string
}

const WORD = /[\p{L}\p{N}]+(?:['’`][\p{L}\p{N}]+)*|&/gu

export function wordsOf(text: string): Word[] {
  // Letters drawn as bold or script signs are letters all the same.
  const t = text.normalize('NFKC')
  const out: Word[] = []
  let end = 0
  for (const m of t.matchAll(WORD)) {
    out.push({ w: m[0] === '&' ? 'and' : fold(m[0]).replace(/'/g, ''), raw: m[0], gap: t.slice(end, m.index) })
    end = m.index + m[0].length
  }
  return out
}
/** The way the directory squashes a name, from words. */
export const squashWords = (words: Word[], from: number, n: number) => {
  let s = ''
  for (let i = from; i < from + n; i++) s += words[i].w === 'and' ? 'n' : words[i].w
  return s
}
/** A name never runs over the end of a line, a hashtag or a picture. */
export const breaks = (gap: string) => /[\n#]|\p{Extended_Pictographic}/u.test(gap)

/** Words that shops share with everything else. A name of nothing but these could be an ordinary sentence. */
const EVERYDAY = new Set(
  `a an and are as at be been but by can come do for from get go got had has have he her here his how i if in is it its just let like me more my new no not now of off on one only or our out over place places same see she so some spot than that the their them then there they this to too try up us was we what when where which who why will with you your yours
all also always am any around away back bad because before best better big bit both call can't cant cheap clean cool could cute day days did does done down each early eat eating else end enjoy ever every everyone everything fast favourite favorite feel few find fine first follow found free fresh friend friends full fun gem girl give gone good great guy guys happy hard hello help hey hi hidden high hit home honest hot hour house hungry job keep kid kids kind know last late later left less life little live local long look lot lots love low lunch made make man many maybe mom money month morning most much must name need never next nice night nothing old ok okay once open order other own part party people perfect pick pm price pretty quick ready real really red rest review right road room run sad safe save say share shop short show side sit slow small soft special star start stop store story street style sun super sure sweet table take talk taste tasty team thank thanks things think time tips today together tomorrow tonight top total town trip two under very viral visit wait walk want warm watch way week weekend well went white whole wife win work world worth wow year yes yesterday young
ada adik agak ajak ajar akan akhir akhirnya aku alamat anak anda antara apa area asal atas awak ayah baca bagi bagus baik baiklah baju balik bandar banyak bapa baru batu bawa bawah bayar beli belum benda bersama besar best betul biasa bila boleh bukan buka bulan buat cakap cantik cara cari cepat cerita comel cuba cuti dah dalam dan dapat dari datang dekat dengan depan dia dulu duduk emak esok family geng gerak giler gila guna habis hanya harga hari hati hujan ibu ini isteri itu jadi jalan jam jangan jap jauh je jer jom juga jugak jumpa kadang kahwin kakak kalau kali kami kat kata kau kawan kaw ke kecik kecil kena kenapa kenyang kerja kes ketat kini kita kitorang korang kosong kurang lagi lain lama lambat lapar lebih lepas lepak lokasi luar lupa macam mahal mahu mai malam mama mana mari masa masak masih masuk mata mau memang minggu minta minum muda mudah mula mungkin murah nak nama nampak nanti ni orang pagi paling panas pandai pasar pasal pedas pergi pernah pertama petang petani pilih port power pulak punya puas rasa ramai rumah rindu sahaja saja sama sambil sampai sana sangat sangap satu saya sebab sebelah sebuah sedap segar sejuk sekali selalu selepas semalam semua senang sendiri seronok siap siapa sikit simpan singgah sini situ suami suka sudah susah tahu tahun tak takde tambah tanya tapi teman tempat tengah tengok tengahari terbaik terus tiada tidak tinggal tolong tu tua tunggu turun untuk viral wajib waktu weh yang
di kat ke dkt area nama lah padu kaw terbaek sini situ finally mamak makan minum tried trying tasted visiting visited checking craving honest honestly review reviews found lunch dinner sayang birthday baby mak ayah abah guna wehh korg ku mu nya si hai assalamualaikum semua okay okey today's its im ive dont cant didnt wont youre weve lets
isnin selasa rabu khamis jumaat sabtu ahad monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december januari februari mac mei jun julai ogos oktober disember raya ramadan ramadhan merdeka christmas
black blue green yellow orange pink gold golden silver city garden park plaza square centre center corner mall market hotel hall club gym pool station court view hill river lake sea beach island tree flower moon sky king queen royal lucky original famous express delight signature premium classic modern fusion western asian chinese malay indian thai korean japanese italian arab turkish vietnamese penang ipoh melaka johor kelantan terengganu kedah sarawak sabah malaysia malaysian`.split(/\s+/),
)
/** Dishes and drinks. Many a shop is called after one, and many a post is about one. */
const DISHES = new Set(
  `nasi ayam mee mi mie bihun goreng lemak kandar kukus campur roti canai tomyam ikan bakar daging sup steak burger burgers pizza sushi ramen udon noodle noodles rice chicken chop dessert desserts cake cakes cookies ice cream kopi coffee tarik minuman makanan food foods drink drinks western
kerabu dagang ulam padprik lontong ketupat lemang rojak popiah murtabak capati naan tosai biryani briyani shawarma kebab taco tacos souffle affogato bubble yong tau foo fah lok mookata bingsu
satay sate laksa rendang sambal sotong udang ketam kerang kambing lembu kuih kek pau dimsum dim sum mala hotpot pot pan char kuey teow kway koay wantan wantan kolo hokkien curry kari asam pedas masak lemon soup sop soto bakso penyet gepuk percik tarik kosong telur egg eggs toast bread croissant croissants donut donuts waffle waffles pancake pancakes pavlova tiramisu brownie brownies cookie cheese cheesecake chocolate strawberry mango durian coconut kelapa cendol abc teh milo latte iced espresso americano mocha matcha boba milk susu juice jus air smoothie wine beer cocktail pasta spaghetti carbonara lasagna salad sandwich wrap fries wings tenders ribs lamb beef pork duck seafood salmon prawn crab squid fish tofu vegan halal spicy crispy fried grilled baked roasted steamed bbq buffet brunch breakfast dinner supper sarapan tea high set menu combo`.split(/\s+/),
)
/** Words that say a name is a shop's, before it or after it. */
const SHOP_FIRST = /^(?:restoran|restaurant|resto|warung|kedai|gerai|kafe|cafe|roti|nasi|mee|mi|ayam|satay|sate|bakso|char|kopitiam|bistro|dapur|pasar|medan|laman|chef)$/
const SHOP_LAST = /^(?:cafe|kafe|coffee|kopitiam|kitchen|bistro|bakery|eatery|dining|roasters|roastery|patisserie|restaurant|restoran|grill|bar|house|deli|pizzeria|steakhouse|gelato|creamery|diner|canteen|cuisine|corner|studio|izakaya|ramen|bbq)$/
export const isShopWord = (w: string) => SHOP_FIRST.test(w) || SHOP_LAST.test(w)

export const isDish = (w: string) => DISHES.has(w)
export const isEveryday = (w: string) => w.length < 2 || /^\d+$/.test(w) || EVERYDAY.has(w) || DISHES.has(w)

/** What comes just before the name of a place somebody went to. */
const TO = / (?:at|kat|di|dekat|ke|dkt|tried|trying|try|tryna|cuba|visit|visited|visiting|pergi|singgah|lepak|called|named|bernama|nama dia|nama|nama kedai(?: ni| dia)?|namanya|kedai(?: ni)?|checking out|check out|sampai|makan|makan di|love|review of|review|went to|go to|going to|come to|came to|back to|to|is|ialah|adalah|restaurant|cafe|kafe|from|alert|gem|found|discovered|introducing|welcome to|brought me to|jumpa|serbu|terjah|port|tempat|dalam|dari|craving|rindu|by|this is|ni) $/
/** And what comes before one that is only there to compare, or to say where to look. */
const BESIDE = / (?:next to|beside|opposite|behind|in front of|near|nearby|across from|above|below|than|vs|versus|instead of|unlike|sebelah|depan|belakang|bertentangan|berhampiran|berdekatan|dekat dengan|atas|bawah|daripada|sedap dari|best dari|murah dari|besar dari|macam|former|ex|bekas|(?:usually|always|normally|used to|selalu|biasa|biasanya|dulu)(?: \w+){0,3}) (?:the |restoran |kedai )?$/

export type Before = 'to' | 'beside' | ''
/** What the few words before a name say about it. */
export function before(words: Word[], from: number): Before {
  let s = ' '
  let i = from
  while (i > 0 && from - i < 6 && !/[\n!?.]/.test(words[i].gap)) i--
  for (; i < from; i++) s += `${words[i].w} `
  return BESIDE.test(s) ? 'beside' : TO.test(s) ? 'to' : ''
}

/*
 * A shop can be named without being what a post is about: on the way, as a landmark, because it was full, or as a warning.
 * Such a name may still be offered, but never goes on the list by itself.
 */
const FAR = String.raw`(?:minutes?|mins?|minit|min|jam|hours?|meters?|metres?|meter|km|steps?|langkah|doors?|pintu|streets?|blocks?|lorong|rumah|selang)`
/** Before the name: how far, whose, where to park or turn, not to go, and what came before or did not happen. */
const PASSING = new RegExp(String.raw`(?:^|\s)(?:${[
  String.raw`${FAR}(?: \w+){0,3} (?:from|dari|to|ke)`,
  String.raw`(?:chef|cook|owner|founder|founders|barista|baristas|manager|staff|tukang masak|tokey|tauke|pemilik|pekerja)(?: \w+){0,4}`,
  String.raw`(?:park|parks|parked|parking|parkir|meet|met|meeting|jumpa kat|jumpa di|kumpul|gather|pick up|pickup|drop off|waze|turn|turns|pusing|belok|simpang|landmark|signboard|exit|lalu|melalui|passed|passing|past)(?: \w+){0,4}`,
  String.raw`(?:walk|walked|walking|drive|jalan|jalan kaki)(?: \w+){0,2} (?:from|past|by|dari)`,
  String.raw`(?:jangan(?! lupa| lepas| risau)|jgn(?! lupa| lepas| risau)|dont(?! miss| forget| sleep)|do not(?! miss| forget)|never|not|bukan|isnt|avoid|skip|skipped|boycott|boikot|stay away|serik|taknak|tak nak|malas|benci|hate)(?: \w+){0,4}`,
  String.raw`(?:nak|nk|mahu|wanted|want|supposed|meant|planned|planning|plan|was going|were going|almost|hampir|ingat)(?: \w+){0,3} (?:to|pergi|makan|ke|go|try|di|kat|at)`,
  String.raw`(?:otw|on the way|on my way|dalam perjalanan|delivery|rider|driver|grab|selling|sell|jual|menjual|outside|luar|lobby)(?: \w+){0,4}`,
  String.raw`(?:cancel|cancelled|canceled|tak jadi|x jadi|batal|instead|failed|gagal)(?: \w+){0,5}`,
  String.raw`(?:after|before|lepas|selepas|sebelum|between|antara)(?: (?:lunch|dinner|breakfast|brunch|makan|eating|visiting|leaving|kita|we))?(?: (?:at|kat|di|from|dari))?`,
  String.raw`(?:right |just |betul betul |kat |di |dekat )?(?:behind|belakang|depan|sebelah|seberang|opposite|beside|near|nearby|next|atas|bawah|above|below|bersebelahan|berdepan|berhadapan|around|sekitar)(?: \w+){0,2}`,
  String.raw`(?:same|sister|cousin|like|as|versi|macam|style|inspired|copycat|tiru|sama|setaraf|than|vs)(?: \w+)?(?: (?:as|with|dengan|macam|by|of))?`,
  String.raw`(?:work|works|worked|working|kerja|bekerja|interview|hiring|hired|intern|resign|quit|berhenti)(?: \w+){0,4}`,
  String.raw`(?:our|my|kami|kita|saya)(?: \w+){0,2} (?:supplier|supply|customer|client|stall|booth|kiosk) (?:\w+ ){0,2}`.trim(),
].join('|')}) (?:the )?$`)
/** A day off is not a closed door. */
const DAYS = '(?:on|every|setiap|hari|isnin|selasa|rabu|khamis|jumaat|sabtu|ahad|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|\\d)'
/** After it. */
const LEFT_BEHIND = new RegExp(String.raw`^ (?:${[
  String.raw`(?:\w+ ){0,3}(?:but|tapi|tp|however|sayangnya|malangnya|unfortunately|sadly|then|pastu|lepas tu|lepastu|sebab|because|so|and|dan|jadi) (?:\w+ ){0,5}(?:full|penuh|closed|close|tutup|sold out|habis|queue|line|ramai|next door|somewhere|elsewhere|ended up|instead|sebelah|follow|walk|walked|jalan|belok|turn|decided|tukar)\b(?! ${DAYS})`,
  String.raw`(?:\w+ ){0,1}(?:full|penuh|closed|tutup|sold out|closing|dah tak|no longer|is gone|moved|pindah|bankrupt)\b(?! ${DAYS})`,
  String.raw`(?:punya |s )?(?:sebelah|next door|parking|car park|junction|simpang|traffic light|exit|roundabout)\b`,
  String.raw`(?:terus|jalan terus|belok|pusing|turn|then turn)\b`,
  String.raw`(?:tolak|rejected|fired|sacked|pecat|hiring|jawatan)\b`,
].join('|')})`)
/** Whether a name is only passed by. */
export function passedBy(words: Word[], from: number, n: number): boolean {
  let i = from
  while (i > 0 && from - i < 9 && !/[\n!?]|\.\s/.test(words[i].gap)) i--
  const left = ` ${words.slice(i, from).map((w) => w.w).join(' ')} `
  let k = from + n
  while (k < words.length && k - from - n < 12 && !/\n/.test(words[k].gap)) k++
  const right = ` ${words.slice(from + n, k).map((w) => w.w).join(' ')} `
  // "laksa from" says where it was eaten, and "moved from" does not.
  const awayFrom = /^(?:from|dari|dr)$/.test(words[from - 1]?.w ?? '') && !isDish(words[from - 2]?.w ?? '')
  return awayFrom || PASSING.test(left) || LEFT_BEHIND.test(right)
}

/** Whether a post warns against a place, says that it is gone, looks for people, or is about one's own shop. Then a person has to look. */
const DOUBTFUL = new RegExp(String.raw`(?:^|\s)(?:${[
  String.raw`(?<!no |not a )scam|scammed|(?<!tak |tk |x |takde |bukan |tanpa )tipu|tertipu|worst|never again|never going|never come|not worth|tak berbaloi|x berbaloi|serik|(?<!tak |x )menyesal|(?<!no |not |wont |never )regret|(?<!not |never )overrated|terrible|horrible|disgusting|teruk|kotor|rude|biadab|lipas|cockroach|rats?|tikus|food poisoning|poisoning|keracunan|cirit|sakit perut|racist|boikot|boycott|viral sebab|kantoi|stay away|avoid`,
  String.raw`(?:jangan|jgn|dont|do not) (?:pergi|pi|go|eat|makan|beli|waste|bazir|buang|datang|come|order)`,
  String.raw`(?:penuh|full|tutup|closed|habis|sold out)(?: \w+){0,3} (?:so|jadi|pastu|terus|then|kitorang|we|kami|singgah|pergi)`,
  String.raw`(?:ended up|next door|somewhere else|tempat lain|kedai lain|another place|instead)`,
  String.raw`(?:closing down|closed down|shut down|last day of (?:operation|operating|business)|dah tutup|tutup selamanya|tutup kedai|permanently|gulung tikar|dah takde|dah tak ada|no more|used to be|rest in peace|rip)`,
  String.raw`(?:his|her|my|our|their|own) (?:own )?(?:stall|cafe|shop|restaurant|kedai|place|business|warung|gerai)`,
  String.raw`(?:buka|bukak|open|opened|opening|berniaga)(?: \w+){0,3} (?:own|sendiri)`,
  String.raw`(?:kedai|cafe|gerai|restoran|warung) (?:saya|kami|kitorang|aku|sy)`,
  String.raw`(?:we are|were|now) hiring|vacancy|vacancies|kerja kosong|jawatan kosong|for rent|for sale|untuk disewa|untuk dijual|disewakan`,
].join('|')}) `)
export const isDoubtful = (text: string) => DOUBTFUL.test(` ${wordsOf(text).map((w) => w.w).join(' ')} `)

/** Somewhere that holds shops, or where people are: a mall, a hotel, a campus, a station. A post filmed there is seldom about it. */
const BUILDING = /\b(?:malls?|shopping|department store|plazas?|kompleks|complex|hotels?|resorts?|lodging|hostel|homestay|airbnb|inn|colleges?|kolej|universit(?:y|i)|campus|kampus|schools?|sekolah|institut(?:e|ion)?|hospitals?|medical cent(?:re|er)|klinik|clinic|stations?|stesen|lrt|mrt|ktm|monorail|transit|terminals?|airports?|lapangan terbang|towers?|menara|wisma|buildings?|bangunan|offices?|pejabat|apartments?|condo(?:minium)?s?|residen(?:ce|cy|ces|si|tial)|pangsapuri|flats?|taman perumahan|stadiums?|stadium|convention|masjid|mosques?|surau|church|temple|neighbou?rhoods?|streets?|roads?|bus stop|parking|gym|court|bandar|town|petrol|stesen minyak)\b/i
/** What a tag calls a place that serves people. Its name may well have "Hotel" or "Plaza" in it. */
const SERVES = /restaurant|restoran|caf[eé]|kafe|coffee|fast food|bakery|\bbar\b|bistro|dessert|\btea\b|diner|eatery|kopitiam|grill|noodle|museum|theme park|attraction|gallery/i
export const isBuilding = (name: string, type = '') =>
  SERVES.test(type) ? false : BUILDING.test(type) || (BUILDING.test(name) && !wordsOf(name).some((w) => isShopWord(w.w)))

/** Many stalls under one name, or something that is only there for some days. The stall is what is meant. */
const GATHERING = /\b(?:medan selera|food ?courts?|baza+rs?|pasar|markets?|fest(?:ival)?|carnival|karnival|expo|pop ?-?up|food trucks?|tapak|astaka|uptown|downtown|dewan|car boot|hall|booth|kiosk)\b/i
export const isGathering = (name: string) => GATHERING.test(name)
/** A beach, a village or a housing estate is listed wherever somebody stood, and often several times. */
const LANDSCAPE = /^(?:kg|kampung|tmn|taman|pantai|pulau|bukit|gunung|sungai|sg|tasik|teluk|tanjung|persisiran|ujung|arked|persatuan)\b|\b(?:beach|swimming pool|waterfront|air terjun|waterfall|park)\b/i
export const isLandscape = (name: string) => LANDSCAPE.test(name)
/** Whether a tag is a place that serves people. One of a kind that is not known is not: a person looks at it. */
export const servesPeople = (name: string, type: string) => (type.trim() ? SERVES.test(type) && !isGathering(type) : wordsOf(name).some((w) => isShopWord(w.w)))
/** A sentence that names one place and means another one. There are too many ways to say that for a list of them, but they share these words. */
const ELSEWHERE = /\b(?:tapi|but|instead|pula|pulak|lain(?! macam)|else|this (?:one|stall|gem|uncle|place)|yang ni|kedai (?:ni|hujung)|gerai (?:ni|pakcik)|sini|mine|someone|gave up|tak payah|don['’]?t have to|hardly|supply)\b/i
/** Someone who puts a pin before a name means that name. */
const PINNED = /[📍📌]|(?:lokasi|location)\s*:/iu
export const pointsElsewhere = (text: string) => ELSEWHERE.test(text) && !PINNED.test(text)
