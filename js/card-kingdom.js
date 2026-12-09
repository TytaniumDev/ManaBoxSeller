import { parseCsv, toCsv } from './csv.js';
import { productKey } from './card-kingdom-buylist.js';

/**
 * @typedef {object} CardKingdomRow
 * @property {string} name
 * @property {string} edition
 * @property {boolean} foil
 * @property {number} quantity
 * @property {Omit<import('./card.js').Card, 'quantity'>} [printing]
 *   the ManaBox card this row came from, used to write rows back out for
 *   CardConduit
 * @property {import('./card-kingdom-buylist.js').CardKingdomProduct} [product]
 *   Card Kingdom's listing for this card, if they stock it
 */

/**
 * Converts cards to Card Kingdom sell-list rows, using Card Kingdom's own
 * name and edition for each printing, e.g. "Ransom Note (0045)" in
 * "Murders at Karlov Manor Commander Decks". Cards Card Kingdom doesn't
 * list keep their ManaBox name and set. Rows with the same name, edition
 * and foil are merged and their quantities summed.
 *
 * @param {import('./card.js').Card[]} cards
 * @param {Map<string, import('./card-kingdom-buylist.js').CardKingdomProduct>} products
 *   from Card Kingdom's price list, keyed by productKey
 * @returns {CardKingdomRow[]}
 */
export function toCardKingdomRows(cards, products) {
  return mergeRows(
    cards.map(({ quantity, ...printing }) => {
      const foil = printing.finish !== 'normal';
      const product = printing.scryfallId ? products.get(productKey(printing.scryfallId, foil)) : undefined;
      return {
        name: product?.title ?? printing.name,
        edition: product?.edition ?? printing.setName ?? printing.setCode,
        foil,
        quantity,
        printing,
        product,
      };
    }),
  );
}

/**
 * Merges rows with the same name, edition and foil by summing their
 * quantities, and sorts the result by name then edition. Used both within
 * one deck and to combine several decks into one sell list.
 *
 * @param {CardKingdomRow[]} rows
 * @returns {CardKingdomRow[]}
 */
export function mergeRows(rows) {
  /** @type {Map<string, CardKingdomRow>} */
  const merged = new Map();

  for (const row of rows) {
    const key = `${row.name}|${row.edition}|${row.foil}`;
    const existing = merged.get(key);
    if (existing) existing.quantity += row.quantity;
    else merged.set(key, { ...row });
  }

  return [...merged.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.edition.localeCompare(b.edition),
  );
}

/**
 * Sorts rows the way Card Kingdom lists a sell order once it's imported, so
 * cards can be packed in the order they check them: by edition, foils
 * before non-foils within an edition (they show as "<edition> Foil"), then
 * by name. Returns a new array.
 *
 * @template {{ name: string, edition: string, foil: boolean }} T
 * @param {T[]} rows
 * @returns {T[]}
 */
export function inCardKingdomOrder(rows) {
  return [...rows].sort(
    (a, b) => a.edition.localeCompare(b.edition) || Number(b.foil) - Number(a.foil) || a.name.localeCompare(b.name),
  );
}

/**
 * Formats rows as a Card Kingdom sell-list CSV: no header,
 * columns name, edition, foil (TRUE/FALSE), quantity.
 *
 * @param {CardKingdomRow[]} rows
 * @returns {string}
 */
export function toCardKingdomCsv(rows) {
  return toCsv(rows.map((row) => [row.name, row.edition, row.foil ? 'TRUE' : 'FALSE', row.quantity]));
}

/**
 * Turns rows back into the ManaBox cards they came from, with each row's
 * quantity, e.g. to write them out for CardConduit.
 *
 * @param {CardKingdomRow[]} rows
 * @returns {import('./card.js').Card[]}
 */
export function toCards(rows) {
  return rows.map((row) => ({ ...row.printing, quantity: row.quantity }));
}

/**
 * Reads a Card Kingdom sell-list CSV (as written by {@link toCardKingdomCsv})
 * back into rows, in the file's order. Lines without a name or a whole
 * quantity are skipped and reported.
 *
 * @param {string} text
 * @returns {{ rows: CardKingdomRow[], warnings: string[] }}
 */
export function parseCardKingdomCsv(text) {
  const rows = [];
  const warnings = [];
  parseCsv(text).forEach(([name = '', edition = '', foil = '', quantity = ''], i) => {
    const count = Number.parseInt(quantity, 10);
    if (!name.trim() || !Number.isInteger(count) || count < 1) {
      warnings.push(`Line ${i + 1}: skipped, needs a name, set, foil and quantity.`);
      return;
    }
    rows.push({
      name: name.trim(),
      edition: edition.trim(),
      foil: ['true', '1', 'yes'].includes(foil.trim().toLowerCase()),
      quantity: count,
    });
  });
  return { rows, warnings };
}
