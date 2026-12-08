/**
 * Works out which copies to pull from each deck and where each one goes,
 * so cards can be picked out of the physical decks. Knows nothing about
 * the page.
 */

/**
 * Where a card is going, e.g. "CardConduit" or "Card Kingdom".
 *
 * @typedef {object} Buyer
 * @property {string} name
 * @property {import('./card-kingdom.js').CardKingdomRow[]} rows
 *   what this buyer gets, in the order of the list sent to them
 */

/**
 * Some copies of one row of a deck.
 *
 * @typedef {object} Pick
 * @property {import('./card-kingdom.js').CardKingdomRow} row the deck's row
 * @property {number} quantity how many copies of it
 * @property {string | undefined} buyer the buyer's name, or undefined if no one is buying them
 */

/**
 * One row of a buyer's list, with the decks its copies come from.
 *
 * @typedef {object} BuyerRow
 * @property {import('./card-kingdom.js').CardKingdomRow} row the buyer's row
 * @property {string | undefined} scryfallId the printing, from the deck it was found in
 * @property {Array<{ deck: string, quantity: number }>} sources
 * @property {number} missing copies not found in any deck
 */

/**
 * Hands out each buyer's copies to the decks that hold them. Buyers take
 * their copies in the order given (e.g. CardConduit before Card Kingdom), and
 * each buyer's copies come from the decks in order. Rows are matched by name,
 * edition and foil, the same way the sell lists merge rows.
 *
 * @param {import('./sell-list.js').Deck[]} decks
 * @param {Buyer[]} buyers
 * @returns {{
 *   decks: Array<{ name: string, picks: Pick[] }>,
 *   buyers: Array<{ name: string, rows: BuyerRow[] }>,
 * }}
 */
export function assignPicks(decks, buyers) {
  const buyerRows = buyers.map((buyer) => ({
    name: buyer.name,
    rows: buyer.rows.map((row) => ({ row, scryfallId: undefined, sources: [], missing: row.quantity })),
  }));
  /** Every buyer row still short of copies, by row key, in buyer order. */
  const wanted = new Map();
  for (const buyer of buyerRows) {
    for (const entry of buyer.rows) {
      const key = rowKey(entry.row);
      wanted.set(key, [...(wanted.get(key) ?? []), { buyer: buyer.name, entry }]);
    }
  }

  const deckPicks = decks.map((deck) => {
    const picks = [];
    for (const row of deck.rows) {
      let left = row.quantity;
      for (const { buyer, entry } of wanted.get(rowKey(row)) ?? []) {
        const taken = Math.min(left, entry.missing);
        if (taken === 0) continue;
        entry.missing -= taken;
        entry.scryfallId ??= row.printing?.scryfallId;
        entry.sources.push({ deck: deck.name, quantity: taken });
        picks.push({ row, quantity: taken, buyer });
        left -= taken;
      }
      if (left > 0) picks.push({ row, quantity: left, buyer: undefined });
    }
    return { name: deck.name, picks };
  });
  return { decks: deckPicks, buyers: buyerRows };
}

/** @param {{ name: string, edition: string, foil: boolean }} row */
function rowKey(row) {
  return `${row.name}|${row.edition}|${row.foil}`;
}

/**
 * The URL of a printing's card image on Scryfall's image server, built from
 * its Scryfall ID, so showing images costs no Scryfall API requests. The
 * image server isn't rate limited. Double-faced cards show their front.
 *
 * @param {string} scryfallId
 * @param {'small' | 'normal' | 'large'} [size] small is 146×204, normal 488×680
 */
export function cardImageUrl(scryfallId, size = 'normal') {
  return `https://cards.scryfall.io/${size}/front/${scryfallId[0]}/${scryfallId[1]}/${scryfallId}.jpg`;
}
