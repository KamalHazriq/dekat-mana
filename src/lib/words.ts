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
