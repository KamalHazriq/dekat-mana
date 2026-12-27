/** How a finger gets to every screen. Each starts from a fresh app. */
import { wait } from './lib.mjs'
const btn = (o, n) => o.page.getByRole('button', { name: n }).first()
const place = async (o, n) => { // By search, so any place can be opened.
  await o.tap(o.page.getByPlaceholder('Search any place')); await o.page.keyboard.insertText(n); await wait(700)
  await o.page.keyboard.press('Enter'); await wait(300)
  await o.tap(o.page.locator('.sheet-body li button').first(), n); await wait(600)
}
const add = async (o) => { await o.tap(btn(o, /^Add$/)) }
const settings = async (o) => { await o.tap(btn(o, 'Settings')) }
const tab = async (o, n) => { await o.tap(btn(o, n)); await wait(500) }
const paste = async (o, text) => { await o.page.evaluate((t) => navigator.clipboard.writeText(t), text); await o.tap(btn(o, 'Paste a link')); await wait(1500) }
const L = 'Tempat 1'
// A row that slides sideways, pulled until the wanted button is in view.
export const slide = async (o, n) => { const b = btn(o, n), all = btn(o, 'Every kind'); await all.waitFor({ state: 'attached' }); const { height: h } = o.page.viewportSize(); for (let i = 0; i < 8 && !((y) => y > 60 && y < h - 120)((await o.spot(all)).y); i++) await o.swipe(24, h - 130, 0, -Math.min(90, h - 200), { hold: 60 }); for (let i = 0; i < 8 && !(await o.spot(b)).ok; i++) { const { x, y } = await o.spot(b), w = Math.min(o.page.viewportSize().width, 350) + 20; await o.swipe(x > 0 ? w - 60 : 60, y, x > 0 ? -180 : 180, 2, { hold: 60 }) } await o.tap(b) }
export const others = async (o) => { await o.tap('Plan and share') }
export const together = async (o) => { await others(o); await o.tap(btn(o, /Choose together/)); await o.tap(btn(o, /^Deal/)); await wait(400) }
export const swipeAll = async (o, side) => { for (let i = 0; i < 12 && await o.page.locator('dialog[open]').getByRole('button', { name: side, exact: true }).count(); i++) { await o.tap(o.page.locator('dialog[open]').getByRole('button', { name: side, exact: true })); await wait(350) } }
export const dayout = async (o) => { await others(o); await o.tap(btn(o, /Plan a day out/)) }
export const tick = async (o, n) => { for (let i = 0; i < n; i++) await o.tap(o.page.locator('dialog[open] li label').nth(i)) }
// The names with no location stand at the very end of the list; the filter for dates makes that short.
export const ideas = async (o) => { await o.tap(btn(o, o.ideas ?? 'Activities')); for (let i = 0; i < 40 && !(await btn(o, /^Choose (a place|places)$/).count()); i++) { const h = o.page.viewportSize().height; await o.swipe(24, h - 130, 0, -(h - 130) * 0.7) } await o.tap(btn(o, /^Choose (a place|places)$/)); await wait(1200) }
export const GROUPS = {
  list: {
    'nearby half': async () => {},
    'nearby full': async (o) => { const { height: h } = o.page.viewportSize(); await o.swipe(30, h - 110, 0, -Math.min(420, h - 150), { hold: 90 }) },
    'nearby low': async (o) => { await o.page.getByLabel('Show more or less of the list').first().isVisible() && await o.tap(o.page.getByLabel('Show more or less of the list').first()) },
    'been latest': (o) => tab(o, 'Been'),
    'been best': async (o) => { await tab(o, 'Been'); await o.tap('Best rated') },
  },
  search: {
    'search ideas': (o) => o.tap(o.page.getByPlaceholder('Search any place')),
    'search results': async (o) => { await o.tap(o.page.getByPlaceholder('Search any place')); await o.page.keyboard.insertText('warung'); await wait(1200) },
    'search none': async (o) => { await o.tap(o.page.getByPlaceholder('Search any place')); await o.page.keyboard.insertText('zzzqqq'); await wait(1200) },
    'search far': async (o) => { await o.tap(o.page.getByPlaceholder('Search any place')); await o.page.keyboard.insertText('aeon'); await wait(2500) },
    'find page (search)': async (o) => { await o.tap(o.page.getByPlaceholder('Search any place')); await o.page.keyboard.insertText('aeon'); await wait(2500); await o.tap(o.page.locator('.sheet-body li button').first()); await wait(500) },
  },
  place: {
    'place photo': (o) => place(o, 'Rekaan 0 '.trim() && String(o.names.photo)),
    'place no photo': (o) => place(o, o.names.plain),
    'place no pin': (o) => place(o, o.names.nopin),
    'place been': (o) => place(o, o.names.been),
    'place fixing': async (o) => { await place(o, o.names.plain); await o.tap(btn(o, /Move the pin/)) },
    'edit': async (o) => { await place(o, o.names.plain); await o.tap('Edit or remove') },
  },
  sheets: {
    'settings': settings,
    'add empty': add,
    'add typed': async (o) => { await add(o); await o.tap(o.page.getByLabel('Or type its name')); await o.page.keyboard.insertText('Kedai Baru Sekali'); await wait(900) },
    'add maps link': async (o) => { await add(o); await paste(o, 'https://www.google.com/maps/place/Kedai+Cuba+Sahaja/@3.0733,101.6067,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d3.0733!4d101.6067') },
    'add tiktok link': async (o) => { await add(o); await paste(o, 'https://www.tiktok.com/@made.up/video/7999999999999999999') },
    'area': (o) => o.tap(o.page.locator('h1 button')),
    'connect form': async (o) => { await settings(o); await o.tap('Connect my Google Sheet') },
    'plan': async (o) => { await place(o, o.names.plain); await o.tap('Plan a day') },
  },
  decide: {
    'pick for me': async (o) => { await o.tap(btn(o, /Pick/)) },
    'pick lets go': async (o) => { await o.tap(btn(o, /Pick/)); await o.tap('Let’s go'); await wait(700) },
    'visit': async (o) => { await place(o, o.names.plain); await o.tap('I’ve been') },
    'visit again': async (o) => { await place(o, o.names.been); await o.tap('I went again') },
    'visit edit': async (o) => { await place(o, o.names.been); await o.tap(btn(o, /^You went/)) },
    'rate run': async (o) => { await tab(o, 'Been'); await o.tap(btn(o, /^Rate \d/)) },
  },
  discover: {
    'discover food': (o) => tab(o, 'Discover'),
    'discover cafes': async (o) => { await tab(o, 'Discover'); await o.tap('Cafes') },
    'discover activities': async (o) => { await tab(o, 'Discover'); await o.tap('Activities') },
    'discover dates': async (o) => { await tab(o, 'Discover'); await o.tap('Dates') },
    'swipe': async (o) => { await tab(o, 'Discover'); await o.tap('Swipe') },
    'find page': async (o) => { await tab(o, 'Discover'); await o.tap(o.page.locator('.sheet-body li button').first()); await wait(500) },
  },
  food: {
    'food row': (o) => o.tap('Food'),
    'food not said': async (o) => { await o.tap('Food'); await slide(o, /^Not said/) },
    'food run': async (o) => { await o.tap('Food'); await slide(o, /^Not said/); await o.tap('Say what it is') },
    'hours': async (o) => { await place(o, o.names.plain); await o.tap(btn(o, /opening hours|Change the hours/)) },
    'ideas run': ideas,
    'ideas somewhere else': async (o) => { await ideas(o); await o.tap('Somewhere else') },
  },
  others: {
    'plan and share': others,
    'together deal': async (o) => { await others(o); await o.tap(btn(o, /Choose together/)) },
    'together cards': together,
    'together sent': async (o) => { await together(o); await swipeAll(o, 'Yes') },
    'together both': async (o) => { await together(o); await swipeAll(o, 'Yes'); await o.tap('Pass them this phone'); await o.tap('I have the phone'); await swipeAll(o, 'Yes') },
    'day out choose': dayout,
    'day out plan': async (o) => { await dayout(o); await tick(o, 4); await o.tap(btn(o, /^Put 4 in order/)); await o.page.locator('ol[aria-label^="Your stops"]').waitFor({ timeout: 15000 }) },
    'send places': async (o) => { await others(o); await o.tap(btn(o, /Send places/)) },
  },
  friends: {
    'share this list': async (o) => { await o.tap('Close'); await others(o); await o.tap(btn(o, /Share this list/)) },
    'a link for them': async (o) => { await o.tap('Close'); await others(o); await o.tap(btn(o, /Share this list/)); await o.tap(o.page.getByLabel('Their name')); await o.page.keyboard.insertText('Rekaan'); await o.tap(o.page.getByLabel('Your name')); await o.page.keyboard.insertText('Contoh'); await o.tap('Make their link'); await wait(800) },
  },
  first: { 'first run': async () => {}, 'first settings': settings, 'first connect': (o) => o.tap('Connect my Google Sheet') },
  sheet: {
    'connected phone': async (o) => {},
    'connected settings': async (o) => { await o.tap('Close'); await settings(o) },
    'share': async (o) => { await o.tap('Close'); await settings(o); await o.tap('Share from TikTok straight to Dekat') },
    'another phone': async (o) => { await o.tap('Close'); await settings(o); await o.tap('Connect another phone') },
    'review names': async (o) => { await o.tap('Close'); await o.tap('Review') },
    'discover on': async (o) => { await o.tap('Close'); await tab(o, 'Discover') },
  },
}
