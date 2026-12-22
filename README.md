# Cross-border prices for Lidl (Firefox and Chrome)

Open a product on lidl.be, .fr, .es, .de, .nl, .cz, .sk or .pl and a small card shows its price in the other shops.
Click a price to open that product in the other shop, in a new tab.

- **Product pages:** the price in every shop, and the difference with the page you are on.
- **Shopping cart:** what the whole cart costs per country, and the cheapest shop for each item.
- **While browsing:** a small label on each product tile. Click it for all countries.
- **Parkside deals:** store offers of this week and next week.
- **Settings:** choose where prices appear and which countries count.

Unofficial; not affiliated with Lidl.

## Screenshots
| Price card | Shopping cart | Parkside deals |
|---|---|---|
| <img src="docs/price-card-en.png" width="334" alt="Card listing the price of one vacuum in six countries, Czechia lowest at about 69 euros"> | <img src="docs/cart-en.png" width="311" alt="Card with the total of a cart per country and the cheapest shop per item"> | <img src="docs/parkside-deals-en.png" width="424" alt="Card listing Parkside store offers of this week, grouped by product, with a price per country"> |

<details>
<summary>In Dutch</summary>

| Prijskaart | Winkelwagen | Parkside-deals |
|---|---|---|
| <img src="docs/price-card-nl.png" width="334" alt="The price card in Dutch"> | <img src="docs/cart-nl.png" width="311" alt="The shopping cart card in Dutch"> | <img src="docs/parkside-deals-nl.png" width="424" alt="The Parkside deals card in Dutch"> |

</details>

Sample of prices and offers from 21 and 22 December 2026. Product photos are left out here.

## Parkside deals
The link at the bottom of the card opens a second card with Parkside store offers of this week and next week
in all eight countries, grouped by product. The toolbar button opens the same list from any page.
Offers come from each shop's own "in store" data. An offer without an end date counts as lasting seven days.
Items that are only in the folder and not in that data are missing, so each folder is linked too.

## Install it in Chrome, Edge or another Chromium browser (desktop, version 116+)
1. Download the Chrome zip from the Releases page and unzip it into a folder that you keep.
2. Open `chrome://extensions` and turn on "Developer mode".
3. Click "Load unpacked" and choose that folder.

It stays installed after a restart, as long as the folder stays where it is.

## Try it in Firefox (desktop, version 140+)
1. Download the Firefox zip from the Releases page and unzip it.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click "Load Temporary Add-on" and pick `manifest.json`.

A temporary add-on disappears when Firefox restarts.

## Install it permanently in Firefox
Firefox only keeps add-ons signed by Mozilla. Upload the zip at
https://addons.mozilla.org/developers/ and choose "On your own" (unlisted) for private use,
or "On this site" to publish it. Raise `version` in `manifest.json` before each new upload.

## How products are matched
1. Same IAN, Lidl's article number. Product numbers and EANs can differ per country.
2. Otherwise the same model code in the title (e.g. "PWD 30 C1"), marked in the card.
3. Otherwise the shop is listed under "Not found in". Loose search results are never shown.

Labels on product tiles start with a quick lookup by product number, one request per shop for all tiles together.
Opening a label runs the full search above. Cart totals only count the same article (1) that can be ordered online.

## Requests to the shops
Prices are kept for 15 minutes and no cookies are sent. A shop that refuses a request is left alone for an hour.
Shops that are switched off in the settings are not asked at all.

## Languages
Dutch, French, Spanish, German, Czech, Slovak and Polish, following the browser's language; anything else gets English.
Texts are in `_locales/<language>/messages.json`. Product names come from the shops and are not translated.

## Currencies
Czech and Polish prices are converted to euros with the European Central Bank's daily reference rates
(fetched at most every 12 hours, and used for up to a week if the bank cannot be reached). Your bank's rate will differ a little.

## Build
Needs Python 3 and `pip install cairosvg`. Then run `python build.py`; the packages land in `dist/`.
Raise `version` in `extension/manifest.json` before each release.

## Tests
Run `node --test` in the project folder (Node.js only, nothing to install).

## Files
In `extension/`:

- `core.js`: shop list, matching and price reading
- `background.js`: requests to the shops, caching and pausing
- `content.js`: the price card, the cart and the labels on tiles
- `deals.js`, `popup.html`: the Parkside card
- `options.html`, `options.js`: the settings
- `ui.js`: small shared helpers

It uses the JSON addresses that Lidl's own site uses. They are undocumented, so a change at Lidl can break it.
Product numbers are sent only to the eight Lidl shops, without cookies.
