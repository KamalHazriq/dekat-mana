# Design

## The idea

A warung's menu board, behind frosted glass, over the map. The board is the header, the
list is the menu, and where a menu has its price, a place has its minutes. You read down
the numbers and pick. The map is always there underneath, so its colours show through.

What it is not: a green map app with pills, or a cream page with fine serifs.

## Rules

1. **Minutes lead.** The biggest thing on any screen is how long it takes to get there. The nearest place is set larger, because it is the answer the app is opened for.
2. **One colour means go.** Add, Directions, the route and the chosen tag. It is yellow, or orange on the blue board. Nothing else has it, so there is one obvious thing to press.
3. **One board a screen.** It says where you are and what is shown. Forms and place pages do without it.
4. **No stand-in pictures.** A place without a photo has none, like most lines on a menu. A small drawing in the colour of its kind says what it is, always beside the word. On a card its minutes fill a signboard in the colour of its kind instead, with a dial that points to it when there is room.
5. **The map uses the same numbers.** The nearest few carry a tag with their minutes over their distance, as in the list. The rest are dots. On Been the tags carry the person's own stars, because the trip is behind them. Roads stay quieter than any tag: the places are the brightest thing on the map.
6. **One tap first, the rest later.** A star, a save or a "yes" is enough. Dates fill themselves in, and words and photos are never asked for. Everything can be undone.
7. **Ask at the right moment.** "Did you go?" comes after the trip, not on a form someone has to remember.
8. **Give a reason, or none.** A card from Pick for me says why it came up only when that is true and tells it apart. Most cards say nothing.
9. **Closed is said, not hidden.** A closed place keeps its line and its minutes, in the quieter ink, with when it opens. Hours nobody knows are left out, never guessed.
10. **Say it plainly.** Short sentences, no capitals for effect, no labels above headings.
11. **Minutes with the distance under them.** The minutes are for the usual traffic at that hour, so they
   stay honest at six in the evening. A walk carries a pair of footprints. A pin that was matched to the
   wrong place says so, and shows neither the rating nor the kind of that other place.
12. **A mouse can point.** On a wide screen, resting on a line raises its card on the map, and resting on
   a pin marks its line. A finger gets there with one tap instead.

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

## Glass

Glass is for what floats over the map: the panel, the search bar, the tab bar. What there is
to read lies on a clearer card on top of it, so a busy map never gets behind small words.

- One pane stays still behind the whole list. Blurring behind each row would be slow.
- A blur is worked out again for every frame that something moves in front of it or behind it. So only the pane and the tab bar have one, and the pane turns to paint while it covers the map. The search bar and the round buttons are nearly solid instead. Forms cover the list, not the map, so they are paint.
- Nothing on the map moves for ever. The dot pulses three times and stops.
- It can be turned off in settings, and it is off when the phone asks for less transparency or cannot blur. Then every surface is simply its own colour.
- Buttons on the pane and buttons on a card are different colours (panel and tint), because they lie on different things.

## Colour

There are five to choose from: red, blue, green, pink and black, each light and dark. A
choice changes the board, the paper around it and the land on the map. It never changes
what a colour means: a cafe is brown and an activity teal in all of them.

Defined once in `src/index.css`, and for the land in `src/map/style.ts`. Pins, tags and the
route read the page's own colours, so a pin and the word beside it in the list never differ.

| Name | Red, light | Red, dark | For |
| --- | --- | --- | --- |
| board | `#b0121a` | `#8f141c` | The header |
| key | `#a3121a` | `#ffa294` | The page you are on, in the tab bar |
| go | `#ffc72c` | `#ffc72c` | The one thing to press |
| page | `#fbf1eb` | `#1a110e` | What the cards lie on, and the colour of the glass |
| bg | `#ffffff` | `#281b16` | Cards |
| ink / muted | `#26120d` / `#5e463b` | `#fbf0e8` / `#d2beb1` | Text |
| food, cafe, activity, date | `#c9341f` `#80502c` `#0b7470` `#b5306a` | lighter | Small drawings and map tags, always next to a word |
| me | `#1a73e8` | `#6aaeff` | You, and keyboard focus |

Text has at least 4.5 to 1 contrast on every surface it is used on, coloured marks at least
3 to 1. On glass that is measured on the screen, against what shows through.

## Type

Sofia Sans Semi Condensed, one family, hosted with the app. Narrow enough for long
Malay names beside a big number. Body 17 px, details 15 px, headings
inside a page 20 px, names 19 to 30 px, minutes
30 to 44 px, and up to 100 px on a card. Numbers in columns use figures of equal width.

## Shape and movement

Corners: 12 px pictures, 16 px buttons and fields, 22 px cards, 28 px sheets, and round for
what floats on the map. Shadows only on things
that float over the map. Things move when you move them, and stop when the phone asks
for less motion. Everything you press is at least 44 px. With text at twice the size, lines
wrap and headers scroll away instead of being cut. A message never stops a finger: only
its Undo can be pressed.
