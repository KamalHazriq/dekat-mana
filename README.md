# Dekat

The places on my wishlist, nearest first. Open it, and it shows you on a map with
the closest food, cafes and activities around you. "Dekat" is Malay for "near".
It is a working name: change it in `index.html` and `vite.config.ts`.

- A map with you on it, and a list that sorts itself again as you move.
- Pictures of places. A place with none gets its own floor tile, and you can add your own photo.
- Light and dark, following your phone, or fixed to one in settings.
- Driving time and the route for each place, then Google Maps or Waze to get there.
- Add a place by typing its name, from a TikTok link, from a Google Maps link, or from where you are standing.
- Mark places you have been to. Fix a pin that is wrong. Pick an area by hand when GPS is off.
- Opens with no signal, with the parts of the map you have already seen. Changes made offline are kept and sent later.

The list stays in your Google Sheet. **No places, sheet address or key are in
this repo**, so keep it that way: anything in the app's code can be read by
anyone who opens the app.

## Set it up

There are three parts. Do the first on a computer. The second is already done.

### 1. Let the app reach your sheet

1. Open the sheet, then **Extensions > Apps Script**.
2. Delete what is there, paste all of [`apps-script/Code.gs`](apps-script/Code.gs) and save.
3. Choose `setup` next to **Run** and press **Run**. Google asks for permission, and
   warns that the app is not verified, because it is your own script: choose
   **Advanced**, then continue. The approval covers all your spreadsheets, because
   Google has no smaller choice for this. The script itself only opens the tab
   called `places (1)`.
4. **Deploy > New deployment**, type **Web app**. Set *Execute as* to **Me** and
   *Who has access* to **Anyone**. Press **Deploy** and copy the web app URL.
5. Reload the sheet. A **Dekat** menu appears. Choose **Show connect code**, paste the
   URL once, and copy the code.

"Anyone" means anyone who has the secret key inside your connect code. Without it
the script answers nothing. Treat the code like a password. **Dekat > Make a new
key** cuts off every phone at once.

### 2. Put the app online

It is on GitHub Pages at **https://kamalhazriq.github.io/dekat-mana/**. Every merge to
`main` updates it. GPS only works on a page with an `https://` address, which this has.

The repo has to stay public for this on a free GitHub account. If you rename the repo,
the address changes with it, so add the app to your Home Screen again and reconnect it.

### 3. Install it on your iPhone

1. Open https://kamalhazriq.github.io/dekat-mana/ in Safari, then **Share > Add to Home Screen**.
2. Open Dekat **from the Home Screen first**, then connect. An installed app does not
   share what you saved in Safari.
3. Allow location, tap **Connect my sheet** and paste the connect code.

### Or start from a list file

Until the sheet is connected, the app can open a list file instead: tap **Open my
list file** and choose it. It holds a copy of the list and its pictures, and stays on
the phone. Changes you make are kept, and go to the sheet when you connect it.
**Never put a list file in this repo.**

## Google photos

The app shows pictures without any key. With your own Google Maps key, each place
also shows Google's photos, opening hours and reviews.

1. In [Google Cloud](https://console.cloud.google.com/), make a project and add a billing account.
2. Turn on **Maps JavaScript API** and **Places UI Kit**.
3. Make an API key. Restrict it to the website `https://kamalhazriq.github.io/*` and to those two APIs.
4. In the app, open settings, paste the key under **Google photos** and save.

The first 10,000 a month are free, then it is about US$1 for each 1,000. Set a
daily limit on the API so that it can never go past the free amount. The key stays on
your phone and is not in this repo.

Google also has a free **Maps Demo Key** that needs no billing. It leaves out photos
and reviews that people have uploaded, so it shows little for most places here.

## What it sends, and to whom

There is no account and no tracking. To do its job the app asks these services:

| Service | What it is sent |
| --- | --- |
| OpenFreeMap | Which part of the map you are looking at |
| FOSSGIS routing | Where you are, rounded to about 100 m for the list and 10 m for a route, and where the places are |
| Facebook | The page number of a business, to get its picture |
| Wikipedia | The name of an activity, to find a photo |
| OpenStreetMap | What you type, when the app's own directory has too few matches |
| TikTok | A TikTok link you paste or play |
| Google | The place you open, only if you added a key |

Searching by name uses a directory of 78,000 places around Kuala Lumpur that comes
with the app, so that search stays on the phone. See
[`public/places/README.txt`](public/places/README.txt) for where it comes from.

## What it cannot do

- It cannot alert you as you pass a place. iPhones do not let web apps run in the background.
- TikTok links: it reads the **caption** of a video, not the video itself. TikTok hides
  the caption on photo posts, so those need the name typed in. TikTok has no official
  way to ask for captions, so this can stop working. You can always type the name.
- Driving times do not know about traffic. Google Maps and Waze do.
- Not every place has a public picture. Add your own from the place's page.

## Working on it

```sh
npm install
npm run dev        # opens with sample places
npm test
npm run build
```

| Where | What |
| --- | --- |
| `src/lib` | Distance, reading the sheet's rows, finding a name in a caption |
| `src/map` | The map, its light and dark colours, and the pins |
| `src/data/directory.ts` | Search by name, on the phone |
| `src/data/pictures.ts` | Finds pictures and keeps them on the phone |
| `src/data/store.ts` | The list on the phone, and changes waiting to be sent |
| `src/data/bridge.ts` | Talks to the Apps Script |
| `src/data/artifact.ts` | Used only by the private preview inside Claude |
| `apps-script/Code.gs` | Runs in the Google Sheet. `test/bridge.test.ts` runs it against a stand-in for Google |

After changing `Code.gs`, paste it again and use **Deploy > Manage deployments >
Edit > New version**, which keeps the same address.
