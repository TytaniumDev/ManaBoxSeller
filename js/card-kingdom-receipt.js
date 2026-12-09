import { productKey } from './card-kingdom-buylist.js';

/**
 * Card Kingdom's sell-order receipt, pasted as text from their site. Each
 * card is one line: "<edition>[ Foil]: <title>", quantity, price, total,
 * separated by tabs (or spaces). Lines that aren't cards, such as the
 * header, subtotal and store-credit bonus, are skipped.
 */

/**
 * One card line of a receipt.
 *
 * @typedef {object} ReceiptLine
 * @property {string} description e.g. "Foundations: Swamp (0286)"
 * @property {number} quantity
 * @property {boolean} foil       the edition ends in " Foil", e.g. "Secrets of Strixhaven Foil: Skycoach Conductor"
 */

/** "<description> <qty> <price> <total>", the prices with or without "$". */
const CARD_LINE = /^(.+?)\s+(\d+)\s+\$?\d[\d,]*\.\d\d\s+\$?\d[\d,]*\.\d\d$/;

/** Card Kingdom writes foils as "<edition> Foil: <title>". */
const FOIL = / Foil: /;

/**
 * Reads the card lines of a receipt, in the receipt's order.
 *
 * @param {string} text
 * @returns {ReceiptLine[]}
 */
export function parseReceipt(text) {
  const lines = [];
  for (const line of text.split(/\r?\n/)) {
    const match = CARD_LINE.exec(line.trim());
    if (match && match[1].includes(': ')) {
      const description = match[1].trim();
      lines.push({ description, quantity: Number(match[2]), foil: FOIL.test(description) });
    }
  }
  return lines;
}

/**
 * Indexes Card Kingdom products by how a receipt describes them, e.g.
 * "Murders at Karlov Manor Commander Decks Foil: Nelly Borca, Impulsive Accuser".
 *
 * @param {Map<string, import('./card-kingdom-buylist.js').CardKingdomProduct>} products
 *   keyed by {@link productKey}, as the buylist holds them
 * @returns {Map<string, string>} receipt description to Scryfall ID
 */
export function indexByReceiptDescription(products) {
  const index = new Map();
  for (const [key, product] of products) {
    const [scryfallId, finish] = key.split('|');
    const description = `${product.edition}${finish === 'foil' ? ' Foil' : ''}: ${product.title}`;
    if (!index.has(description)) index.set(description, scryfallId);
  }
  return index;
}

/**
 * Finds each receipt line's printing.
 *
 * @param {ReceiptLine[]} lines
 * @param {Map<string, string>} index from {@link indexByReceiptDescription}
 * @returns {Array<ReceiptLine & { scryfallId?: string }>} in the receipt's order;
 *   scryfallId is missing for lines Card Kingdom's list doesn't have
 */
export function matchReceipt(lines, index) {
  return lines.map((line) => ({ ...line, scryfallId: index.get(line.description) }));
}
