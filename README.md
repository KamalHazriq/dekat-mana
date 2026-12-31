# Dekat

The places on my wishlist, nearest first. Open it, and it shows you on a map with
the closest food, cafes and activities around you. "Dekat" is Malay for "near".
It is a working name: change it in `index.html` and `vite.config.ts`.

Four pages:

- **Nearby** is the wishlist on a map with you on it, by length of trip: on foot, within 5 km, within 15 km. The big number is minutes. **Pick for me** deals cards when nobody can decide, says why each one came up, points the way there, and learns from your stars.
- **Discover** shows places people are talking about that are not on the list. Swipe right to save one. A new look adds to the page, and what was found before stays below it.
- **Insights** answers how much of the list is in reach, and when. Choose the minutes, drag through the day, and the count, the circle around you and the list follow. Below that: where to park once for several places, what you save against where you have been, your stars beside Google's, and what is worth putting right.
- **Been** is a diary: your own stars, the days you went, and a few words for next time. Its map shows your stars.
- **Search** covers your list and beyond it. Put a name and an area together, such as "sushi sunway", then save the place or tap **I've been**.

And:

- Search goes past your list, to 78,000 places around Kuala Lumpur, and to Google's live results if you add a key.
- Food has kinds, such as Japanese, Malay or burgers, read from the name and your notes. Say what a place is once and it stays.
- Places that are closed now stay in the list and say so, with when they open. Hours come from OpenStreetMap, a TikTok's caption, a look by Claude Haiku, or you.
- A line such as "Bowling" or "Beach" has no address. The app offers the nearest real ones, or marks it as something to do anywhere.
- **Plan a day out**: two to four places in the order with the least driving, with when you would get to each and a warning if it is closed by then.
- Plan a day to go, and it stands on top of the list. After the day, or after you opened directions, the app asks "Did you go?" and fills in the date.
- **Share a post straight to Dekat** and stay in the app you are in. The next time you open Dekat it reads the link. A place that is plainly named goes on the list by itself, with **Undo**. Anything else waits in a short list, where you tap the right name. A post with several places can be ticked and saved at once.
- Or paste a TikTok, YouTube or Google Maps link and the form fills itself in: name, type, area, price, notes and the video's cover. Every field can be changed, then or later. An Instagram link is kept, and you type the name or paste the caption.
- Type a name straight into your sheet instead, and the app picks it up.
- Every place on the map can say its minutes. Zoom out or move, and the places that come into view get theirs.
- Driving time and the route for each place, then Google Maps or Waze to get there.
- Fix a pin that is wrong. Pick an area by hand when GPS is off.
- Light and dark, following your phone, or fixed to one in settings. Five colours to choose from, and the glass can be turned off.
- Opens with no signal, with the parts of the map you have already seen. Changes made offline are kept and sent later.

The list stays in your Google Sheet. **No places, sheet address or key are in
this repo**, so keep it that way: anything in the app's code can be read by
anyone who opens the app.

## Set it up

### 1. Connect the sheet, once, on a computer

You need [Node](https://nodejs.org) and the sheet's link.

```sh
cd connect
npm install
node connect.mjs "<link to your Google Sheet>"
```

It opens Google's sign-in, adds [`apps-script/Code.gs`](apps-script/Code.gs) to the
sheet and publishes it. Run it again after changing `Code.gs`: the address and the
connect code stay the same. Its Google sign-in is kept in the `connect` folder, which
git ignores. Delete `google-sign-in.json` there to sign it out.

Then, in the sheet:

1. Reload it. A **Dekat** menu appears. Choose **Connect a phone**.
2. Google asks for permission, and warns that the app is not verified, because it is
   your own script: choose **Advanced**, then continue. The approval covers all your
   spreadsheets, because Google has no smaller choice for this. The script only opens
   the tabs named below.
3. Choose **Open Dekat and connect**. The app shows a code to scan with your phone.

<details><summary>Without Node, by hand</summary>

1. In the sheet: **Extensions > Apps Script**. Replace what is there with `Code.gs` and save.
2. **Deploy > New deployment**, type **Web app**, *Execute as* **Me**, *Who has access* **Anyone**. Copy the URL.
3. Reload the sheet, choose **Dekat > Connect a phone** and paste the URL once.

</details>

"Anyone" means anyone who has the secret key inside your connect code. Without it
the script answers nothing. Treat the code like a password. **Dekat > Disconnect every
phone** makes a new key and cuts them all off at once.

### 2. Put it on your iPhone

1. Scan the code. It opens in Safari, already connected.
2. Copy the connect code it shows, then **Share > Add to Home Screen**.
3. Open Dekat from the Home Screen, tap **Connect my Google Sheet**, then **Paste the
   code**. The app on the Home Screen does not share what Safari saved.

### 3. Share straight from TikTok

On an iPhone, follow **Settings > Share from other apps to Dekat** once, with the sheet connected. It
gives you an address and the steps to make a Shortcut with it. After that: **Share**, then **Dekat**, in TikTok, YouTube,
Instagram or Google Maps, and you stay where you are.

The address has a key of its own, which can add a link and nothing else. It does not open your list. If someone else gets
it, tap **Make a new address**. On Android, Dekat is in the share menu as soon as the app is installed, and opens with the place filled in.

### Or start from a list file

Until the sheet is connected, the app can open a list file instead. It holds a copy of
the list and its pictures, and stays on the phone. Changes you make are kept, and go to
the sheet when you connect it. **Never put a list file in this repo.**

## How the sheet and the app stay in step

| Tab | Who writes it |
| --- | --- |
| `places (1)` | The app's own table: one row a place, with its pin |
| `Foodies`, `Activities`, `Date Ideas` | You. The app reads them, and writes only what you do in the app |

- **A new name in your tabs** shows up in the app. A few plainly new ones are added on
  their own. Longer lists, and names that look like a place you already have, are shown for you to check first.
- **Done** in your tab and **Been** in the app are the same tick. Stars go both ways too.
- **The date column** holds the day you went. Without a tick it is the day you plan to go. A link pasted there is left alone.
- **Going again** keeps the latest day in `visited_at` and puts the days before it in an `earlier_visits` column.
- **What you write about a visit** goes into a `review` column that the app adds to its own table. Photos you add stay on the phone.
- **A place added in the app** gets a row at the end of the right tab.
- **Your spelling stays.** Renaming a place in the app does not change the name you typed.
- **Taking a place off** deletes only rows the app wrote. Yours is hidden in the app and stays in the sheet.
- Columns are found by their headings, so you can move them.
- **Links you share** wait with the script and not in a tab, up to 40 of them, until the app has read them.

### Limits

Free Google accounts get, for a script like this, 20,000 web requests and 1,000 address
lookups a day, 6 minutes a run and 30 runs at once
([Google's table](https://developers.google.com/apps-script/guides/services/quotas)). A
sheet holds [20 million cells](https://support.google.com/drive/answer/37603). One list
and a few phones come nowhere near this. A database such as Firebase or Neon would only
start to make sense with many people, each with their own account and list.

## With other people

The button with two people on it opens these. None of them needs an account.

- **Send places** makes a link with a copy of the places you tick. Your notes, stars and visits are left out. Whoever opens it can save them to a list of their own.
- **Choose together** deals ten cards. You swipe, then the other person swipes the same ten, on your phone or from a link, and the app shows what you both said yes to.
- **Share this list** gives one person a link to your list, once the sheet is connected. They can add and change places. Each person has their own stars, words and visits, and everyone on the list can see them. Yours stay in the columns they were always in, and the others' go into a `people` column in the app's own table. **Stop** ends one person's link and nobody else's. Up to ten people.

What is sent or chosen together travels inside the link itself, after the `#`, which a
browser does not send to any server. Anyone who has the link can read it. A list you
were given opens beside your own and never mixes with it.

## Opening hours

The app comes with the hours OpenStreetMap has, which is few places here, about one in
twenty of a typical list. The rest start out as not known, and the app says nothing about them. Type them on the
place's page ("10am-10pm, closed Mon"), or let Claude Haiku look for them if you added a key
for trending places. That is one or two web searches a place, so 1 or 2 US cents, and at most 60 places a day. Google's own hours show only inside Google's card, because its terms do not
allow them beside another map.

## Trending places

Discover opens with a collection read from food guides, news and event pages on
26 December 2026. Every place links to the page it came from. Events drop out when
they end.

For a fresh list wherever you are, Claude Haiku can search the web from your sheet's script:

1. At [platform.claude.com](https://platform.claude.com/settings/keys), add a little credit and make an API key. A monthly spend limit can be set there too.
2. In the sheet, on a computer, choose **Dekat > Find trending places** and paste the key.
3. In the app, open **Discover** and tap **Look near** you.

A look is five web searches at [US$10 for 1,000](https://platform.claude.com/docs/en/about-claude/pricing)
plus a little for the reading, so about 5 US cents. It only runs when you tap, and at
most 20 times a day. The key is kept in your own private script properties: people you
share the sheet with cannot see it, and it is never sent to the phone. Claude is told
the topic, the area and the date, never your list. A place is only shown if the page it
names was really among the search results. Whether a place is halal is only as good as
that page, so check first.

## Where the ratings come from

The star with a number beside it is Google's average, as it was when the place went into
the sheet. It is not worked out from the text of reviews, and Google does not allow apps
to keep a copy of newer ones. For today's rating, add a key (below) or open the place in
Google Maps. The five stars in Been are yours alone.

## Google photos and live search

The app shows pictures without any key. A place without one of its own shows an example of its food or outing, and says so. With your own Google Maps key, each place
also shows Google's photos, opening hours and reviews, and a search also shows Google's
live results with their ratings.

1. In [Google Cloud](https://console.cloud.google.com/), make a project and add a billing account.
2. Turn on **Maps JavaScript API** and **Places UI Kit**.
3. Make an API key. Restrict it to the website `https://kamalhazriq.github.io/*` and to those two APIs.
4. In the app, open settings, paste the key under **Google photos and live search** and save.

Opening a place or finishing a search counts as one. The first 10,000 a month are free,
then it is [about US$1 for each 1,000](https://developers.google.com/maps/billing-and-pricing/pricing). Set a
daily limit on the API so that it can never go past the free amount. The key stays on
your phone and is not in this repo.

Google also has a free **Maps Demo Key** that needs no billing. It leaves out photos
and reviews that people have uploaded, so it shows little for most places here.

## What it sends, and to whom

There is no account and no tracking. To do its job the app asks these services:

| Service | What it is sent |
| --- | --- |
| OpenFreeMap | Which part of the map you are looking at |
| FOSSGIS routing | Where you are, rounded to about 100 m for the list, the map and Insights and 10 m for a route, and where the places are |
| Facebook | The page number of a business, to get its picture |
| Wikipedia | The name of an activity, to find a photo |
| OpenStreetMap | What you search for, only when you ask to look further. Also the name of a new place from your sheet, when the app's own directory and Google do not know it. With both goes where you are, to about 10 km |
| Your own script at Google | Your list, links you paste, and names or areas to find on the map |
| Shops' own websites | Nothing about you. Your phone fetches the picture a shop shows on its own website |
| TikTok | A TikTok link you paste, share or play. **TikToks** on a place's page opens a search for its name and area there |
| YouTube | A YouTube link you paste or share. Your script asks for its title and words, and the phone fetches its picture |
| Google | The place you open and what you search for, only if you added a key. **Menu** and **Photos** on a place's page open a picture search for its name and area |
| Anthropic | The topic, area and date of a trending search, or the names of places whose hours you ask for, from your own script and only if you added a key |

Searching by name uses a directory of 78,000 places around Kuala Lumpur that comes
with the app, so that search stays on the phone. See
[`public/places/README.txt`](public/places/README.txt) for where it comes from.

## What it cannot do

- It cannot alert you as you pass a place. iPhones do not let web apps run in the background.
- TikTok links: it reads the caption, the tagged place, text put on the screen, the
  subtitles and the cover. It does not watch the video, so a shop that is only seen or
  never named has to be typed in. TikTok has no official way to ask for these, so this
  can stop working.
- YouTube links: the title, the words below the video and its picture. Instagram shows posts only to people who are logged
  in, so nothing can be read there.
- A post can name a shop that shares its name with another one. The app only adds a place by itself when one plain name fits
  one spot, but the shop it does not know about is the one it can miss. So look at what it added, and tap **Undo** if it is wrong.
- An iPhone does not let a web app into the share menu by itself. That takes the one-time Shortcut.
- Driving times are for the usual traffic at that hour, not for today's. They come from the
  clear-road time of the free road service and a rough curve for the Klang Valley in
  `src/lib/traffic.ts`. Google Maps and Waze know about the jam in front of you, so expect a few
  minutes' difference.
- Not every place has a public picture. Then the photo is an example of that food or outing, and says so. Add your own from the place's page.
- It cannot show Google's, GrabFood's or Instagram's photos and menus inside the app: their rules do not let a program copy them. The buttons
  on a place's page open them instead.

## Working on it

```sh
npm install
npm run dev        # opens with sample places
npm test
npm run build
```

| Where | What |
| --- | --- |
| `src/lib` | Distance, reading the sheet's rows, finding a name in a caption, matching names, kinds of food, opening hours, the best order for a day, links that carry places, and what Insights works out (`insights.ts`) |
| `src/map` | The map, its colours for each choice in settings, and the tags |
| `src/components` | The screens. `PlaceForm.tsx` adds and edits, `InboxSheet.tsx` reviews new names, `Deck.tsx` is the pile of cards. `Insights.tsx` is that page, with `Radar.tsx` for the circle and `DayCurve.tsx` for the day |
| `src/data/starter.ts` | The collection Discover opens with, and where each line was read |
| `src/data/finds.ts` | Places that are not on the list: trending ones and search results |
| `src/data/posts.ts` | Reads any link: TikTok, YouTube, Google Maps |
| `src/data/autofill.ts` | Turns what a post says into a filled form, and decides whether it is clear enough to be added without asking. `src/lib/areas.ts` knows the parts of town, `src/lib/words.ts` which words are no names |
| `src/data/drops.ts` | Links shared from another app: what becomes of each, and Undo |
| `src/data/inbox.ts` | Pairs names typed in the sheet with places in the app |
| `src/data/directory.ts` | Search by name, on the phone |
| `src/data/pictures.ts` | Finds pictures and keeps them on the phone |
| `src/data/store.ts` | The list on the phone, and changes waiting to be sent |
| `src/data/bridge.ts` | Talks to the Apps Script |
| `src/data/aside.ts` | Keeps your own list safe while you look at a friend's |
| `src/data/artifact.ts` | Used only by the private preview inside Claude |
| `apps-script/Code.gs` | Runs in the Google Sheet. `test/` runs it against a stand-in for Google |
| `test/iphone` | Drags a finger over every screen in Safari on an iPhone simulator, on every pull request that changes the app |
| `test/browser` | Checks in a real browser with made-up places. `HANDOVER.md` says how to run them |
| `src/lib/examples.ts` | Which example photo fits a place without a picture. The photos are in `public/examples`, their makers in `examplePhotos.ts` |
| `scripts` | `shops.py` is the shop bot, `directory.py` makes the directory, `hours.mjs` the opening hours, `icons.cjs` the icons |
| `connect/connect.mjs` | Puts the script into the sheet and publishes it |

The built page carries a Content-Security-Policy, made in `vite.config.ts`: only the app's own files, and Google Maps for
those who added a key, may run as code. Something new that loads a script, a font or a frame from elsewhere has to be added there.
The dev server has no such rule, so try it in a build.

[`PRODUCT.md`](PRODUCT.md) says who it is for, [`DESIGN.md`](DESIGN.md) why it looks as it does. Taking over the work,
or asking another AI to? Start with [`HANDOVER.md`](HANDOVER.md).

The app is on GitHub Pages at **https://kamalhazriq.github.io/dekat-mana/**, and every
merge to `main` updates it. If you rename the repo the address changes, so add the app
to your Home Screen again.
