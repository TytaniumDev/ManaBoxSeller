import { readDecks } from './convert.js';
import { combineDecks, deckName } from './sell-list.js';
import { StoredCache } from './stored-cache.js';
import { fetchBuylist, splitByBuylist, formatDollars } from './card-kingdom-buylist.js';
import { toCardKingdomRows, toCardKingdomCsv, toCards, parseCardKingdomCsv, inCardKingdomOrder } from './card-kingdom.js';
import { toCardConduitCsv } from './cardconduit.js';
import { parseCardConduitOffer, splitByOffer, inOfferOrder, countOffered, isCardConduitOffer } from './cardconduit-offer.js';
import { ProgressSteps } from './progress-steps.js';
import { Tabs } from './tabs.js';
import { CardList } from './card-list.js';
import { assignPicks } from './pick-list.js';
import { lookUpCardTypes } from './scryfall.js';
import { showDeckPicks, showBuyerOrder, showReceiptCards } from './pick-view.js';
import { parseReceipt, indexByReceiptDescription, matchReceipt } from './card-kingdom-receipt.js';

const dropZone = document.querySelector('#drop-zone');
const fileInput = document.querySelector('#file-input');
const stepList = document.querySelector('#steps');
const status = document.querySelector('#status');
const warningList = document.querySelector('#warnings');
const result = document.querySelector('#result');
const deckList = document.querySelector('#decks');
const downloadAllCardKingdomButton = document.querySelector('#download-all-card-kingdom');
const downloadAllCardConduitButton = document.querySelector('#download-all-cardconduit');
const clearButton = document.querySelector('#clear');
const offerSummary = document.querySelector('#offer-summary');
const offerInput = document.querySelector('#offer-input');
const removeOfferButton = document.querySelector('#remove-offer');
const offerInstructions = offerSummary.textContent.trim();
const tabs = new Tabs(document.querySelector('#tabs'));
const cardKingdomCsvInput = document.querySelector('#card-kingdom-csv-input');
const removeCardKingdomCsvButton = document.querySelector('#remove-card-kingdom-csv');
const pickDeckSelect = document.querySelector('#pick-deck');
const pickGroups = document.querySelector('#pick-groups');
const shipEmpty = document.querySelector('#ship-empty');
const ship = document.querySelector('#ship');
const shipOfferStatus = document.querySelector('#ship-offer-status');
const shipCardKingdomStatus = document.querySelector('#ship-card-kingdom-status');
const cardConduitOrder = document.querySelector('#panel-pick-cardconduit');
const cardKingdomOrder = document.querySelector('#panel-pick-card-kingdom');
const receiptForm = document.querySelector('#receipt-form');
const receiptText = document.querySelector('#receipt-text');
const receiptSteps = document.querySelector('#receipt-steps');
const receiptStatus = document.querySelector('#receipt-status');
const receiptCards = document.querySelector('#receipt-cards');
new Tabs(document.querySelector('#views'));
const shipView = document.querySelector('#view-ship');
for (const event of ['click', 'focus']) document.querySelector('#tab-ship').addEventListener(event, () => render());
const pickTabs = new Tabs(document.querySelector('#pick-tabs'));
const cardSizeInputs = [...document.querySelectorAll('.card-size input')];
/** localStorage key for the card size picked on Prep for shipment and Card Kingdom receipt. */
const CARD_SIZE_KEY = 'card-size-px';
/** Most valuable cards first, until a column heading is clicked. */
const byPrice = { key: 'priceCents', descending: true };
const lists = {
  cardKingdom: new CardList(document.querySelector('#panel-card-kingdom'), render, {
    initialSort: byPrice,
    onDownload: (rows) => download(toCardKingdomCsv(rows), combineDecks(decks).fileName),
  }),
  leftovers: new CardList(document.querySelector('#panel-leftovers'), render, {
    onDownload: (rows) => download(toCardConduitCsv(toCards(rows)), combineDecks(decks).leftoversFileName),
  }),
  cardConduit: new CardList(document.querySelector('#panel-cardconduit'), render, { initialSort: byPrice }),
  afterCardConduit: new CardList(document.querySelector('#panel-after-cardconduit'), render, {
    initialSort: byPrice,
    onDownload: (rows) => download(toCardKingdomCsv(rows), combineDecks(decks).afterCardConduitFileName),
  }),
  neither: new CardList(document.querySelector('#panel-neither'), render),
};

/** @type {import('./sell-list.js').Deck[]} */
let decks = [];
/**
 * Scryfall IDs for .txt cards, kept for a week across visits so repeat
 * decks don't hit Scryfall again (Scryfall asks clients to cache for at
 * least a day).
 */
const idCache = new StoredCache('scryfall-ids-v1', 7 * 24 * 60 * 60 * 1000);
/**
 * Card Kingdom's buylist, downloaded once per visit. Every deck in the
 * list was named and priced from it.
 *
 * @type {import('./card-kingdom-buylist.js').Buylist | undefined}
 */
let buylist;
/**
 * Receipt descriptions to Scryfall IDs, built from the buylist the first
 * time a receipt is shown.
 *
 * @type {Map<string, string> | undefined}
 */
let receiptIndex;
/**
 * The cards CardConduit offered to buy, if their CSV was added. Card Kingdom
 * then only gets what CardConduit won't take.
 *
 * @type {import('./cardconduit-offer.js').CardConduitOffer | undefined}
 */
let offer;
/**
 * The Card Kingdom CSV that was sent, if added: the Card Kingdom pick list
 * uses exactly its cards instead of today's buylist.
 *
 * @type {import('./card-kingdom.js').CardKingdomRow[] | undefined}
 */
let sentCardKingdomRows;
/** Card types by Scryfall ID, kept for a month: a printing's type never changes. */
const cardTypes = new StoredCache('scryfall-types-v1', 30 * 24 * 60 * 60 * 1000);
let cardTypesLoading = false;
/** The buyer whose cards By deck shows alone, if a buyer chip is toggled on. */
let shownBuyer;

dropZone.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropZone.classList.add('dragging');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
dropZone.addEventListener('drop', (event) => {
  event.preventDefault();
  dropZone.classList.remove('dragging');
  addFiles([...event.dataTransfer.files]);
});
fileInput.addEventListener('change', () => {
  addFiles([...fileInput.files]);
  fileInput.value = '';
});
downloadAllCardKingdomButton.addEventListener('click', () => {
  const { csv, allCardKingdomFileName } = combineDecks(decks);
  download(csv, allCardKingdomFileName);
});
downloadAllCardConduitButton.addEventListener('click', () => {
  const { rows, allCardConduitFileName } = combineDecks(decks);
  download(toCardConduitCsv(toCards(rows)), allCardConduitFileName);
});
for (const input of [offerInput, cardKingdomCsvInput]) {
  input.addEventListener('change', () => {
    const files = [...input.files];
    input.value = '';
    addSentCsvs(files);
  });
}
removeCardKingdomCsvButton.addEventListener('click', () => {
  sentCardKingdomRows = undefined;
  render();
});
pickDeckSelect.addEventListener('change', () => render());
for (const input of cardSizeInputs) input.addEventListener('input', () => setCardSize(input.value));
setCardSize(readCardSize() ?? cardSizeInputs[0].value);
receiptForm.addEventListener('submit', (event) => {
  event.preventDefault();
  showReceipt(receiptText.value);
});
removeOfferButton.addEventListener('click', () => {
  offer = undefined;
  render();
});
clearButton.addEventListener('click', () => {
  decks = [];
  offer = undefined;
  sentCardKingdomRows = undefined;
  warningList.replaceChildren();
  stepList.hidden = true;
  status.textContent = '';
  render();
});

/**
 * Reads the files, looks up any .txt cards on Scryfall while Card Kingdom's
 * buylist downloads (the first time), then names and prices every card
 * from the buylist and adds the decks to the sell list.
 *
 * @param {File[]} files
 */
async function addFiles(files) {
  if (files.length === 0) return;
  warningList.replaceChildren();
  status.textContent = '';
  const steps = new ProgressSteps(stepList);
  const readStep = steps.add(files.length === 1 ? `Read ${files[0].name}` : `Read ${files.length} files`);
  const hasTxt = files.some((file) => /\.txt$/i.test(file.name));
  const scryfallStep = hasTxt ? steps.add('Look up .txt cards on Scryfall') : undefined;
  const buylistStep = steps.add(
    buylist ? 'Card Kingdom buylist already downloaded' : 'Download Card Kingdom buylist (about 10 MB)',
  );
  const matchStep = steps.add('Match cards to Card Kingdom’s names and prices');

  try {
    const inputs = await readStep.run(() =>
      Promise.all(files.map(async (file) => ({ fileName: file.name, text: await file.text() }))),
    );
    const readAll = () => readDecks(inputs, { idCache });
    const [read] = await Promise.all([scryfallStep ? scryfallStep.run(readAll) : readAll(), loadBuylist(buylistStep)]);

    matchStep.start();
    const failures = [];
    const warnings = [...read.warnings];
    for (const deck of read.decks) {
      if (deck.error) {
        failures.push(`${deck.fileName}: ${deck.error.message}`);
        continue;
      }
      decks = [...decks, { name: deckName(deck.fileName), rows: toCardKingdomRows(deck.cards, buylist.products) }];
      warnings.push(...deck.warnings.map((text) => `${deck.fileName}: ${text}`));
    }
    matchStep.done();
    showWarnings([...failures, ...warnings]);
  } catch (error) {
    showWarnings([`${error.message} Nothing was added; try the files again.`]);
  }
  render();
  status.textContent = summary();
}

/**
 * Shows a pasted Card Kingdom receipt's cards in its order, finding each
 * printing in Card Kingdom's buylist (downloaded first if needed).
 *
 * @param {string} text
 */
async function showReceipt(text) {
  const lines = parseReceipt(text);
  if (lines.length === 0) {
    receiptSteps.hidden = true;
    receiptCards.replaceChildren();
    receiptStatus.textContent = 'No cards found. Paste the receipt’s table, from Description down to Total.';
    return;
  }
  receiptStatus.textContent = '';
  const steps = new ProgressSteps(receiptSteps);
  const buylistStep = steps.add(
    buylist ? 'Card Kingdom buylist already downloaded' : 'Download Card Kingdom buylist (about 10 MB)',
  );
  try {
    await loadBuylist(buylistStep);
  } catch (error) {
    receiptStatus.textContent = `${error.message} Try again.`;
    return;
  }
  receiptIndex ??= indexByReceiptDescription(buylist.products);
  const cards = matchReceipt(lines, receiptIndex);
  showReceiptCards(receiptCards, cards);
  const missing = cards.filter((card) => !card.scryfallId).length;
  receiptStatus.textContent =
    `${countCards(cards)} cards in receipt order.` +
    (missing > 0 ? ` ${missing} not found in Card Kingdom’s list, shown by name.` : '');
}

/** @param {import('./progress-steps.js').Step} step */
async function loadBuylist(step) {
  if (buylist) {
    step.done();
    return;
  }
  buylist = await step.run(async () => {
    try {
      return await fetchBuylist();
    } catch (error) {
      throw new Error(`Couldn't download Card Kingdom's buylist (${error.message}).`);
    }
  });
}

/**
 * Adds the CSVs sent to the buyers, whichever button they came through:
 * CardConduit's offer (it has a header naming SCRYFALL_ID) or the headerless
 * Card Kingdom CSV.
 *
 * @param {File[]} files
 */
async function addSentCsvs(files) {
  const warnings = [];
  for (const file of files) {
    const text = await file.text();
    try {
      if (isCardConduitOffer(text)) {
        const parsed = parseCardConduitOffer(text);
        offer = parsed.offer;
        tabs.select('tab-after-cardconduit');
        warnings.push(...parsed.warnings.map((warning) => `${file.name}: ${warning}`));
      } else {
        const parsed = parseCardKingdomCsv(text);
        if (parsed.rows.length === 0) {
          throw new Error("This isn't a CardConduit offer CSV or a Card Kingdom CSV.");
        }
        sentCardKingdomRows = parsed.rows;
        warnings.push(...parsed.warnings.map((warning) => `${file.name}: ${warning}`));
      }
    } catch (error) {
      warnings.push(`${file.name}: ${error.message}`);
    }
  }
  showWarnings(warnings);
  render();
}

/**
 * The combined decks split by what Card Kingdom is buying and, once
 * CardConduit's offer is added, what's left for Card Kingdom after
 * CardConduit takes its cards.
 */
function sellLists() {
  const { rows } = combineDecks(decks);
  const cardKingdom = splitByBuylist(rows);
  if (!offer) return { cardKingdom };
  const cardConduit = splitByOffer(rows, offer);
  return { cardKingdom, cardConduit, afterCardConduit: splitByBuylist(cardConduit.rest) };
}

function summary() {
  if (decks.length === 0) return '';
  const { rows } = combineDecks(decks);
  const deckCount = decks.length === 1 ? '1 deck' : `${decks.length} decks`;
  return `${countCards(rows)} cards in ${rows.length} rows from ${deckCount}.`;
}

function render() {
  result.hidden = decks.length === 0;
  showDecks();
  offerSummary.textContent = offerInstructions;
  removeOfferButton.hidden = !offer;
  for (const id of ['tab-cardconduit', 'tab-after-cardconduit', 'tab-neither']) tabs.setVisible(id, Boolean(offer));
  removeCardKingdomCsvButton.hidden = !sentCardKingdomRows;
  shipEmpty.hidden = decks.length > 0;
  ship.hidden = decks.length === 0;
  pickTabs.setVisible('tab-pick-cardconduit', Boolean(offer));
  if (decks.length === 0) return;

  const { cardKingdom, cardConduit, afterCardConduit } = sellLists();
  showPicks(cardConduit, (afterCardConduit ?? cardKingdom).selling);
  const prices = `near mint, prices from ${buylist.updatedAt ?? 'today'}`;
  showList('cardKingdom', cardKingdom.selling, `${countCards(cardKingdom.selling)} cards for ${formatDollars(cardKingdom.totalCents)} cash (${prices}).`);
  showList('leftovers', cardKingdom.leftovers, `${countCards(cardKingdom.leftovers)} cards Card Kingdom isn't buying. The download is in CardConduit's generic CSV format.`);
  if (!cardConduit) return;

  offerSummary.textContent = `CardConduit will buy ${countCards(cardConduit.accepted)} of your cards, worth about ${formatDollars(cardConduit.totalCents)} near mint.`;
  showList('cardConduit', cardConduit.accepted, `${countCards(cardConduit.accepted)} cards worth about ${formatDollars(cardConduit.totalCents)} near mint.`);
  showList('afterCardConduit', afterCardConduit.selling, `${countCards(afterCardConduit.selling)} cards CardConduit won't take that Card Kingdom is buying, for ${formatDollars(afterCardConduit.totalCents)} cash (${prices}).`);
  showList('neither', afterCardConduit.leftovers, `${countCards(afterCardConduit.leftovers)} cards neither CardConduit nor Card Kingdom is buying.`);
}

/**
 * Draws the pick lists: what to pull from the chosen deck and where it goes,
 * and the Card Kingdom list in order with the deck each card is in.
 *
 * @param {ReturnType<typeof splitByOffer> | undefined} cardConduit
 * @param {import('./card-kingdom.js').CardKingdomRow[]} cardKingdomRows today's Card Kingdom list
 */
function showPicks(cardConduit, cardKingdomRows) {
  const buyers = [
    ...(cardConduit ? [{ name: 'CardConduit', rows: inOfferOrder(cardConduit.accepted, offer) }] : []),
    { name: 'Card Kingdom', rows: inCardKingdomOrder(sentCardKingdomRows ?? cardKingdomRows) },
  ];
  const picks = assignPicks(decks, buyers);

  const chosen = pickDeckSelect.value;
  pickDeckSelect.replaceChildren(
    ...picks.decks.map(({ name }) => Object.assign(document.createElement('option'), { value: name, textContent: name })),
  );
  if (picks.decks.some(({ name }) => name === chosen)) pickDeckSelect.value = chosen;
  const deck = picks.decks.find(({ name }) => name === pickDeckSelect.value) ?? picks.decks[0];
  if (!shipView.hidden) loadCardTypes(picks.decks);
  showDeckPicks(
    pickGroups,
    deck.picks,
    (id) => (id ? cardTypes.get(id) : 'Other'),
    cardConduit ? 'Not selling' : 'Leftovers (Card Kingdom isn’t buying)',
    {
      only: shownBuyer,
      onChange: (buyer) => {
        shownBuyer = buyer;
        render();
      },
    },
  );

  shipOfferStatus.textContent = cardConduit
    ? `✓ CardConduit's offer added (${countOffered(offer)} cards).`
    : "No CardConduit offer yet, so everything Card Kingdom buys goes to Card Kingdom.";
  shipCardKingdomStatus.textContent = sentCardKingdomRows
    ? `✓ Card Kingdom CSV added (${countCards(sentCardKingdomRows)} cards).`
    : "Card Kingdom cards follow today's buylist. Add the CSV you sent to list exactly those cards.";

  const cardKingdom = picks.buyers.at(-1).rows;
  showOrder(
    cardKingdomOrder,
    cardKingdom,
    sentCardKingdomRows ? "Card Kingdom's order page, from the CSV you added" : "Card Kingdom's order page, from today's list",
  );
  if (cardConduit) {
    const notInDecks = countOffered(offer) - countCards(cardConduit.accepted);
    showOrder(cardConduitOrder, picks.buyers[0].rows, "CardConduit's offer CSV", notInDecks);
  }
}

/**
 * Looks up the types of every card being sold from the decks, so By deck
 * can group them, then redraws. Only runs while Prep for shipment is open,
 * and only asks Scryfall about cards it hasn't seen (75 per request).
 *
 * @param {Array<{ picks: import('./pick-list.js').Pick[] }>} deckPicks
 */
function loadCardTypes(deckPicks) {
  const ids = deckPicks
    .flatMap(({ picks }) => picks)
    .filter((pick) => pick.buyer !== undefined)
    .map((pick) => pick.row.printing?.scryfallId)
    .filter((id) => id && !cardTypes.has(id));
  if (ids.length === 0 || cardTypesLoading) return;
  cardTypesLoading = true;
  lookUpCardTypes(ids, fetch, cardTypes)
    .catch((error) => {
      showWarnings([`Couldn't look up card types on Scryfall (${error.message}).`]);
      for (const id of ids) if (!cardTypes.has(id)) cardTypes.set(id, 'Other');
    })
    .finally(() => {
      cardTypesLoading = false;
      render();
    });
}

/**
 * Shows a buyer's cards numbered in their list's order.
 *
 * @param {HTMLElement} panel holds a `.summary` paragraph and an `ol`
 * @param {import('./pick-list.js').BuyerRow[]} rows
 * @param {string} source what the order follows
 * @param {number} [notInDecks] copies on the list that no deck holds
 */
function showOrder(panel, rows, source, notInDecks = 0) {
  const missing = notInDecks + rows.reduce((sum, { missing }) => sum + missing, 0);
  panel.querySelector('.summary').textContent =
    `${countCards(rows.map(({ row }) => row))} cards in the order of ${source}.` +
    (missing > 0 ? ` ${missing} cards on that list aren't in any deck you've added.` : '');
  showBuyerOrder(panel.querySelector('ol'), rows);
}

/** Tab labels, before their card counts are added. */
const TAB_LABELS = Object.freeze({
  cardKingdom: ['tab-card-kingdom', 'Card Kingdom'],
  leftovers: ['tab-leftovers', 'Leftovers'],
  cardConduit: ['tab-cardconduit', 'CardConduit'],
  afterCardConduit: ['tab-after-cardconduit', 'Rest to Card Kingdom'],
  neither: ['tab-neither', 'Neither buying'],
});

/**
 * @param {keyof typeof lists} name
 * @param {import('./card-kingdom.js').CardKingdomRow[]} rows
 * @param {string} summary
 */
function showList(name, rows, summary) {
  lists[name].show(rows, summary);
  const [tabId, label] = TAB_LABELS[name];
  document.getElementById(tabId).textContent = `${label} (${countCards(rows)})`;
}

function showDecks() {
  deckList.replaceChildren(
    ...decks.map((deck) => {
      const remove = Object.assign(document.createElement('button'), {
        type: 'button',
        textContent: 'Remove',
        onclick: () => {
          decks = decks.filter((other) => other !== deck);
          status.textContent = summary();
          render();
        },
      });
      const li = Object.assign(document.createElement('li'), {
        textContent: `${deck.name} (${countCards(deck.rows)} cards) `,
      });
      li.append(remove);
      return li;
    }),
  );
}

/** The card size picked on an earlier visit, if any. */
function readCardSize() {
  try {
    return localStorage.getItem(CARD_SIZE_KEY);
  } catch {
    return null;
  }
}

/**
 * Sizes the card pictures on every view, keeps the sliders in step and
 * remembers the choice.
 *
 * @param {string} pixels
 */
function setCardSize(pixels) {
  for (const input of cardSizeInputs) input.value = pixels;
  document.querySelector('main').style.setProperty('--card-width', `${cardSizeInputs[0].value}px`);
  try {
    localStorage.setItem(CARD_SIZE_KEY, cardSizeInputs[0].value);
  } catch {
    // Storage blocked: the size just won't be remembered.
  }
}

/** Past this many warnings, only the first few are listed. */
const MAX_WARNINGS = 8;

/** @param {string[]} warnings */
function showWarnings(warnings) {
  const shown = warnings.length > MAX_WARNINGS ? warnings.slice(0, MAX_WARNINGS - 1) : warnings;
  const more = warnings.length - shown.length;
  warningList.replaceChildren(
    ...[...shown, ...(more > 0 ? [`…and ${more} more like these.`] : [])].map((text) =>
      Object.assign(document.createElement('li'), { textContent: text }),
    ),
  );
}

/** @param {Array<{ quantity: number }>} rows */
function countCards(rows) {
  return rows.reduce((sum, row) => sum + row.quantity, 0);
}

/**
 * @param {string} text
 * @param {string} fileName
 */
function download(text, fileName) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
  link.click();
  URL.revokeObjectURL(url);
}
