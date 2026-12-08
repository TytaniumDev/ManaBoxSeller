import { parseCsv } from './csv.js';
import { productKey } from './card-kingdom-buylist.js';

/** CardConduit offer CSV header names this parser reads. */
const COLUMNS = Object.freeze({
  quantity: 'QUANTITY',
  foil: 'FOIL',
  scryfallId: 'SCRYFALL_ID',
});

/**
 * Copies CardConduit will buy, keyed by {@link productKey}.
 *
 * @typedef {Map<string, number>} CardConduitOffer
 */

/**
 * Parses the CSV CardConduit gives back after an estimate: the cards it will
 * buy, with columns QUANTITY, NM_VALUE, SET_CODE, SET_NAME, NAME, RARITY,
 * COLLECTOR_NUMBER., FOIL ("FOIL" or empty), NOTES and SCRYFALL_ID. Only
 * quantity, foil and Scryfall ID are read; rows for the same printing are
 * summed.
 *
 * @param {string} text
 * @returns {{ offer: CardConduitOffer, warnings: string[] }}
 */
export function parseCardConduitOffer(text) {
  const [header, ...rows] = parseCsv(text);
  const index = Object.fromEntries(
    Object.entries(COLUMNS).map(([key, column]) => [key, header ? header.indexOf(column) : -1]),
  );
  const missing = Object.entries(COLUMNS)
    .filter(([key]) => index[key] === -1)
    .map(([, column]) => column);
  if (missing.length > 0) {
    throw new Error(`This doesn't look like a CardConduit offer CSV (missing ${missing.join(', ')}).`);
  }

  /** @type {CardConduitOffer} */
  const offer = new Map();
  const warnings = [];
  rows.forEach((row, i) => {
    const line = i + 2; // 1-based, after the header
    const quantity = Number.parseInt(row[index.quantity], 10);
    const scryfallId = row[index.scryfallId]?.trim();
    if (!scryfallId || !Number.isInteger(quantity) || quantity < 1) {
      warnings.push(`Line ${line}: skipped, needs a Scryfall ID and a quantity.`);
      return;
    }
    const key = productKey(scryfallId, row[index.foil].trim() !== '');
    offer.set(key, (offer.get(key) ?? 0) + quantity);
  });
  return { offer, warnings };
}

/**
 * Splits sell-list rows into the copies CardConduit will buy and the rest.
 * Rows are matched to the offer by their ManaBox printing's Scryfall ID and
 * foil; if CardConduit takes fewer copies than a row has, the extra copies
 * are left over.
 *
 * @template {import('./card-kingdom.js').CardKingdomRow} Row
 * @param {Row[]} rows
 * @param {CardConduitOffer} offer
 * @returns {{ accepted: Row[], rest: Row[] }}
 */
export function splitByOffer(rows, offer) {
  const remaining = new Map(offer);
  const accepted = [];
  const rest = [];
  for (const row of rows) {
    const id = row.printing?.scryfallId;
    const key = id ? productKey(id, row.foil) : undefined;
    const taken = key ? Math.min(row.quantity, remaining.get(key) ?? 0) : 0;
    if (taken > 0) {
      remaining.set(key, remaining.get(key) - taken);
      accepted.push({ ...row, quantity: taken });
    }
    if (row.quantity > taken) rest.push({ ...row, quantity: row.quantity - taken });
  }
  return { accepted, rest };
}
