# Dekat

The places on my wishlist, nearest first. Open it, and it finds where you are and
shows the closest food and activities from your Google Sheet, like a road
direction sign. "Dekat" is Malay for "near". It is a working name: change it in
`index.html` and `vite.config.ts`.

- Sorted by distance as you move, with an arrow and distance for each place.
- Filter by food or activities. Search the whole list. Pick an area by hand when GPS is off.
- Add a place by name, from a TikTok link, from a Google Maps link, or from where you are standing.
- Mark places you have been to. Fix a pin that is wrong.
- Opens with no signal. Changes made offline are kept and sent later.

The list stays in your Google Sheet. **No places, sheet address or key are in
this repo**, so keep it that way: anything in the app's code can be read by
anyone who opens the app.

## Set it up

There are three parts. Do the first two on a computer.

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

GPS only works on a page with an `https://` address. Either of these is free:

- **Vercel, repo stays private.** At vercel.com choose **Add New > Project**, import
  this repo and press **Deploy**. The settings it suggests are right.
- **GitHub Pages, repo must be public.** Make the repo public, then **Settings > Pages >
  Source: GitHub Actions**, then **Actions > Deploy to GitHub Pages > Run workflow**.

### 3. Install it on your iPhone

1. Open the address in Safari, then **Share > Add to Home Screen**.
2. Open Dekat **from the Home Screen first**, then connect. An installed app does not
   share what you saved in Safari.
3. Allow location, tap **Connect my sheet** and paste the connect code.

## What it cannot do

- It cannot alert you as you pass a place. iPhones do not let web apps run in the background.
- TikTok links: it reads the **caption** of a video, not the video itself. TikTok hides
  the caption on photo posts, so those need the name typed in. TikTok has no official
  way to ask for captions, so this can stop working. You can always type the name.
- Distances are straight lines, not driving distances.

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
| `src/data/store.ts` | The list on the phone, and changes waiting to be sent |
| `src/data/bridge.ts` | Talks to the Apps Script |
| `src/data/artifact.ts` | Used only by the private preview inside Claude |
| `apps-script/Code.gs` | Runs in the Google Sheet. `test/bridge.test.ts` runs it against a stand-in for Google |

After changing `Code.gs`, paste it again and use **Deploy > Manage deployments >
Edit > New version**, which keeps the same address.
