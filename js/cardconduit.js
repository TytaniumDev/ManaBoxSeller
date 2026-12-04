import { toCsv } from './csv.js';

/**
 * CardConduit's "Generic CSV" columns, as header name → how to read it from
 * a card. Scryfall ID is their preferred identifier; set code, set name and
 * collector number are backups for cards without one.
 *
 * @type {ReadonlyArray<[string, (card: import('./card.js').Card) => string | number]>}
 */
const COLUMNS = Object.freeze([
  ['name', (card) => card.name],
  ['scryfall_id', (card) => card.scryfallId ?? ''],
  ['set_code', (card) => card.setCode],
  ['set', (card) => card.setName ?? ''],
  ['collector_number', (card) => card.collectorNumber],
  ['foil', (card) => FOIL[card.finish]],
  ['quantity', (card) => card.quantity],
]);

/** CardConduit's foil values: empty for non-foil. */
const FOIL = Object.freeze({ normal: '', foil: 'foil', etched: 'etched' });

/**
 * Writes cards as a CardConduit "Generic CSV" for their collection estimate tool.
 *
 * @param {import('./card.js').Card[]} cards
 * @returns {string}
 */
export function toCardConduitCsv(cards) {
  return toCsv([COLUMNS.map(([header]) => header), ...cards.map((card) => COLUMNS.map(([, read]) => read(card)))]);
}
