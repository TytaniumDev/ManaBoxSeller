import { readDecks } from './convert.js';
import { combineDecks, deckName } from './sell-list.js';
import { StoredCache } from './stored-cache.js';
import { fetchBuylist, splitByBuylist, formatDollars } from './card-kingdom-buylist.js';
import { toCardKingdomRows, toCardKingdomCsv, toCards, parseCardKingdomCsv } from './card-kingdom.js';
import { toCardConduitCsv } from './cardconduit.js';
import { parseCardConduitOffer, splitByOffer } from './cardconduit-offer.js';
import { ProgressSteps } from './progress-steps.js';
import { Tabs } from './tabs.js';
import { CardList } from './card-list.js';
import { assignPicks } from './pick-list.js';
import { showDeckPicks, showBuyerOrder } from './pick-view.js';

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
const pickOrderSummary = document.querySelector('#panel-pick-order .summary');
const pickOrder = document.querySelector('#pick-order');
new Tabs(document.querySelector('#pick-tabs'));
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
 * The cards CardConduit offered to buy, if their CSV was added. Card Kingdom
 * then only gets what CardConduit won't take.
 *
 * @type {import('./cardconduit-offer.js').CardConduitOffer | undefined}
 */
let offer;
/**
 * The Card Kingdom CSV that was sent, if added: the Card Kingdom pick order
 * follows it exactly instead of today's buylist.
 *
 * @type {import('./card-kingdom.js').CardKingdomRow[] | undefined}
 */
let sentCardKingdomRows;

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
offerInput.addEventListener('change', async () => {
  const [file] = offerInput.files;
  offerInput.value = '';
  if (!file) return;
  try {
    const parsed = parseCardConduitOffer(await file.text());
    offer = parsed.offer;
    tabs.select('tab-after-cardconduit');
    showWarnings(parsed.warnings.map((text) => `${file.name}: ${text}`));
  } catch (error) {
    showWarnings([`${file.name}: ${error.message}`]);
  }
  render();
});
cardKingdomCsvInput.addEventListener('change', async () => {
  const [file] = cardKingdomCsvInput.files;
  cardKingdomCsvInput.value = '';
  if (!file) return;
  const parsed = parseCardKingdomCsv(await file.text());
  sentCardKingdomRows = parsed.rows;
  showWarnings(parsed.warnings.map((text) => `${file.name}: ${text}`));
  render();
});
removeCardKingdomCsvButton.addEventListener('click', () => {
  sentCardKingdomRows = undefined;
  render();
});
pickDeckSelect.addEventListener('change', () => render());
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
    ...(cardConduit ? [{ name: 'CardConduit', rows: cardConduit.accepted }] : []),
    { name: 'Card Kingdom', rows: sentCardKingdomRows ?? cardKingdomRows },
  ];
  const picks = assignPicks(decks, buyers);

  const chosen = pickDeckSelect.value;
  pickDeckSelect.replaceChildren(
    ...picks.decks.map(({ name }) => Object.assign(document.createElement('option'), { value: name, textContent: name })),
  );
  if (picks.decks.some(({ name }) => name === chosen)) pickDeckSelect.value = chosen;
  const deck = picks.decks.find(({ name }) => name === pickDeckSelect.value) ?? picks.decks[0];
  showDeckPicks(
    pickGroups,
    deck.picks,
    buyers.map(({ name }) => name),
    cardConduit ? 'Not selling' : 'Leftovers (Card Kingdom isn’t buying)',
  );

  const order = picks.buyers.at(-1).rows;
  const missing = order.reduce((sum, { missing }) => sum + missing, 0);
  const source = sentCardKingdomRows ? 'the Card Kingdom CSV you added' : 'the Card Kingdom list above';
  pickOrderSummary.textContent =
    `${countCards(order.map(({ row }) => row))} cards in the order of ${source}.` +
    (missing > 0 ? ` ${missing} of them aren't in any deck you've added.` : '');
  showBuyerOrder(pickOrder, order);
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

/** @param {string[]} warnings */
function showWarnings(warnings) {
  warningList.replaceChildren(
    ...warnings.map((text) => Object.assign(document.createElement('li'), { textContent: text })),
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
