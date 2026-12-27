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
