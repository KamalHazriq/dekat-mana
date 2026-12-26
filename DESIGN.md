# Design

## The idea

A warung's menu board. The red board is the header, the list is the menu, and where a
menu has its price, a place has its minutes. You read down the numbers and pick.

What it is not: a green map app with pills, or a cream page with fine serifs.

## Rules

1. **Minutes lead.** The biggest thing on any screen is how long it takes to get there. The nearest place is set larger, because it is the answer the app is opened for.
2. **Yellow means go.** Add, Directions, the route and the chosen tag. Nothing else is yellow, so there is one obvious thing to press.
3. **One red board a screen.** It says where you are and what is shown. Forms and place pages do without it.
4. **No stand-in pictures.** A place without a photo has none, like most lines on a menu.
5. **The map uses the same numbers.** The nearest few carry a tag with their minutes. The rest are dots.
6. **Say it plainly.** Short sentences, no capitals for effect, no labels above headings.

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
Malay names beside a big number. Body 17 px, details 15 px, names 19 to 30 px, minutes
30 to 44 px. Numbers in columns use figures of equal width.

## Shape and movement

Corners: 10 px pictures, 12 px buttons and fields, 20 px sheets. Shadows only on things
that float over the map. Things move when you move them, and stop when the phone asks
for less motion. Everything you press is at least 44 px.
