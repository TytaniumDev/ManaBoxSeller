import { parseCsv } from './csv.js';
import { productKey } from './card-kingdom-buylist.js';

/** CardConduit offer CSV header names this parser reads. */
const COLUMNS = Object.freeze({
  quantity: 'QUANTITY',
  value: 'NM_VALUE',
  foil: 'FOIL',
  scryfallId: 'SCRYFALL_ID',
});

/**
 * One printing CardConduit will buy.
 *
 * @typedef {object} OfferedCard
 * @property {number} quantity   how many copies they'll take
 * @property {number} priceCents near-mint value of one copy
 */

/**
 * What CardConduit will buy, keyed by {@link productKey}.
 *
 * @typedef {Map<string, OfferedCard>} CardConduitOffer
 */

/**
 * Whether a CSV looks like CardConduit's offer: its header names every
 * column this parser reads.
 *
 * @param {string} text
 */
export function isCardConduitOffer(text) {
  const [header = []] = parseCsv(text);
  return Object.values(COLUMNS).every((column) => header.includes(column));
}

/**
 * Parses the CSV CardConduit gives back after an estimate: the cards it will
 * buy, with columns QUANTITY, NM_VALUE, SET_CODE, SET_NAME, NAME, RARITY,
 * COLLECTOR_NUMBER., FOIL ("FOIL" or empty), NOTES and SCRYFALL_ID. Only
 * quantity, value, foil and Scryfall ID are read. NM_VALUE is per copy:
 * summing QUANTITY × NM_VALUE comes closest to the total CardConduit shows.
 * Rows for the same printing are summed; the first row's value is kept.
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
    const value = Number.parseFloat(row[index.value]);
    if (!scryfallId || !Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(value)) {
      warnings.push(`Line ${line}: skipped, needs a Scryfall ID, quantity and value.`);
      return;
    }
    const key = productKey(scryfallId, row[index.foil].trim() !== '');
    const existing = offer.get(key);
    if (existing) existing.quantity += quantity;
    else offer.set(key, { quantity, priceCents: Math.round(value * 100) });
  });
  return { offer, warnings };
}

/**
 * Splits sell-list rows into the copies CardConduit will buy, each with its
 * value for one copy, and the rest. Rows are matched to the offer by their
 * ManaBox printing's Scryfall ID and foil; if CardConduit takes fewer copies
 * than a row has, the extra copies are left over.
 *
 * @template {import('./card-kingdom.js').CardKingdomRow} Row
 * @param {Row[]} rows
 * @param {CardConduitOffer} offer
 * @returns {{ accepted: Array<Row & { priceCents: number }>, rest: Row[], totalCents: number }}
 */
export function splitByOffer(rows, offer) {
  const remaining = new Map([...offer].map(([key, card]) => [key, card.quantity]));
  const accepted = [];
  const rest = [];
  for (const row of rows) {
    const id = row.printing?.scryfallId;
    const key = id ? productKey(id, row.foil) : undefined;
    const taken = key ? Math.min(row.quantity, remaining.get(key) ?? 0) : 0;
    if (taken > 0) {
      remaining.set(key, remaining.get(key) - taken);
      accepted.push({ ...row, quantity: taken, priceCents: offer.get(key).priceCents });
    }
    if (row.quantity > taken) rest.push({ ...row, quantity: row.quantity - taken });
  }
  const totalCents = accepted.reduce((sum, row) => sum + row.priceCents * row.quantity, 0);
  return { accepted, rest, totalCents };
}

/**
 * Puts the rows CardConduit is taking in the order of their offer CSV, so
 * the cards can be packed in that order. Rows not in the offer go last.
 *
 * @template {import('./card-kingdom.js').CardKingdomRow} Row
 * @param {Row[]} rows
 * @param {CardConduitOffer} offer
 * @returns {Row[]} a sorted copy
 */
export function inOfferOrder(rows, offer) {
  const position = new Map([...offer.keys()].map((key, i) => [key, i]));
  const positionOf = (row) => {
    const id = row.printing?.scryfallId;
    return (id && position.get(productKey(id, row.foil))) ?? offer.size;
  };
  return [...rows].sort((a, b) => positionOf(a) - positionOf(b));
}

/**
 * How many copies the offer holds in all.
 *
 * @param {CardConduitOffer} offer
 */
export function countOffered(offer) {
  return [...offer.values()].reduce((sum, card) => sum + card.quantity, 0);
}
