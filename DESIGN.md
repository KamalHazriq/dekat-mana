# Design

## The idea

A warung's menu board, behind frosted glass, over the map. The board is the header, the
list is the menu, and where a menu has its price, a place has its minutes. You read down
the numbers and pick. The map is always there underneath, so its colours show through.

Faint rings run over the board. Each ring is a few more minutes from where you are, which is
how the whole app sees a map. Insights draws the same rings with the places on them.

What it is not: a green map app with pills, or a cream page with fine serifs.

## Rules

1. **Minutes lead.** The biggest thing on any screen is how long it takes to get there. The nearest place gets a card of its own at the top, with minutes three times as tall as in the lines under it, because it is the answer the app is opened for. Beside them is its photo, or a small dial with north at the top that points to it.
2. **One colour means go.** Add, Directions, the route and the chosen tag. It is yellow, or orange on the blue board. Nothing else has it, so there is one obvious thing to press.
3. **One board a screen.** It says where you are and what is shown. Forms and place pages do without it. On Insights the board runs on under the header: the count, the finding and the day are the same board, not a second one. On a wide screen that part stands at the head of the stage.
4. **A picture for every place, and never a false one.** The place's own picture comes first. Without one it shows a real photo of the dish or the outing, marked "e.g." in a line and "Example. Not from this place" on its page. An example never stands there without those words.
5. **The map uses the same numbers.** Every place carries a tag with its minutes over its distance, as in the list. Where two tags would run into each other the nearer place keeps its own and the other is a dot, so going closer or somewhere else fills the map with tags. Zoomed out, a tag is one line. Until the drive has been worked out it says the distance, as the list does, and never a guess. Close to you, a tag to the south hangs under its place, so your own dot does not cover it. On Been the tags carry the person's own stars, because the trip is behind them. Roads stay quieter than any tag: the places are the brightest thing on the map.
6. **One tap first, the rest later.** A star, a save or a "yes" is enough. Dates fill themselves in. Words and photos are never asked for: the message after a visit has a button for a photo, and goes away by itself. Everything can be undone.
7. **Ask at the right moment.** "Did you go?" comes after the trip, not on a form someone has to remember.
8. **Give a reason, or none.** A card from Pick for me says why it came up only when that is true and tells it apart. Most cards say nothing.
9. **Closed is said, not hidden.** A closed place keeps its line and its minutes, in the quieter ink, with when it opens. Hours nobody knows are left out, never guessed.
10. **Say it plainly.** Short sentences, no capitals for effect, no labels above headings.
11. **Minutes with the distance under them.** The minutes are for the usual traffic at that hour, so they
   stay honest at six in the evening. A walk carries a pair of footprints. A pin that was matched to the
   wrong place says so, and shows neither the rating nor the kind of that other place.
12. **A shape beside every colour.** Where a chart shows the kinds, food is a circle, a cafe a square, an activity a triangle and a date a diamond. The colours of food and a cafe look the same to many people who are colour-blind, so a colour never says it alone. On the map, the buttons and the guide each colour carries its own drawing: a fork, a cup, a ticket and a heart (`GLYPH` in `src/lib/kinds.ts`).
13. **A finding, then the figures.** Each part of Insights opens with one sentence that says what the numbers mean, and the numbers under it show why. Every place in it can be opened. A part with too little to say stays away.
14. **A mouse can point.** On a wide screen, resting on a line raises its card on the map, and resting on
   a pin marks its line. A finger gets there with one tap instead.

## Pages

Nearby, Discover, Insights and Been sit at the bottom, where a thumb reaches, with Add always in
the same corner. On a narrow phone Add is only its plus, because four pages need the room.

Discover is for where somebody is, anywhere in Malaysia. A list that people picked comes first when there is one for around
there. Below it, or alone, stand the nearest places on the map, and the page says that nobody picked those: it never calls them
trending. A row under the header has the other areas with a list, for before a trip: one tap there, and Here is one tap back.
With many areas it holds the nearest two and More. Sights that come with the app are worth a trip at any time, so they are called that
and not trending. An area with a short list, or with none of a kind, goes on with what is around its middle.
Without a position a list is called by its own area, and while the phone is still finding out there is none, because it would be a guess.

Three of the pages have one button in their header that shows the list one at a time: Pick for
me, Swipe, Rate. All three are the same pile of cards or the same big stars, so there is one
thing to learn. A card can be dragged, thrown, tapped or moved with the arrow keys. On Insights
that button is Plan a day.

Insights answers one question: how much of the list is in reach, and when. You choose the
minutes in the header, and the count, the rings and the list all follow. On a phone it is one
page to scroll. On a wide screen the list keeps its place at the side, and the rest has the room
of the map: the board beside the rings, and under them the other findings in two columns.

Whatever needs a second person, or more than one place, is behind one button beside
Settings: choose together, plan a day out, send places, share the list. They use the same
cards, lists and minutes as the rest.

Links shared from other apps are said in one line on Nearby, in the box the other messages use, and one
sheet asks about the unclear ones. Nothing on it moves under a finger: a line that is answered keeps its place
and its height and says what became of it, and what is read meanwhile comes last. A link is thrown away
when the sheet closes, so until then it can be taken back.

Back closes the top form first, then the place, and only then leaves. On a phone a form can also be pulled
down by its title. Only the title: a finger on the rest scrolls. A form with words, a star or a photo in it
that are not saved gives a little and comes back, so nothing is lost by a slip. The cross always closes it.

On a wide screen, and on a phone held sideways, the list stands beside the map instead of over it.

### Small and sideways

The smallest phone is 320 px wide and 568 px high. There, and on a phone on its side:

- The nearest place is one line, with its minutes at the top, so they show above the tab bar before anything is touched. Its photo is no larger than in the other lines, and its name is never cut for it.
- On a page, the distance stands under "min drive" and not beside it, which leaves room for the rating.
- A card from Pick for me keeps its minutes whole and gives up its dial and notes first. Held sideways it lies down: a board at the left with the minutes, what they are and how far in one column.
- The choices in the header stand closer, so the last one can be seen.
- On its side with letters at about twice the size there is no room for a place between the search and the pages. Both stand over the map then, and the list has the whole height.

The ideas came from apps people already use to keep and rate places, such as Beli, and
from dating apps for the cards. Left out on purpose: feeds, followers, streaks and scores.

## Glass

Glass is for what floats over the map: the panel, the search bar, the tab bar. What there is
to read lies on a clearer card on top of it, so a busy map never gets behind small words.

- One pane stays still behind the whole list. Blurring behind each row would be slow.
- A blur is worked out again for every frame that something moves in front of it or behind it. So only the pane and the tab bar have one, and the pane turns to paint while it covers the map. The search bar and the round buttons are nearly solid instead. Forms cover the list, not the map, so they are paint.
- Nothing on the map moves for ever. The dot pulses three times and stops.
- It can be turned off in settings, and it is off when the phone asks for less transparency or cannot blur. Then every surface is simply its own colour.
- The bar has a cut edge: a line of light along its upper lip and a little shade along the lower one. Both are drawn, not blurred, so they cost nothing.
- Insights on a wide screen has no map behind it, so nothing there is glass. Its ground is paint.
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
| bg | `#fffdfb` | `#281b16` | Cards. Never pure white: a breath of the paper is in it |
| ink / muted | `#26120d` / `#5e463b` | `#fbf0e8` / `#d2beb1` | Text |
| food, cafe, activity, date | `#c9341f` `#80502c` `#0b7470` `#b5306a` | lighter | Small drawings and map tags, always next to a word |
| me | `#1a73e8` | `#6aaeff` | You, and keyboard focus |

The shade under what floats is made of the ink of the chosen colour, so it never looks grey.

Text has at least 4.5 to 1 contrast on every surface it is used on, coloured marks at least
3 to 1. On glass that is measured on the screen, against what shows through.

## Type

Sofia Sans Semi Condensed, one family, hosted with the app. Narrow enough for long
Malay names beside a big number. Body 17 px, details 15 px, headings
inside a page 20 px, names 19 to 30 px. Numbers in columns use figures of equal width.

Minutes and counts have a face of their own, `figure`: Sofia Sans Extra Condensed at one heavy
weight. It is so narrow that a number can be twice as tall in the same column. Minutes are 40 px
in a line, 72 px on a place page, 104 px for the nearest place and up to 136 px on a card. A number
is one word: it never breaks over two lines and never shrinks to make room. The file
is 2 KB, because it holds only digits and the few marks between them. So it is for numbers
alone, and a word beside one is set in the family above.

## Shape and movement

Corners: 12 px pictures, 16 px buttons and fields, 22 px cards, 28 px sheets, and round for
what floats on the map. Shadows only on things
that float over the map. Cards never lie inside cards: inside one, lines
are set apart by a rule or by space. Things move when you move them, and stop when the phone asks
for less motion. Everything you press is at least 44 px. With text at twice the size, lines
wrap, choices go under each other, and a header says the same in less room and scrolls away once it would take
more than about a third of the page. What stands in for a page that is still loading has the shape of that page, waits
a third of a second before it shows, and does not move. A message never stops a finger: only
its Undo can be pressed.
