# Cross-border prices for Lidl (Firefox and Chrome)

Open a product on lidl.be, .fr, .es, .de, .nl, .cz, .sk or .pl and a small card shows its price in the other shops.
Click a price to open that product in the other shop, in a new tab.
Unofficial; not affiliated with Lidl.

## Screenshots
| Price card | Parkside deals |
|---|---|
| <img src="docs/price-card-en.png" width="334" alt="Card listing the price of one vacuum in six countries, Czechia lowest at about 69 euros"> | <img src="docs/parkside-deals-en.png" width="424" alt="Card listing Parkside store offers of this week, grouped by product, with a price per country"> |

<details>
<summary>In Dutch</summary>

| Prijskaart | Parkside-deals |
|---|---|
| <img src="docs/price-card-nl.png" width="334" alt="The price card in Dutch"> | <img src="docs/parkside-deals-nl.png" width="424" alt="The Parkside deals card in Dutch"> |

</details>

Sample of prices and offers from 21 December 2026. Product photos are left out here.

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

## Languages
Dutch, French, Spanish, German, Czech, Slovak and Polish, following the browser's language; anything else gets English.
Texts are in `_locales/<language>/messages.json`. Product names come from the shops and are not translated.

## Currencies
Czech and Polish prices are converted to euros with the European Central Bank's daily reference rates
(fetched at most every 12 hours). Your bank's rate will differ a little.

## Build
Needs Python 3 and `pip install cairosvg`. Then run `python build.py`; the packages land in `dist/`.
Raise `version` in `extension/manifest.json` before each release.

## Files
In `extension/`:

- `core.js`: shop list, matching and price reading
- `background.js`: requests to the shops, 15-minute cache
- `content.js`: the price card on the page
- `deals.js`, `popup.html`: the Parkside card
- `ui.js`: small shared helpers

It uses the JSON addresses that Lidl's own site uses. They are undocumented, so a change at Lidl can break it.
Product numbers are sent only to the eight Lidl shops, without cookies.
