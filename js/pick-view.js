import { cardImageUrl } from './pick-list.js';

/**
 * Draws the pick lists from {@link import('./pick-list.js').assignPicks}:
 * one deck's cards grouped by where they're going, and a buyer's list in
 * its own order. Every card shows its picture so it's easy to spot.
 */

/**
 * Shows one deck's picks, a group per buyer, then the copies no one is
 * buying (folded away, since they stay in the deck).
 *
 * @param {HTMLElement} container
 * @param {import('./pick-list.js').Pick[]} picks
 * @param {string[]} buyerNames in the order to show them
 * @param {string} unsoldLabel e.g. "Not selling"
 */
export function showDeckPicks(container, picks, buyerNames, unsoldLabel) {
  const groups = buyerNames.map((name) => ({ title: name, picks: picks.filter((pick) => pick.buyer === name) }));
  const unsold = picks.filter((pick) => pick.buyer === undefined);
  container.replaceChildren(
    ...groups.map(({ title, picks }) => pickGroup(document.createElement('section'), title, picks)),
    pickGroup(document.createElement('details'), unsoldLabel, unsold),
  );
}

/**
 * @param {HTMLElement} element a section, or a details element to fold the group away
 * @param {string} title
 * @param {import('./pick-list.js').Pick[]} picks
 */
function pickGroup(element, title, picks) {
  const heading = document.createElement(element.localName === 'details' ? 'summary' : 'h3');
  heading.textContent = `${title} (${countCopies(picks)})`;
  element.className = 'pick-group';
  element.append(heading);
  if (picks.length === 0) {
    element.append(Object.assign(document.createElement('p'), { textContent: 'None from this deck.' }));
    return element;
  }
  const grid = Object.assign(document.createElement('ul'), { className: 'card-grid' });
  const sorted = [...picks].sort((a, b) => a.row.name.localeCompare(b.row.name));
  grid.append(
    ...sorted.map((pick) => {
      const li = document.createElement('li');
      li.append(cardImage(pick.row.printing?.scryfallId, pick.row.name), cardCaption(pick.row, pick.quantity));
      return li;
    }),
  );
  element.append(grid);
  return element;
}

/**
 * Shows a buyer's rows numbered in their list's order, each with the decks
 * its copies come from.
 *
 * @param {HTMLOListElement} list
 * @param {import('./pick-list.js').BuyerRow[]} rows
 */
export function showBuyerOrder(list, rows) {
  list.replaceChildren(
    ...rows.map(({ row, scryfallId, sources, missing }, i) => {
      const li = document.createElement('li');
      const details = document.createElement('div');
      const from = sources.map(({ deck, quantity }) => `${deck} (${quantity})`).join(', ');
      details.append(
        cardCaption(row, row.quantity),
        Object.assign(document.createElement('p'), { className: 'from', textContent: from ? `From ${from}` : '' }),
      );
      if (missing > 0) {
        details.append(
          Object.assign(document.createElement('p'), {
            className: 'missing',
            textContent: `${missing} not found in your decks`,
          }),
        );
      }
      const position = Object.assign(document.createElement('span'), { className: 'position', textContent: `${i + 1}.` });
      li.append(position, cardImage(scryfallId, row.name), details);
      return li;
    }),
  );
}

/**
 * @param {string | undefined} scryfallId
 * @param {string} name
 */
function cardImage(scryfallId, name) {
  if (!scryfallId) return Object.assign(document.createElement('div'), { className: 'card-image', textContent: name });
  return Object.assign(document.createElement('img'), {
    className: 'card-image',
    src: cardImageUrl(scryfallId),
    alt: name,
    loading: 'lazy',
  });
}

/**
 * @param {import('./card-kingdom.js').CardKingdomRow} row
 * @param {number} quantity
 */
function cardCaption(row, quantity) {
  const caption = Object.assign(document.createElement('p'), { className: 'caption' });
  const name = Object.assign(document.createElement('strong'), { textContent: `${quantity}× ${row.name}` });
  caption.append(name, document.createElement('br'), `${row.edition}${row.foil ? ' · Foil' : ''}`);
  return caption;
}

/** @param {Array<{ quantity: number }>} picks */
function countCopies(picks) {
  return picks.reduce((sum, pick) => sum + pick.quantity, 0);
}
