# Design

## The idea

A warung's menu board. The red board is the header, the list is the menu, and where a
menu has its price, a place has its minutes. You read down the numbers and pick.

What it is not: a green map app with pills, or a cream page with fine serifs.

## Rules

1. **Minutes lead.** The biggest thing on any screen is how long it takes to get there. The nearest place is set larger, because it is the answer the app is opened for.
2. **Yellow means go.** Add, Directions, the route and the chosen tag. Nothing else is yellow, so there is one obvious thing to press.
3. **One red board a screen.** It says where you are and what is shown. Forms and place pages do without it.
4. **No stand-in pictures.** A place without a photo has none, like most lines on a menu. On a card its minutes fill a signboard in the colour of its kind instead, with a dial that points to it when there is room.
5. **The map uses the same numbers.** The nearest few carry a tag with their minutes. The rest are dots. On Been the tags carry the person's own stars, because the trip is behind them.
6. **One tap first, the rest later.** A star, a save or a "yes" is enough. Dates fill themselves in, and words and photos are never asked for. Everything can be undone.
7. **Ask at the right moment.** "Did you go?" comes after the trip, not on a form someone has to remember.
8. **Give a reason, or none.** A card from Pick for me says why it came up only when that is true and tells it apart. Most cards say nothing.
9. **Closed is said, not hidden.** A closed place keeps its line and its minutes, in the quieter ink, with when it opens. Hours nobody knows are left out, never guessed.
10. **Say it plainly.** Short sentences, no capitals for effect, no labels above headings.

## Pages

Nearby, Discover and Been sit at the bottom, where a thumb reaches, with Add always in the
same corner. Each page has one button in its header that turns the list into a game of one
at a time: Pick for me, Swipe, Rate. All three are the same pile of cards or the same big
stars, so there is one thing to learn. A card can be dragged, thrown, tapped or moved with
the arrow keys.

Whatever needs a second person, or more than one place, is behind one button beside
Settings: choose together, plan a day out, send places, share the list. They use the same
cards, lists and minutes as the rest.

Back closes the top form first, then the place, and only then leaves.

On a wide screen, and on a phone held sideways, the list stands beside the map instead of over it.

The ideas came from apps people already use to keep and rate places, such as Beli, and
from dating apps for the cards. Left out on purpose: feeds, followers, streaks and scores.

## Colour

Defined once in `src/index.css`, and for the map in `src/map/style.ts` and `src/map/MapView.tsx`.

| Name | Light | Dark | For |
| --- | --- | --- | --- |
| board | `#80161f` | `#6d131c` | The header |
| go | `#ffc72c` | `#ffc72c` | The one thing to press |
| bg / panel | `#ffffff` / `#f4f0eb` | `#1e1613` / `#2c221d` | Laminated card, kopi-o |
| ink / muted | `#211713` / `#6a5a50` | `#f8efe7` / `#c2b0a3` | Text |
| food, cafe, activity, date | `#c9341f` `#80502c` `#0b7470` `#b5306a` | lighter | Small squares and map tags, always next to a word |
| me | `#1a73e8` | `#6aaeff` | You, and keyboard focus |

Text has at least 4.5 to 1 contrast on every surface it is used on, coloured marks at least 3 to 1.

## Type

Sofia Sans Semi Condensed, one family, hosted with the app. Narrow enough for long
Malay names beside a big number. Body 17 px, details 15 px, headings
inside a page 20 px, names 19 to 30 px, minutes
30 to 44 px, and up to 100 px on a card. Numbers in columns use figures of equal width.

## Shape and movement

Corners: 10 px pictures, 12 px buttons and fields, 20 px sheets. Shadows only on things
that float over the map. Things move when you move them, and stop when the phone asks
for less motion. Everything you press is at least 44 px. With text at twice the size, lines
wrap and headers scroll away instead of being cut. A message never stops a finger: only
its Undo can be pressed.
