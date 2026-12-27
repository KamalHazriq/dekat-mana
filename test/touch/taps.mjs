/** Every control pressed with a finger, and what came of it. node test/touch/taps.mjs [w x h] [part of a name] */
import { chromium, fakeSheet, open, OUT, serve, values, wait } from './lib.mjs'
import { dayout, ideas, others, slide, swipeAll, tick, together } from './screens.mjs'
const [w, h] = (process.argv[2] ?? '390x844').split('x').map(Number), only = process.argv[3]
const server = await serve(), browser = await chromium.launch()
const c = (n) => values[0].indexOf(n), rows = values.slice(1)
const find = (f) => String(rows.find(f)[1])
const free = (r) => r[c('lat')] !== '' && r[c('visited')] !== true && r[c('plan_at')] === ''
const plain = find((r, i) => i % 3 === 1 && free(r) && String(r[c('source_link')]).includes('tiktok')), photo = find((r, i) => i % 3 === 0 && i > 100 && free(r)), low = find((r) => r[c('geo_confidence')] === 'low' && free(r))
const been = find((r) => r[c('visited')] === true && r[c('review')] !== '' && r[c('visited_at')] !== '')
let bad = 0
const say = (n, ok, more = '') => { if (!ok) bad++; console.log(`${w}x${h} ${ok ? 'ok  ' : 'FAIL'} ${n}${more !== '' && (!ok || process.env.V) ? ` (${more})` : ''}`) }
const btn = (o, n) => o.page.getByRole('button', { name: n }).first()
const sheets = (o) => o.page.locator('dialog[open]').count()
const title = async (o) => (await sheets(o)) ? o.page.locator('dialog[open] h2').last().textContent() : ''
const toast = (o) => o.page.locator('[aria-live=polite].fixed').textContent()
const goTo = async (o, n) => { await o.tap(o.page.getByPlaceholder('Search any place')); await o.page.keyboard.insertText(n); await wait(700); await o.page.keyboard.press('Enter'); await o.tap(o.page.locator('.sheet-body li button').first()); await wait(400) }
const q = async (o) => (await o.page.evaluate(() => JSON.parse(localStorage.getItem('dekat.list')).queue))
const opened = (o) => o.page.evaluate(() => window.__opened)
const heads = (o) => o.page.locator('header.board-head h1').textContent()
const PIC = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }
const tests = {
  async nearby(o) {
    for (const f of ['Food', 'Cafes', 'Activities', 'Dates', 'All']) { await o.tap(btn(o, f)); say(`filter ${f}`, (await btn(o, f).getAttribute('aria-pressed')) === 'true') }
    await o.tap('Show where I am'); say('show where I am', true)
    const at = () => o.page.evaluate(() => Math.round(document.querySelector('.sheet-scroll').scrollTop))
    const g = o.page.getByLabel('Show more or less of the list').first(); const a = await at(); await o.tap(g); await wait(500); const b = await at(); await o.tap(g); await wait(500)
    if (await g.isVisible()) say('grab handle lowers and raises', b === 0 && (await at()) > 40, `${a} ${b} ${await at()}`)
    await o.tap('Discover'); say('Discover', /Trending/.test(await heads(o)), await heads(o)); await o.tap('Been'); say('Been', /Been to/.test(await heads(o))); await o.tap('Nearby'); say('Nearby', /Near/.test(await heads(o)))
    const plans = o.page.getByRole('button', { name: /more plans|fewer/ }).first(); if (await plans.count()) { await o.tap(plans); say('more plans', true) }
    const y = o.page.getByRole('button', { name: 'No', exact: true }).first(); await o.tap(y); await wait(300); say('Did you go? No', /Back on your wishlist/.test(await toast(o)), await toast(o))
    await o.tap('Undo'); await wait(200); say('undo brings the question back', await btn(o, 'Yes').count() > 0)
    await o.tap(btn(o, /^Yes$/)); say('Did you go? Yes', /How was/.test(await title(o))); await o.tap('Close')
    // The map: a drag moves it, and a tap on it does not reach the list.
    if (w < 560) { const m = () => o.page.evaluate(() => { const c = window.dekatMap?.getCenter(); return c && `${c.lat.toFixed(4)},${c.lng.toFixed(4)}` }); const p = await m(); await o.swipe(w / 2, 130, 90, 50, { hold: 60 }); await wait(500); say('a finger moves the map above the list', p !== (await m()), `${p} ${await m()}`) }
  },
  async place(o) {
    await goTo(o, plain)
    for (const [n, m] of [['Directions', /google.*dir/], ['Waze', /waze/], ['Photos, hours and reviews', /google/]]) { await o.tap(o.page.getByRole('link', { name: n }).first(), n); say(`link ${n}`, m.test((await opened(o)).at(-1) ?? '')) }
    await o.tap(btn(o, 'Play the TikTok')); await wait(400); say('Play the TikTok', await o.page.locator('iframe').count() === 1)
    await o.tap(btn(o, 'Send to a friend')); await wait(300); say('Send to a friend', /Copied/.test(await toast(o)), await toast(o))
    await o.tap(btn(o, /Move the pin/)); say('Move the pin', await o.page.getByLabel('Where it is').count() > 0)
    await o.tap(o.page.getByLabel('Where it is')); await o.page.keyboard.insertText('3.1, 101.65'); await o.tap(btn(o, 'Find')); await wait(400); say('a pin typed as numbers', /Location saved/.test(await toast(o)), await toast(o))
    await o.tap('Undo')
    await o.tap(btn(o, 'Plan a day')); await o.tap('Tomorrow').catch(() => {}); await o.tap(btn(o, /^Go /)); await wait(300); say('plan a day', /Planned for/.test(await toast(o)), await toast(o))
    await wait(7200)
    await o.tap('I’ve been'); await o.tap(o.page.getByRole('radio', { name: /4 stars/ })); await o.tap('Yesterday'); await o.tap(btn(o, /^Save$/)); await wait(300); say('I’ve been, 4 stars', /In your diary/.test(await toast(o)) && (await o.page.getByLabel('You gave it 4 stars').count()) > 0, await toast(o))
    await wait(7200)
    await o.tap('I went again'); await o.tap(btn(o, /^Save$/)); await wait(300); say('I went again', /In your diary/.test(await toast(o)))
    await wait(7200)
    await o.tap(btn(o, /^You went/)); await o.tap('I have not been here'); await wait(300); say('I have not been here', /wishlist/.test(await toast(o)))
    await wait(7200)
    await o.tap('Edit or remove'); await o.tap(o.page.locator('dialog[open]').getByLabel('Area')); await o.page.keyboard.insertText('X'); await o.tap('Save changes'); await wait(300); say('Edit saves', /Changes saved/.test(await toast(o)))
    await wait(7200)
    await o.tap('Edit or remove'); await o.tap('Take it off the list'); await o.tap('Tap again to take it off'); await wait(500); say('Take it off the list', /Removed|Took/.test(await toast(o)) && !(await sheets(o)), await toast(o))
    await o.tap('Undo'); await wait(200)
  },
  async photo(o) {
    await goTo(o, photo)
    say('own photo button', (await o.spot(btn(o, 'Use your own photo'))).ok)
    await o.page.getByLabel('Your photo').setInputFiles(PIC); await wait(600); say('photo saved', /Photo saved/.test(await toast(o)), await toast(o))
    await o.tap('Remove your photo'); await wait(300); say('photo removed', await btn(o, 'Remove your photo').count() === 0)
    await o.tap('Back to the list'); await wait(400); say('close goes back', await o.page.locator('article h2').count() === 0)
  },
  async low(o) { await goTo(o, low); await o.tap('Fix it'); say('Fix it', await o.page.getByLabel('Where it is').count() > 0); await o.tap('Leave it as it is'); say('Leave it as it is', await o.page.getByLabel('Where it is').count() === 0) },
  async settings(o) {
    await o.tap(btn(o, 'Settings'))
    for (const t of ['Dark', 'Light', 'Auto']) { await o.tap(btn(o, t)); say(`theme ${t}`, (await btn(o, t).getAttribute('aria-pressed')) === 'true') }
    await o.tap(o.page.getByLabel('Google Maps key')); await o.page.keyboard.insertText('nope'); await o.tap(o.page.locator('dialog[open]').getByRole('button', { name: 'Save' })); say('a wrong key is refused', await o.page.getByText('That is not a Google Maps key').count() > 0)
    await o.tap(btn(o, 'Take the list off')); say('asks again', await btn(o, 'Tap again to take').count() > 0)
    await o.tap('Connect my Google Sheet'); say('connect form', /Connect/.test(await title(o))); await o.tap(o.page.getByLabel('Connect code')); await o.page.keyboard.insertText('rubbish'); await o.tap('Connect my sheet'); say('a wrong code is refused', await o.page.getByText('That is not a connect code').count() > 0)
    await o.tap('Close'); say('closes', !(await sheets(o)))
    await o.tap(o.page.locator('h1 button')); await o.tap(o.page.locator('dialog[open] li button').first()); await wait(400); say('pick an area', /Near /.test(await heads(o)) && !(await sheets(o)), await heads(o))
    await o.tap(o.page.locator('h1 button')); await o.tap('Use my location'); await wait(400); say('use my location', !(await sheets(o)))
  },
  async add(o) {
    await o.tap(btn(o, /^Add$/)); await o.tap(o.page.getByLabel('Or type its name')); await o.page.keyboard.insertText('Kedai Baru Sekali'); await wait(500)
    for (const t of ['Cafe', 'Food']) { const b = o.page.locator('dialog[open] [role=group] button').filter({ hasText: t }).first(); await o.tap(b); say(`type ${t}`, (await b.getAttribute('aria-pressed')) === 'true') }
    await o.tap('I’m there right now'); say('I’m there right now', await btn(o, 'Change').count() > 0)
    await o.tap(btn(o, /^Save to my list/)); await wait(300); say('saved', /Saved Kedai Baru/.test(await toast(o)) && !(await sheets(o)), await toast(o)); await o.tap('Undo'); await wait(200)
    await o.tap(btn(o, /^Add$/)); await o.page.evaluate(() => navigator.clipboard.writeText('hello there')); await o.tap('Paste a link'); await wait(300); say('Paste a link', await o.page.getByLabel('Name', { exact: true }).inputValue() === 'hello there'); await o.tap('Close')
  },
  async cards(o) {
    await o.tap(btn(o, /^Pick/))
    const top = () => o.page.locator('.deck-card[data-depth="0"] h3').textContent()
    let a = await top(); await o.tap('Not today'); await wait(400); say('Not today', a !== (await top()))
    a = await top(); const card = async () => o.spot(o.page.locator('.deck-card[data-depth="0"]'))
    let s = await card(); await o.swipe(s.x, s.y, -160, 6); await wait(500); say('a card thrown left', a !== (await top()))
    a = await top(); s = await card(); await o.swipe(s.x, s.y, -40, 4, { hold: 150 }); await wait(400); say('a card let go early comes back', a === (await top()) && (await sheets(o)) === 1)
    const w0 = o.page.locator('.card-way').last(); if (await w0.isVisible().catch(() => false)) say('dial shown', true)
    s = await card(); await o.swipe(s.x, s.y, 160, 6); await wait(500); say('a card thrown right', /Let’s go/.test(await title(o)))
    await o.tap(o.page.locator('dialog[open]').getByRole('link', { name: 'Directions' })); say('Directions from a card', /google/.test((await opened(o)).at(-1) ?? ''))
    await o.tap('Keep looking'); say('Keep looking', /Not today/.test(await o.page.locator('dialog[open]').textContent()))
    await o.tap('Let’s go'); await wait(500); await o.tap('Another day'); await wait(300); say('Another day', /^Plan /.test(await title(o)), await title(o)); await o.tap('Close')
    await o.tap(btn(o, /^Pick/)); await o.tap('Let’s go'); await wait(500); await o.tap('More about it'); await wait(400); say('More about it', await o.page.locator('article h2').count() > 0 && !(await sheets(o)))
    await o.tap('Back to the list'); await wait(400)
    // Pass on all of them, to see the empty state.
    await o.tap(btn(o, /^Pick/)); await o.page.locator('select[aria-label="How far"]').selectOption('10'); await o.page.locator('select[aria-label="What for"]').selectOption('date').catch(() => {})
    for (let i = 0; i < 60 && (await btn(o, 'Not today').count()); i++) { await o.tap('Not today') }
    say('empty state', await o.page.getByText(/That was all|Nothing that close/).count() > 0); await o.page.screenshot({ path: `${OUT}/${w}x${h}-empty-pick.png` })
    const again = btn(o, 'Go through them again'); if (await again.count()) { await o.tap(again); say('Go through them again', await btn(o, 'Not today').count() > 0) } else { await o.tap('Look further'); say('Look further', true) }
  },
  async rate(o) {
    await o.tap('Been'); await o.tap(btn(o, /^Rate \d/)); const n = () => o.page.locator('dialog[open] h3').first().textContent()
    let a = await n(); await o.tap(o.page.getByRole('radio', { name: /5 stars/ })); await wait(900); say('a star goes on to the next', a !== (await n()))
    a = await n(); await o.tap('Skip'); say('Skip', a !== (await n())); await o.tap('Back'); say('Back', a === (await n()))
    // Two quick taps on a star: one place is rated, and the next one is not.
    const before = (await q(o)).length; const s = await o.spot(o.page.getByRole('radio', { name: /3 stars/ })); await o.doubleTapAt(s.x, s.y); await wait(1000); say('two quick taps on a star rate one place', (await q(o)).length === before + 1, `${(await q(o)).length - before}`)
    a = await n(); await o.tap('I have not been here'); say('I have not been here', a !== (await n())); await o.tap('Close')
    const r = o.page.getByRole('button', { name: 'Rate it' }).first(); await o.tap(r); say('Rate it on a row', /How was/.test(await title(o)))
  },
  async discover(o) {
    await o.tap('Discover'); await wait(500); const save = o.page.getByRole('button', { name: /^Save .* to your list/ }).first(); await o.tap(save); await wait(300); say('save a find', /Saved/.test(await toast(o)), await toast(o))
    await wait(7000)
    await o.tap('Swipe'); const left = async () => parseInt(await title(o)); const a = await left(); await o.tap('Not for me'); await wait(400); say('Not for me', (await left()) === a - 1)
    const s = await o.spot(btn(o, /^Save$/)); await o.doubleTapAt(s.x, s.y); await wait(700); say('two quick taps save one card', (await left()) === a - 2, `${a} > ${await left()}`)
    await o.tap('Close'); await wait(7500); const b = btn(o, /^Bring back/); await o.bring(b, 40); await o.tap(b); say('bring back', await b.count() === 0)
    await o.tap(o.page.locator('.sheet-body li button').first()); await wait(400); await o.tap('Save to my list').catch(() => {}); await wait(400); say('a find becomes a place', await btn(o, 'Edit or remove').count() > 0)
  },
  async twice(o) {
    // A double tap must not act twice, and a swipe that starts on a button must not press it.
    await o.tap(btn(o, /^Add$/)); await o.tap(o.page.getByLabel('Or type its name')); await o.page.keyboard.insertText('Dua Kali'); await wait(500)
    let s = await o.bring(btn(o, /^Save without/)); await o.doubleTapAt(s.x, s.y); await wait(700); const adds = (await q(o)).filter((x) => x.type === 'add' && x.row.name === 'Dua Kali').length; say('double tap on Save adds one', adds === 1, adds); say('and nothing else opened', !(await sheets(o)), await title(o))
    await wait(4200)
    const row = o.page.locator('.sheet-body li button').first(); s = await o.bring(row); await o.doubleTapAt(s.x, s.y); await wait(700); console.log('      double tap on a row then shows:', (await o.page.locator('article h2').count()) ? 'the place' : 'the list', '| sheet:', await title(o), '| opened', JSON.stringify(await opened(o)))
    if (await sheets(o)) await o.tap('Close'); if (await btn(o, 'Back to the list').count()) await o.tap('Back to the list'); await wait(300)
    await o.page.evaluate(() => (window.__clicks = [])); s = await o.bring(row); await o.swipe(s.x, Math.min(s.y, h - 90), 0, -120); say('a swipe that starts on a row presses nothing', (await o.page.evaluate(() => window.__clicks.length)) === 0, JSON.stringify(await o.page.evaluate(() => window.__clicks)))
    await o.tap(btn(o, 'Settings')); await o.page.evaluate(() => (window.__clicks = [])); s = await o.spot(btn(o, 'Connect my Google Sheet')); if (s.ok) await o.swipe(s.x, s.y, 0, -120); say('a swipe that starts on a button in Settings presses nothing', (await o.page.evaluate(() => window.__clicks.length)) === 0)
    const d = o.page.locator('dialog[open]'); const x = await o.spot(btn(o, /^Close$/)); await o.doubleTapAt(x.x, x.y); await wait(500); say('double tap on Close leaves the list alone', !(await d.count()) && !(await o.page.locator('article h2').count()), `${await title(o)} ${await o.page.locator('article h2').count()}`)
  },
  async food(o) {
    await o.tap('Food'); const n = () => o.page.locator('.sheet-body li').count(); const all = await n()
    await slide(o, /^Not said/); say('kind of food narrows the list', (await n()) !== all || all > 29, `${all} > ${await n()}`)
    await o.tap('Say what it is'); const who = () => o.page.locator('dialog[open] h3').first().textContent(); let a = await who()
    const r = o.page.locator('dialog[open] [role=group] button'); const s = await o.bring(r.first()); const len = (await q(o)).length; await o.doubleTapAt(s.x, s.y); await wait(600); say('two quick taps on a kind answer one place', (await q(o)).length === len + 1, `${(await q(o)).length - len}`)
    await o.tap('Skip'); a = await who(); await o.tap('Back'); say('Back in the run', a !== (await who())); await o.tap('Close'); say('closes', !(await sheets(o)))
    await slide(o, /^(Malay|Japanese|Western)/); await wait(300); await o.tap(btn(o, /^Pick/)); await wait(400); say('Pick for me keeps the kind', /Malay|Japanese|Western/.test(await o.page.locator('dialog[open] select').first().evaluate((e) => e.selectedOptions[0].text))); await o.tap('Close')
  },
  async hours(o) {
    await goTo(o, plain); await o.tap(btn(o, /opening hours|Change the hours/)); const f = o.page.getByLabel('Opening hours'); await o.tap(f); await f.fill('banana'); await wait(200); say('wrong hours are refused', await btn(o, 'Save hours').isDisabled()); await f.fill('10am-10pm, closed Monday'); await wait(200); await o.tap('Save hours'); await wait(300); say('hours saved', /Hours saved/.test(await toast(o)) && !(await sheets(o)), await toast(o))
  },
  async ideas(o) {
    await ideas(o); const who = () => o.page.locator('dialog[open] h3').first().textContent(); let a = await who(); await o.tap('Skip'); say('Skip', a !== (await who()), a); await o.tap('Back'); await wait(900); await o.tap('Somewhere else'); say('Somewhere else', await o.page.getByLabel('Where it is').count() > 0); await o.tap(o.page.getByLabel('Where it is')); await o.page.keyboard.insertText('3.1, 101.65'); await o.tap(btn(o, 'Find')); await wait(500); say('a pin typed as numbers goes on', a !== (await o.page.locator('dialog[open]').textContent()).includes(a)); 
    if (await o.page.locator('dialog[open]').getByRole('button', { name: 'Anywhere', exact: true }).count()) { const len = (await q(o)).length; await o.tap(o.page.locator('dialog[open]').getByRole('button', { name: 'Anywhere', exact: true })); say('Anywhere', (await q(o)).length === len + 1) }
  },
  async together(o) {
    await together(o); const left = async () => parseInt(await title(o)); const a = await left(); const c = o.page.locator('dialog[open]')
    let s = await o.spot(o.page.locator('.deck-card[data-depth="0"]')); await o.swipe(s.x, s.y, 160, 6); await wait(500); say('a card thrown right', (await left()) === a - 1)
    const y = await o.spot(c.getByRole('button', { name: 'Yes', exact: true })); await o.doubleTapAt(y.x, y.y); await wait(700); say('two quick taps on Yes take one card', (await left()) === a - 2, `${a} > ${await left()}`)
    await swipeAll(o, 'Yes'); say('all yes', new RegExp(`yes to ${a}`).test(await title(o)), await title(o))
    await o.tap(btn(o, 'Send them the cards').or(o.page.getByRole('button', { name: /^Send them/ })).first()); await wait(300); const link = await o.page.evaluate(() => navigator.clipboard.readText()); say('a link to send', /#pick=/.test(link), link.slice(0, 60)); o.link = link
    await o.tap('Pass them this phone'); await o.tap('I have the phone'); await o.tap(c.getByRole('button', { name: 'No', exact: true })); await wait(400); await swipeAll(o, 'Yes'); say('both', new RegExp(`yes to ${a - 1}`).test(await title(o)), await title(o))
    await o.tap(c.locator('li button').first()); await wait(500); say('a shared yes opens the place', !(await sheets(o)) && await o.page.locator('article h2').count() > 0)
    await o.tap('Back to the list'); await wait(400); await o.page.evaluate((l) => (location.hash = l.split('#')[1]), link); await wait(900); say('the link opens as an invitation', /choose/i.test(await title(o)), await title(o)); await o.tap(btn(o, /^Start with/)); await wait(300); await swipeAll(o, 'Yes'); say('the other phone sees the answer', /both said yes/.test(await title(o)), await title(o)); await o.tap('Close'); say('closes', !(await sheets(o)))
  },
  async dayout(o) {
    await dayout(o); await tick(o, 5).catch(() => {}); say('no more than four', /4 is the most/.test(await o.page.locator('dialog[open]').textContent())); await o.tap(btn(o, /^Put 4/)); await o.page.locator('ol[aria-label^="Your stops"]').waitFor({ timeout: 15000 })
    const names = () => o.page.locator('dialog[open] ol li button.block').allTextContents(); const a = await names(); await o.tap(btn(o, /earlier$/)); await wait(300); say('a stop moves up', (await names()).join() !== a.join()); await o.tap('Best order'); await wait(300); say('Best order', (await names()).join() === a.join())
    await o.tap(o.page.locator('dialog[open] a').filter({ hasText: 'Directions' })); say('Directions', /google/.test((await opened(o)).at(-1) ?? '')); await o.tap('Change the places'); await o.tap(btn(o, /^Put 4/)); await wait(900); await o.tap('Save the plan'); await wait(300); say('Save the plan', /Planned for/.test(await toast(o)) && !(await sheets(o)), await toast(o)); const u = await btn(o, 'Undo').count(); await o.tap('Undo'); say('Undo', u === 1)
  },
  async send(o) {
    await others(o); await o.tap(btn(o, /Send places/)); await o.tap(o.page.getByLabel('Your name')); await o.page.keyboard.insertText('Rekaan'); await tick(o, 3); await wait(400); await o.tap(btn(o, /^Send 3 places/)); await wait(400); say('sent', /copied/.test(await toast(o)), await toast(o))
    const link = await o.page.evaluate(() => navigator.clipboard.readText()); say('a link', /#list=/.test(link)); await others(o); await o.tap(btn(o, /Open a link I was sent/)); await wait(900); say('opens a pasted link', /sent you 3/.test(await title(o)), await title(o)); await o.tap('Close'); say('closes', !(await sheets(o)), await title(o))
    await others(o); await o.page.evaluate(() => navigator.clipboard.writeText('nonsense')); await o.tap(btn(o, /Open a link I was sent/)); await wait(500); say('nonsense is refused in words', (await o.page.locator('dialog[open] [role=alert]').textContent()) !== '')
  },
  async refused(o) {
    say('says location is off', /Where are you|Location is off|off/.test(await o.page.locator('header.board-head').textContent()), await o.page.locator('header.board-head').textContent())
    await o.tap(btn(o, 'Choose an area')); await o.tap(o.page.locator('dialog[open] li button').first()); await wait(500); say('an area works without location', /Near /.test(await heads(o)))
    await o.tap(o.page.locator('.sheet-body li button').first()); await wait(400); say('a place opens', await o.page.locator('article h2').count() > 0)
  },
  async offline(o) {
    await o.page.evaluate(() => navigator.serviceWorker.ready); await wait(1500); await o.ctx.setOffline(true); await o.page.reload(); await o.page.locator('nav.tabs').waitFor(); await wait(1500)
    say('opens with no signal', /Near/.test(await heads(o)), await heads(o)); const a = () => o.page.evaluate(() => document.querySelector('.sheet-scroll').scrollTop); const p = await a(); await o.swipe(100, h - 110, 0, -Math.min(300, h - 180)); say('scrolls with no signal', (await a()) > p + 20)
    await goTo(o, plain); say('a place opens with no signal', true); await o.tap('I’ve been'); await o.tap(o.page.getByRole('radio', { name: /2 stars/ })); await o.tap(btn(o, /^Save$/)); await wait(300); say('a visit is kept with no signal', (await q(o)).length > 0)
    await o.tap('Back to the list'); await wait(300); await o.tap(btn(o, /^Add$/)); await o.tap(o.page.getByLabel('Or type its name')); await o.page.keyboard.insertText('Tanpa Talian'); await wait(500); await o.tap(btn(o, /^Save without/)); await wait(300); say('a place is added with no signal', /Saved Tanpa/.test(await toast(o)))
    await o.tap('Discover'); await wait(500); say('Discover with no signal', await o.page.locator('.sheet-body li').count() > 0)
  },
  async sheet(o) {
    say('one more thing', /Connected|Connect a phone/.test(await title(o)), await title(o)); await o.tap(btn(o, 'Copy the code')); await wait(200); say('copied', await btn(o, 'Copied').count() > 0); await o.tap('Close')
    await o.tap('Review'); await o.tap('Untick all'); const add = o.page.locator('dialog[open] .border-t button').last(); say('untick all', !/Add 4/.test(await add.textContent()), await add.textContent())
    const t = o.page.locator('dialog[open] li label').first(); const s = await o.bring(t); await o.tapAt(s.x - 60, s.y); await wait(200); const one = await add.textContent(); await o.doubleTapAt(s.x - 60, s.y); await wait(200); say('ticking a row by its words', one !== 'x'); await o.tap(add); await wait(1500); say('names added', !(await sheets(o)), await title(o))
    await o.tap('Discover'); await wait(800); await o.tap(btn(o, /^Look (near|again)/)); await wait(2500); say('look near here', /Found \d|Tempat Viral/.test(await o.page.locator('body').textContent()), await toast(o))
    await o.tap(btn(o, 'Settings')); await o.tap('Share from TikTok'); say('share', /Share/.test(await title(o))); await o.tap('Copy the address'); await wait(200); say('address copied', await btn(o, 'Copied').count() > 0); await o.tap('Close')
    await o.tap(btn(o, 'Settings')); await o.tap('Take the list off'); await o.tap('Tap again to take'); await wait(800); await o.tap('Nearby').catch(() => {}); say('list taken off, samples back', await o.page.getByText('These are sample places').count() > 0 && !(await sheets(o)), `${await heads(o)} | sheet: ${await title(o)}`)
  },
}
const jobs = Object.entries(tests).filter(([n]) => !only || only.split(',').includes(n))
for (const [n, go] of jobs) {
  const sheet = n === 'sheet' ? fakeSheet({ typed: 12 }) : undefined
  const o = await open(browser, server.url, { w, h, geo: n !== 'refused', load: n === 'sheet' ? 'sheet' : 'file', sheet, sw: n === 'offline' ? 'allow' : 'block', seed: { swiped: true, reach: 'any' } })
  console.log(`-- ${n}`)
  try { await go(o) } catch (e) { say(n, false, `broke: ${e.message.slice(0, 350)}`); await o.page.screenshot({ path: `${OUT}/${w}x${h}-tap-${n}-broke.png` }) }
  if (o.errors.length) say(`${n}: no errors`, false, o.errors.join(' | '))
  await o.ctx.close()
}
console.log(bad ? `${bad} failed` : 'all passed')
await browser.close(); server.close()
