# Handover

For the next person or AI that works on Dekat. Written 28 December 2026. The live version is `main`.
The Insights page, the refreshed look and the fixes from an audit came with #21, which the owner asked to release on 28 December 2026.

**This repo is public, and holds everything needed to carry on.** The one thing it leaves out is the owner's own data: the
link to their sheet and the places in it. The owner gives the link in the prompt below.

## Prompt to paste into the next AI

Copy everything in the box and put in the link to the sheet.

```text
You are taking over "Dekat", my personal web app. Repo: https://github.com/KamalHazriq/dekat-mana (public).
Live: https://kamalhazriq.github.io/dekat-mana/
My Google Sheet: <paste the link here>

What it is: a progressive web app for my iPhone and laptop. It shows my wishlist of food, cafes, activities and date
ideas, nearest first, on a map. The list lives in my own Google Sheet. I add places by sharing a link from TikTok, YouTube
or Google Maps, or by typing in the sheet.

Before you change anything, read these files in the repo, in this order:
1. HANDOVER.md  (state, decisions, traps, how to test and release)
2. README.md    (what it does, set-up, the sheet, what is sent to whom)
3. PRODUCT.md and DESIGN.md  (who it is for, and the design rules)
Everything else you need is in the repo too, including the tests.

Rules that always hold:
- The repo is public. Never put my sheet's link, my list or real place names from it, my notes, my email, my location,
  any key or a connect code in code, tests, commits or pull requests. Use made-up places in tests and pictures.
- Free only. Do not add anything that costs me money or needs a card. Optional paid extras stay off unless I add a key.
- My sheet is the database. Do not change my sheet's data without asking me. Only touch the tabs named in the README.
- Do not delete my data, and ask me before anything that cannot be undone.
- Test before you release: unit tests, type check, a real browser at phone and laptop size, and the iPhone check on
  GitHub. Do not release on a red check without knowing why it is red.
- Tell me the truth: what you tested, what you did not, and what went wrong.

How I like to work:
- I write short messages, often by voice, so guess the sensible meaning and get on with it. Ask only when you truly need me.
- Answer in plain, short English. Say what I have to do, step by step, with the exact button names.
- I want it simple yet useful, interactive, with pictures of places, light and dark mode, and not "AI slop".
  I like the glass look it has now, with a choice of colours. I do not like anything that feels like a game.
- I care a lot about speed and about scrolling on my iPhone.

Start by telling me, in a few lines, what state the app is in and what you suggest next. Then wait for my request.
```

## Where things stand

Everything up to #29 is merged, and every merge to `main` goes live by itself.

| Thing | State |
| --- | --- |
| App on `main` | On GitHub Pages. #18 was checked on the live site. #21 was not, because that session's network could not reach it: do that first |
| Unit tests | 692 pass, and 6 for the shop bot (`python -m unittest scripts/shops_test.py`, needs pillow) |
| iPhone check (Safari on a simulator) | Passed on #21 to #25 and #27, each as it was merged. On #27: 40 scroll, 0 stuck. On #29 it was red: 35 scroll and 2 stuck beside stops of the whole page for up to 59 seconds, then the same screens passed 42 of 42 in a short try. The owner chose to go live. It cannot draw the map, so the map was looked at in WebKitGTK |
| Script in the owner's sheet | Up to date. The owner published version 8 on 30 December 2026 at 20:20 UTC, and says it is `apps-script/Code.gs` as on `main` at `639f0d4` (#27). The session that wrote this line could not look at it in Google |
| Owner's phone connected to the sheet | **Not confirmed.** They have been told the steps, and have not said it is done |
| Claude key and Google Maps key | Not added by the owner, as far as is known. Both are optional and cost money |

### Waiting for the owner

1. Open Dekat and tap **New version ready. Tap to update**.
2. Connect the phone: in the sheet on a computer, **Dekat > Connect a phone > Open Dekat and connect**, scan with the
   iPhone, copy the connect code, **Share > Add to Home Screen**, open the new icon, **Connect my Google Sheet**, paste.
   Until this is done, **Share this list** does not appear, and TikTok links cannot fill in the form or bring a cover.
3. Make the Shortcut on the iPhone: **Settings > Share from other apps to Dekat**. Then share 3 to 5 real links and say what goes wrong.
4. Fix the pin of a cave that was matched to a temple nearby. The owner knows which: open it, tap **Fix it**.
5. Compare a drive time with Google Maps now and then, and say if it is far off.

### Never tested, so do not claim it works

- **Sharing from another app.** Nobody has made the Shortcut on an iPhone: the steps come from what others wrote, and the names of the buttons may differ. The script
  for it is in the sheet since 30 December 2026, but nobody has said yet that it takes a link there, or that it reads the real YouTube. The first try by the owner is the test.
- How smooth it is on a real iPhone. Only the simulator and a phone-sized browser were used.
- The whole path with the owner's own phone connected to the real sheet.
- A real Claude key (trending, looking up hours) or a real Google Maps key.
- Two real people sharing one list. It was tested with stand-ins.
- Two real phones that write about one place in the same moment, on the real sheet. The script's stamps were tested with stand-ins for Google.
- Whether the drive times are right in general. They were compared with one real Google Maps route: Dekat said about 15
  minutes where Google said 16.

## How it was built, in order

All of it between 26 and 28 December 2026. The pull requests hold the details.

| PR | What it brought |
| --- | --- |
| #1 to #3 | The list by distance, then a redesign around a map with pictures and light and dark |
| #4 to #7 | Connecting the sheet with a link, a QR code or a paste. Syncing with the owner's own tabs. Filling a place in from a link |
| #8 to #13 | Visits with stars and dates, Pick for me, Discover, search beyond the list, the diary, safer offline use |
| #14, #16 | The iPhone could not scroll some screens. Fixed, and the simulator check was added so it cannot come back unseen |
| #15 | Kinds of food, opening hours, sending places, choosing together, sharing the list, planning a day |
| #17 | The glass look in five colours, and a much faster app |
| #18 | Times with usual traffic, km on every place, bigger pins, cards that rise under a mouse, a solid header while scrolling |
| #21 | Insights, a calmer look, minutes on far places too, the fixes of the audit, forms that can be pulled down, and rules for which code may run |
| #27, #29 | Sharing a link from TikTok, YouTube or Google Maps straight to Dekat, then shorter steps for the Shortcut |
| After #29 | What the pins mean, a drawing on every tag, a picture for every place, **TikToks**, **Menu** and **Photos** on each page, and the shop bot |
| After #21 | A button for a photo in the message after a visit, and more room with very large letters |

## The audit of December 2026

The back end and the front end were read through, and each fault was shown with a failing test or a run in a browser before it was fixed.
`test/audit.test.ts`, `test/connect.test.ts` and `test/browser/audit.cjs` hold those checks. What changed in how things work:

- **Taking a place off** only empties a row in the owner's tab when it still says just what the app wrote, and is the only one for that place.
  Otherwise the place is hidden and the row stays.
- **A new place** goes on the next row only when nothing is typed there. Otherwise a row is put in.
- **Words that look like a day**, such as "10-15" or "24/7", are written with an apostrophe, because Sheets would turn them into one. Days the app writes begin with the year.
- **The table grows** by a row or a column when it is full. Google refuses to write past the edge.
- **New names in the owner's tabs** are for the owner to decide about. A shared person's key is refused for that.
- **An add whose answer was lost** is remembered (`tried` in the saved list), so Undo tells the sheet as well.
- **Two windows** keep each other's waiting changes, and a window never writes over a list that another one has opened.
- **`unkept`** in the snapshot is true while a change could not be kept on the phone, because it is full.
- **A different sheet** is asked about before the app moves to it.

Known and left as it is:

- All GitHub Pages sites of one account share one address, so any page published there can read what Dekat keeps in the browser. Do not publish other people's code under it.
- A row can be missed when the owner sorts or deletes rows by hand at the very moment a change is written. Google's lock does not cover editing by hand.

## What the owner decided

- **Free only.** In their words, "i just want free changes as its for me to use". So live traffic was left out and the
  usual-traffic estimate stays. TomTom's pricing page speaks of a free monthly allowance without a card, but it needs an
  account, and whether it covers live traffic was not confirmed.
- **The Google Sheet stays the database.** Firebase and Neon were looked at. They only make sense with many separate accounts.
- **GitHub Pages** on a public repo hosts it. The repo's name comes from the owner.
- **Look:** they were shown seven designs, A to G. They liked A, B and most of all E (glass), and wanted a choice of
  colours. They disliked C as "too gamey".
- **Closed places stay in the list** and say so. They are never hidden.
- **Minutes lead, with km under them.** Both were asked for.
- **TikTok:** paste a link and the form fills itself in, and every field can be changed.
- **As few steps as possible.** In their words, "i want it to be less human steps as possible to make it easy". So a shared link is sent
  without opening Dekat, and a plain place is added without a question. A wrong one has to be easy to undo, so keep Undo in sight.
- **What they typed is never emptied.** Undo of a shared link takes a link out of their own tab only when Dekat wrote it there (`took` in `Code.gs`).
- **A friend who gets the plain link must not reach the owner's sheet.** Checked on the live site: they get 11 sample
  places and no request goes to any sheet. Only **Share this list** gives access, one link for each person, and each
  can be stopped.

## How it fits together

React 19, TypeScript, Vite 6, Tailwind 4, MapLibre 6. No router, no backend of its own, no account. The README has a table of
files. This is what it does not say.

- **`src/main.tsx`** picks the mode: `sheet` (connected), `file` (a list file was opened), `sample` (a new visitor) or
  `preview`. **`src/App.tsx`** holds the pages and is by far the largest file.
- **`src/data/store.ts`** keeps the last read of the sheet and a queue of changes. Changes show at once, survive a restart and are sent
  later. `Backend` in `src/data/backend.ts` is what every mode implements.
- **`apps-script/Code.gs`** is the only server, and runs in the owner's sheet. It answers nobody without the key inside the connect code.
  A friend has a key of their own. A friend cannot start anything that costs money, or manage other people.
- **Two devices:** `src/data/merge.ts` puts together what two of them wrote. The script gives every row a stamp of what it says about visits
  (`stamp_` in `Code.gs`). A change to a visit carries the stamps of the reading it was made from (two, for a place that was saved twice), and the
  script refuses it with `changed` when a row says something else by then. The app then reads again and puts both together, nine times at most for each change. In 1,600 visits that four phones wrote in the
  same moment, 183 were lost without it and none with it. An older script gives no stamps and an older app sends none: both work, without this.
- **Columns** are found by heading. The app's table is the tab `places (1)`. What it may change is listed in `EDITABLE`, and
  what belongs to one person in `PERSONAL`.
- **Kept on the phone:** settings and the list in `localStorage` under `dekat.`, pictures in IndexedDB (`dekat`, table `pictures`).
  Safari and the Home Screen app do **not** share this, so the Home Screen app is connected separately.
- **Links shared from other apps** (`src/data/drops.ts`, and the part "links from the share menu" in `Code.gs`): an iPhone Shortcut opens the script's address with
  `?drop=<key>&link=<link>`. That key (`DROP`) only works there, and no other key works there, because an address is easier to see than the rest. The script keeps the link
  in a script property, never in a tab, and gives them to the owner's app with `sync`. The app reads each link once a reading of the sheet has come in, and
  sends `dropped` after the places. A place that was added without asking carries the link's id, and the script leaves it out when another phone has dealt with that link. What a person picked is always written.
  With an older script there are no such links, and nothing of this shows. Posting from a Shortcut does not work, because Google answers with a redirect, so it is a plain request.
  The Shortcut has one action, because the script also takes a link that is not encoded. A ready-made Shortcut to tap is not possible for free: Apple's `shortcuts sign` asks for a Mac that is signed in to iCloud, and GitHub's is not.
- **What makes a place clear enough** is `isClear` in `src/data/autofill.ts`. In 4,400 made-up posts 1,360 were clear, and one of them was wrong. None of those posts had an ordinary shop tagged, so what `servesPeople` costs is not known. With 3 of 10 shops taken out of the
  directory about 3 in 100 were, nearly always another shop of the same name in the same area. A building that a post was filmed in, and a shop that is only named on the way
  ("5 minutes from", "but it was full"), are never clear: `isBuilding`, `passedBy`, `isDoubtful`, `servesPeople`, `isGathering` and `pointsElsewhere` in `src/lib/words.ts` are lists of words, so a new way of saying it can get through. Loosen it only with a measurement.
- **Travels in links after `#`:** connect codes, sent places, choosing together. It never reaches a server.
- **Updates:** the service worker waits (`registerType: 'prompt'`). People see the new version only after they tap the notice.
- **Drive times:** OSRM at `routing.openstreetmap.de` gives the time on an empty road, and that is what is stored.
  `src/lib/traffic.ts` adds what is usual for the hour when it is read. The service is free and shared, so be gentle with it.
- **Pictures**, in order: the owner's own photo, a TikTok's cover (needs the sheet), a Wikipedia photo for sights, the business's
  Facebook page picture. When there is no photo, the one from the shop's own website goes before a logo, and an example of the dish or the
  outing comes last and says so (`exampleOf`). Each place is asked about once. Raise `LOOK` in `src/data/pictures.ts` when looking gets better, and
  places that came up empty are asked about once more.
- **The shop bot** (`scripts/shops.py`, `.github/workflows/shops.yml`) runs on the 3rd of each month, or by hand under **Actions > Shop bot > Run
  workflow**. It reads the websites of the shops in the public directory, never the owner's list, and keeps the address of a picture and of a menu. It
  asks robots.txt first and leaves out Facebook, Instagram, TikTok, Google, Grab and foodpanda, whose rules forbid it. What it finds goes to the
  branch `shop-data`, and `deploy.yml` puts that file in the app. In December 2026 the directory had 12,377 shops with a website, on 8,195 pages. GitHub turns
  a schedule off after 60 days without a change to the repo: turn it on again on that page. **It has never run for real yet.**
- **Search by name** reads `public/places/klang-valley.txt`, 78,000 places from Overture Maps. `hours.txt` beside it is made by
  `scripts/hours.mjs` from OpenStreetMap.

## Traps, each learned the hard way

**iPhone and speed**

- Safari uses no styles at all while one stylesheet is still to come that was asked for before the first ones were in use. The map brings one of its
  own, so `App.tsx` asks for the map only once the app's are in use. The iPhone check never answers for the map, and says so when the styles are missing.
- An iPhone never scrolls a box that lets touches through (`pointer-events: none`), even when the finger is on something inside it that does not (WebKit bug
  183870). The fix is `.sheet-grip` in `src/index.css`. Do not tidy it away. Only the simulator check catches this.
- Tags on the map: every place has one, and the nearest win where there is no room (`src/map/tags.ts`). A drive nobody has worked out shows its distance, never minutes.
- `backdrop-filter` is worked out again for every frame that something moves over it. Only the pane and the tab bar have it, and the
  pane turns to paint once it covers the map (`data-covers`).
- Rows do not use `content-visibility`: off the screen it took their names away from VoiceOver, and scrolling was not faster with it.
- The list listens once for the mouse (`src/map/hot.ts`) and marks rows by attribute. A listener or state for each row made scrolling almost
  three times as much work.
- Work out nothing heavy for each row on each draw. `saysFood` keeps its answers for this reason.

**Data and matching**

- Loosening the match between a place and a business page brings the wrong shop's picture. In a trial most of the extra matches were
  wrong, such as the mall or the shop next door. `pageOf` in `src/data/directory.ts` is strict on purpose.
- Example photos come from Wikimedia Commons, which allows about 50 downloads in 10 minutes and then asks for a wait. Keep to it.
- Free pictures are nearly used up: about 4 in 10 of the owner's places have one. Most small shops have no free picture online, and many Facebook
  pages have a blank one. More will come from the owner's own photos and TikTok covers, not from more searching.
- A pin with low confidence may be on the wrong place. `astray()` in `src/lib/places.ts` finds these, and the app says "The pin may be wrong".
- Read a date typed in the sheet with care: with a tick it is the day they went, without one it is the day they plan to go.

**Terms and limits**

- Google's terms do not allow its routes, places or hours beside a map that is not Google's. They show only inside Google's own card, with the owner's key.
- TomTom publishes averages for Kuala Lumpur, but the page is "All rights reserved". Its table was not copied. The curve in `traffic.ts`
  was drawn by hand to agree with the published averages.
- TikTok has no official way to read a post. `Code.gs` reads the public page, so this can break without warning.
- Wikimedia answers `429` when it is asked too often from a shared server. Stop asking when it does.

**GitHub**

- The iPhone check needs a Mac from GitHub and often waits for one. With none to be had it ends red without a single step ("not acquired by Runner"): nothing was tested. It asks for an Intel Mac, which is easier to get than `macos-latest`; by hand you can choose. Before #18 passed it failed three times without opening the app: a page that did not open in time,
  no Mac to be had, and a simulator that took over two minutes to start. It now waits longer and tries again. **Read the log before blaming the app:** a
  full run lists every screen and ends with a line like `dist: 25 scroll, 0 stuck, 7 with nothing to scroll`.
- Changed `test/iphone/scroll.mjs`? Try it first with `NODE_PATH=$(npm root -g) node test/iphone/rehearse.cjs`. It runs the whole check in Chromium in two minutes, and shows
  mistakes in the check itself. It says nothing about Safari.
- Looking into one fault on the iPhone? A short try takes minutes: **Actions > iPhone > Run workflow**, with `only` set to the screens, such as `Discover,Insights`, and `times` to how often each is opened and closed.
  Its log has a line that begins with `TIME` for each opening. It is never a pass: it says so in its name and in its last line, and a pull request always runs the whole check. The rehearsal takes the same as `ONLY` and `TIMES`.
- A run that says "the page did not answer" on screen after screen: look at "the page stood still" near the end of the log first, and at the lines that begin with `INSIDE`. They show what Safari was in the middle of when the page
  had been silent for half a minute. On 28 December 2026 the page stood still for two to ten minutes just after a screen opened (Area, Discover or Insights), in the version that was live as well, and then went on. The app's own code was not
  it: opening Discover is 19 ms of work in Chromium. The Mac was: three times out of three `mediaanalysisd` stood at the top of its programs with 143 to 176% of a processor, and 286 to 556 programs waited for four processors.
  That is a new iPhone going through its photo library. Since then the workflow stops it, after the iPhone has started (stopped before, the iPhone never got ready), and the log says how busy the Mac was before the first page and at the end. The first run with it passed, on a Mac
  that still had 471 programs waiting at the start and 126 at the end. With hundreds waiting, a page that did not answer says nothing about the app. The check also takes a picture only when something went wrong.
- It runs only when `src/`, `index.html`, `test/iphone/` or its own workflow changes. A change to text files alone skips it.
- Tailwind looks for class names in every text file of the repo, this one too. So a change to words alone can make a new build, and people
  then see the update notice for nothing. Compare the names in `dist/assets` with the live ones before a merge.
- Old branches could not be deleted from the last session (HTTP 403). The owner may delete them. All were merged but three:
  `claude/touch-tests` holds touch tests for a browser from a separate testing session. They were written before the glass look (#17), and are
  worth a look before writing new ones. `claude/iphone-scroll` is an early copy of the iPhone check. `claude/iphone-repeat` was an
  experiment and says so.

## Working on it

```sh
npm install
npm run dev          # opens with sample places
npm test             # unit tests, including Code.gs against a stand-in for Google
npm run typecheck
npm run build
```

Tests with a date or an hour in them need the right time zone. In a browser test set `timezoneId: 'Asia/Kuala_Lumpur'`.
Replace the road service with a stand-in in tests, so the free one is left alone.

### Before a release

1. Unit tests, type check and build.
2. The browser checks below, and your own eyes on screenshots at 390 x 844 and 1440 x 860, light and dark.
3. Changed colours or glass: `contrast.cjs` in all five colours. At least 4.5 to 1.
4. Changed the list or the map: compare the speed with the live version on a processor slowed down four times.
5. Search the change for private data: real place names from the list, the sheet's id, an email, a key. **Do this before the commit and stop if it finds anything.**
   In #18 a real place name was pushed as an example in a test, because the commit did not wait for the scan. It was replaced within minutes.

### Browser checks

In `test/browser`, all with made-up places. They need Python 3, curl, and Playwright with Chromium installed globally. On Windows use WSL.

```sh
test/browser/run.sh bash all.sh                              # everything without arguments, about six minutes. "bad" must be 0
test/browser/run.sh node audit.cjs far                       # one part of the audit's checks: removed typing offline guess sheets first far full swipe photo offer letters lands keys discover stage
test/browser/run.sh node letters2.cjs plans                 # letters at twice the size: inbox ideas plans
test/browser/run.sh node stress.cjs tap-phone 7               # broken tap-phone tap-laptop clock abroad roads offline access policy large, and the seed for the tapping
test/browser/run.sh node insights.cjs phone day              # the Insights page: phone finger laptop day links nowhere sizes
test/browser/run.sh node look.cjs                            # the pin guide, a picture for every place, TikToks, Menu and Photos
test/browser/run.sh node spots.cjs open full                 # several places on one spot of the map: open full look large beside
test/browser/run.sh bash shapes.sh                           # five shapes of screen, and the smallest with text at 200%
test/browser/run.sh node shapes.cjs small 320 568 light red  # one shape: name, width, height, scheme, colour, glass, size of text
test/browser/run.sh node contrast.cjs blue-glass dark        # looks: red blue green pink black, with -glass or -solid
test/browser/run.sh node speed.cjs 4173 4183                 # against another build, which you serve on the second port
test/browser/run.sh node perf.cjs                            # sliding the day on Insights with a slow processor
SKIP_BUILD=1 test/browser/run.sh ...                         # when the last build is still right
NODE_PATH=$(npm root -g) node test/browser/live.cjs          # the live site after a release. Also live-glass.cjs
```

`update.cjs` needs the build of the live version in `test/browser/out/old`: build `main` in a worktree and copy its `dist` there. `axe-core` is a test-only
dependency (MPL-2.0) and is not in the build.

`many.cjs` makes the list of 150 made-up places that Insights needs, and `shot.cjs` takes one picture of one page. The part `far` uses the real
map, so it needs a way to `tiles.openfreemap.org`. Four cores draw about two or three pages at a time. With more, checks run out of time and it is not the app's fault.

`sheet.ts` runs the real `Code.gs` over made-up tabs. `roads.cjs` stands in for the road service. `update.cjs` checks that a phone with an older version finds
the new one. Pictures go to `test/browser/out`, which git ignores. The contrast check waits until cards stand still, and measures only words that are wholly in sight.

A larger set of checks ran on the owner's real list, so it is not here. Until it is written again with made-up places, try these by hand:

- The list: opening a list file, filters, the food kinds, search, and coming back to where you were.
- The map: tapping a pin, choosing an area by hand, the route.
- Visits: stars, dates, words, Undo, the diary, "Did you go?" after directions.
- Discover: saving with one tap and by swiping, Undo, saving something found by searching.
- No signal: opening, changing something, and the change being sent later. GPS switched off or refused.
- The sheet: a connect link, a new name typed in a tab, ticks and stars going both ways, taking a place off, a wrong or old key.

### Releasing

1. Branch, commit, push, and open a pull request.
2. Wait for **Checks**, and for **iPhone** when it runs.
3. Squash and merge. Every merge to `main` puts the app live by itself, in about a minute.
4. Check that the live page asks for the same `assets/index-*.js` as your build, then try the live site.
5. Tell the owner to open Dekat and tap **New version ready. Tap to update**.

### Changing the script in the sheet

The sheet has the script as of `639f0d4`, published on 30 December 2026. `git diff 639f0d4 -- apps-script/Code.gs` shows what has changed since. A merge does **not** update the sheet.
After changing `apps-script/Code.gs`, put the new `Code.gs` in the folder where the owner's laptop has the connector and run `node connect.mjs` there, then write the new commit and day here and in
the table at the top. It uses a `Code.gs` beside it before the one in the repo. The address and the connect code stay the same. The app must keep working with an older script,
because the two are never updated together: see `src/data/bridge.ts` for how an action the script does not have is handled.

`google-sign-in.json` and `state.json` in that folder are private. Never read out, copy or commit them.

## Ideas that are left

Nothing here is promised. The first is worth the most.

1. **Better drive times.** Collect a few real comparisons from the owner and adjust the curve in `src/lib/traffic.ts`.
2. Haiku's trending search is built but unproven, because it needs the owner's own key at about 5 US cents a look.
