import { mergeRows, toCardKingdomCsv } from './card-kingdom.js';

/**
 * One converted ManaBox export.
 *
 * @typedef {object} Deck
 * @property {string} name  file name without its extension, e.g. "Blame Game"
 * @property {import('./card-kingdom.js').CardKingdomRow[]} rows
 */

/**
 * Strips the extension from a file name to get the deck's name.
 *
 * @param {string} fileName
 */
export function deckName(fileName) {
  return fileName.replace(/\.[^.]+$/, '');
}

/**
 * Combines several converted decks into one Card Kingdom sell list,
 * summing quantities of identical cards across decks.
 *
 * @param {Deck[]} decks
 */
export function combineDecks(decks) {
  const rows = mergeRows(decks.flatMap((deck) => deck.rows));
  const fileName =
    decks.length === 1 ? `${decks[0].name} - Card Kingdom.csv` : `Card Kingdom sell list (${decks.length} decks).csv`;
  const leftoversFileName =
    decks.length === 1 ? `${decks[0].name} - Leftovers.csv` : `Leftovers (${decks.length} decks).csv`;
  const afterCardConduitFileName =
    decks.length === 1
      ? `${decks[0].name} - Card Kingdom after CardConduit.csv`
      : `Card Kingdom after CardConduit (${decks.length} decks).csv`;
  const allCards = decks.length === 1 ? `${decks[0].name} - All cards` : `All cards (${decks.length} decks)`;
  return {
    rows,
    csv: toCardKingdomCsv(rows),
    fileName,
    leftoversFileName,
    afterCardConduitFileName,
    allCardKingdomFileName: `${allCards} (Card Kingdom).csv`,
    allCardConduitFileName: `${allCards} (CardConduit).csv`,
  };
}
