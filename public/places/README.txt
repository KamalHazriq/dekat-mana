klang-valley.txt: names, locations and Facebook page numbers of food, shopping
and leisure places around Kuala Lumpur. Taken from Overture Maps Foundation
places, release 2026-12-16.0 (https://overturemaps.org), and trimmed.

Sources and licences: Meta and Microsoft (CDLA-Permissive-2.0,
https://cdla.dev/permissive-2-0/), Foursquare Open Source Places (Apache-2.0,
https://www.apache.org/licenses/LICENSE-2.0, copyright 2024 Foursquare Labs,
Inc.), AllThePlaces (CC0-1.0).

First line: town names. Every other line, separated by tabs: name, latitude
(2.6 + n/100000), longitude (101.2 + n/100000), kind (f food, c cafe,
a activity), Facebook page, town, street. Numbers are in base 36.

my/4-101.txt and the others: the same for the rest of Malaysia, from the same
release, one file for each square of one degree, named after its south west
corner. They are measured from the same point, so a number can be negative. Each
file numbers its own towns. The app fetches only the squares around a place.

hours.txt: opening hours of places around Kuala Lumpur, and hours/4-101.txt and
the others: the same for the rest of Malaysia, one file for each square of one
degree. From OpenStreetMap as it was at the end of 2026, taken with
scripts/hours.mjs. Copyright OpenStreetMap
contributors, under the Open Database Licence (https://opendatacommons.org/licenses/odbl/).
Every line, separated by tabs: name, latitude and longitude as above, the hours
in OpenStreetMap's own form, and m for a mall.

shops.txt: for shops with a website of their own, the address of the picture and
of the menu they show there, made by the shop bot (scripts/shops.py). Which shops
and which websites come from the directory above. Only addresses are kept. Every
line, separated by tabs: name, latitude, longitude and kind as above, picture,
menu. A dash means none. In the repo the file is empty: the bot's own is on the
branch shop-data, and goes in when the app is put online.
