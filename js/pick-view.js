import { cardImageUrl } from './pick-list.js';
import { CARD_TYPES } from './scryfall.js';

/**
 * Draws the pick lists from {@link import('./pick-list.js').assignPicks}:
 * one deck's cards grouped by where they're going, and a buyer's list in
 * its own order. Every card shows its picture so it's easy to spot.
 */

/**
 * Shows the cards to pull from one deck, grouped by card type, each labelled
 * in a box coloured by the buyer it goes to. The copies no one is buying come last, folded
 * away, since they stay in the deck.
 *
 * @param {HTMLElement} container
 * @param {import('./pick-list.js').Pick[]} picks
 * @param {(scryfallId: string | undefined) => string | undefined} typeOf
 *   a card's type, or undefined while types are still loading
 * @param {string} unsoldLabel e.g. "Not selling"
 * @param {object} [filter] the buyer chips above the cards toggle a filter
 * @param {string} [filter.only] show only this buyer's cards
 * @param {(buyer: string | undefined) => void} [filter.onChange] called with the
 *   buyer to show only, or undefined to show everything again
 */
export function showDeckPicks(container, picks, typeOf, unsoldLabel, { only, onChange } = {}) {
  const buyers = [...new Set(picks.map((pick) => pick.buyer).filter((buyer) => buyer !== undefined))];
  const shown = buyers.includes(only) ? only : undefined;
  const sold = picks.filter((pick) => pick.buyer !== undefined && (shown === undefined || pick.buyer === shown));
  const unsold = shown === undefined ? picks.filter((pick) => pick.buyer === undefined) : [];
  const typed = sold.map((pick) => ({ pick, type: typeOf(pick.row.printing?.scryfallId) }));
  const groups = typed.some(({ type }) => type === undefined)
    ? [{ title: 'Cards to pull (loading card types…)', picks: sold }]
    : CARD_TYPES.map((type) => ({
        title: type === 'Other' ? 'Other' : `${type}s`.replace('Sorcerys', 'Sorceries'),
        picks: typed.filter((entry) => entry.type === type).map(({ pick }) => pick),
      })).filter((group) => group.picks.length > 0);
  if (sold.length === 0) groups.push({ title: 'Cards to pull', picks: [] });
  const legend = Object.assign(document.createElement('p'), { className: 'buyer-legend' });
  for (const name of buyers) {
    const chip = Object.assign(document.createElement('button'), {
      type: 'button',
      className: `buyer ${buyerClass(name)}`,
      textContent: name,
      title: shown === name ? 'Show every buyer’s cards' : `Show only ${name}’s cards`,
      onclick: () => onChange?.(shown === name ? undefined : name),
    });
    chip.setAttribute('aria-pressed', String(shown === name));
    if (shown !== undefined && shown !== name) chip.classList.add('hiding');
    legend.append(chip);
  }
  container.replaceChildren(
    legend,
    ...groups.map(({ title, picks }) => pickGroup(document.createElement('section'), title, picks)),
    ...(shown === undefined ? [pickGroup(document.createElement('details'), unsoldLabel, unsold)] : []),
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
    element.append(Object.assign(document.createElement('p'), { textContent: 'Nothing to pull from this deck.' }));
    return element;
  }
  const grid = Object.assign(document.createElement('ul'), { className: 'card-grid' });
  const sorted = [...picks].sort((a, b) => a.row.name.localeCompare(b.row.name));
  grid.append(
    ...sorted.map((pick) => {
      const li = document.createElement('li');
      if (pick.buyer) li.className = `buyer ${buyerClass(pick.buyer)}`;
      li.title = pick.buyer ?? '';
      li.append(cardImage(pick.row.printing?.scryfallId, pick.row.name));
      li.append(cardCaption(pick.row, pick.quantity, { small: Boolean(pick.buyer) }));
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
 * Shows a Card Kingdom receipt's cards as a grid in the receipt's order,
 * each numbered, with its quantity when it's more than one and a label on foils.
 *
 * @param {HTMLOListElement} list
 * @param {Array<import('./card-kingdom-receipt.js').ReceiptLine & { scryfallId?: string }>} cards
 */
export function showReceiptCards(list, cards) {
  list.replaceChildren(
    ...cards.map(({ description, quantity, foil, scryfallId }, i) => {
      const li = Object.assign(document.createElement('li'), { title: description });
      const badge = Object.assign(document.createElement('span'), {
        className: 'position',
        textContent: quantity > 1 ? `${i + 1} · ${quantity}×` : `${i + 1}`,
      });
      li.append(cardImage(scryfallId, description), badge);
      if (foil) {
        li.classList.add('foil');
        li.append(Object.assign(document.createElement('span'), { className: 'foil-label', textContent: 'Foil' }));
      }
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
 * @param {{ small?: boolean }} [options] small under a buyer label
 */
function cardCaption(row, quantity, { small = false } = {}) {
  const caption = Object.assign(document.createElement('p'), { className: small ? 'caption small' : 'caption' });
  const name = Object.assign(document.createElement('strong'), { textContent: `${quantity}× ${row.name}` });
  caption.append(name, document.createElement('br'), `${row.edition}${row.foil ? ' · Foil' : ''}`);
  return caption;
}

/**
 * The CSS class that colours a buyer's cards, e.g. "buyer-card-kingdom" or "buyer-card-conduit".
 *
 * @param {string} buyer
 */
function buyerClass(buyer) {
  return `buyer-${buyer.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().replaceAll(' ', '-')}`;
}

/** @param {Array<{ quantity: number }>} picks */
function countCopies(picks) {
  return picks.reduce((sum, pick) => sum + pick.quantity, 0);
}
