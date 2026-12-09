# ManaBox Seller

A small static site that converts a [ManaBox](https://manabox.app) export
(`.csv` or `.txt`) into a [Card Kingdom](https://www.cardkingdom.com) sell-list CSV.

**Use it here: [tytaniumdev.github.io/ManaBoxSeller](https://tytaniumdev.github.io/ManaBoxSeller/)**

## How it works

1. **Parse** the ManaBox file into `Card` objects (`js/manabox-csv.js`, `js/manabox-txt.js`).
2. **Find Scryfall IDs for `.txt` cards** (`js/scryfall.js`). CSV exports already have them and
   make no Scryfall requests. `.txt` exports only have set codes and collector numbers, so they're
   looked up with Scryfall's [collection endpoint](https://scryfall.com/docs/api/cards/collection),
   75 cards per request. Files dropped together share one lookup (`readDecks` in `js/convert.js`),
   and answers are kept in localStorage for a week (`js/stored-cache.js`). This keeps the site
   gentle on Scryfall's free API.
3. **Download Card Kingdom's buylist** (`js/card-kingdom-buylist.js`): their public price list
   (`api.cardkingdom.com/api/v2/pricelist`, about 10 MB gzipped, refreshed daily), once per visit,
   while step 2 runs. Each entry has a Scryfall ID, Card Kingdom's exact name and edition, the
   near-mint cash buy price, and how many copies they're buying.
4. **Name and price each card** from the buylist by Scryfall ID and foil (`js/card-kingdom.js`),
   e.g. `Ransom Note (0045)` in `Murders at Karlov Manor Commander Decks`. Cards Card Kingdom
   doesn't list keep their ManaBox name. If the buylist can't be downloaded, nothing is added
   and the page asks you to try again.
5. **Write two CSVs.** Cards Card Kingdom is buying go in the Card Kingdom CSV (no header,
   `name, set, TRUE/FALSE foil, quantity`) with prices and a total. Everything else, including
   copies beyond what Card Kingdom wants, goes in a leftovers CSV in CardConduit's
   "Generic CSV" format (`toCardConduitCsv` in `js/cardconduit.js`: `name`, `scryfall_id`, `set_code`,
   `set`, `collector_number`, `foil`, `quantity`) to upload to CardConduit.

6. **Optionally sell to CardConduit first.** Export all cards in CardConduit's format, get an
   estimate on CardConduit, and add the CSV of cards they'll buy (`QUANTITY`, `NM_VALUE`, `FOIL`,
   `SCRYFALL_ID`, …) under **CardConduit's offer** (`js/cardconduit-offer.js`). Those copies are
   matched by Scryfall ID and foil (`NM_VALUE` is per copy).

The lists are in tabs (`js/tabs.js`), each a sortable table with a summary and download
(`js/card-list.js`): **Card Kingdom** and **Leftovers** for all your cards, and once an offer is
added, **CardConduit** (what they'll take), **Rest to Card Kingdom** (what Card Kingdom buys of the
rest) and **Neither buying**.

**Card Kingdom receipt** is a standalone tab: paste the table from a Card Kingdom sell-order receipt and
it shows every card's picture in a grid, numbered in the receipt's order. Each line
(`<edition>[ Foil]: <title>`) is matched to its printing through the same buylist download
(`js/card-kingdom-receipt.js`), so it makes no Scryfall API requests.

The page has two views (`js/tabs.js` again). **Decide what to sell** is everything above.
**Prep for shipment** helps pull the sold cards out of the physical decks (`js/pick-list.js`,
`js/pick-view.js`). **By deck** shows the cards to pull from one deck, grouped by card type, each in a box
coloured by its buyer (purple CardConduit, light blue Card Kingdom); cards not being sold are folded away. Types come from Scryfall's collection endpoint
(`lookUpCardTypes` in `js/scryfall.js`, 75 cards per request, only when Prep for shipment is
open, cached for a month). **CardConduit order** and **Card Kingdom order** list each buyer's cards
numbered in the order the buyer checks them, each with the deck it's in, so they can be packed in that order.
CardConduit's follows their offer CSV (`inOfferOrder`). Card Kingdom's follows the order their sell
order page lists cards after import (`inCardKingdomOrder`: edition, foils first, then name), for
today's list or the exact Card Kingdom CSV you sent if you add it (the buylist changes daily). Card pictures load
straight from Scryfall's image server by Scryfall ID, which costs no Scryfall API requests.

A checklist with spinners shows each step while it runs (`js/progress-steps.js`).

You can drop several exports at once, or add more after converting. Each file becomes a deck
in the page's list, and the download combines all of them, summing identical cards
(`js/sell-list.js`). The two **Export all** buttons download every card from every deck in one CSV, in Card Kingdom's
or CardConduit's format, whatever Card Kingdom is buying. Decks can be removed one at a time or cleared; nothing is saved between
page loads.

`samples/` holds canonical example files; the tests run against them.
`samples/card-kingdom-import-test/` holds real uploads to Card Kingdom and what they matched;
v3 matched every card, and the tests check both Blame Game exports still produce it from
`samples/card-kingdom-pricelist (Blame Game).json`, a slice of Card Kingdom's real price list.

## Development

No dependencies. Needs Node 22+ for tests.

```sh
npm test        # run tests (node --test)
npm run serve   # serve at http://localhost:8000 (ES modules need a server)
```

## Deployment

`.github/workflows/pages.yml` runs the tests and deploys to GitHub Pages on every push to
`main`. One-time setup: **Settings → Pages → Source: GitHub Actions**.
