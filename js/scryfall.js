const COLLECTION_URL = 'https://api.scryfall.com/cards/collection';
const BATCH_SIZE = 75; // Scryfall's limit per request
const BATCH_DELAY_MS = 100; // Scryfall asks for at most ~10 requests/second

/**
 * What this site keeps from a Scryfall card.
 *
 * @typedef {object} ScryfallPrinting
 * @property {string} id
 * @property {string} set_name
 */

/**
 * Fills in `scryfallId` and `setName` for cards that don't have a
 * Scryfall ID yet (i.e. cards from a .txt export), using the printing's
 * set code and collector number. CSV exports already have IDs, so they
 * make no requests.
 *
 * Answers are stored in `cache`; pass the same cache to later calls to
 * skip printings already looked up.
 *
 * @param {import('./card.js').Card[]} cards
 * @param {typeof fetch} [fetchFn] injectable for tests
 * @param {Pick<Map<string, ScryfallPrinting>, 'has' | 'get' | 'set'>} [cache]
 *   "set|collector number" → printing, e.g. a Map or a StoredCache
 * @returns {Promise<{ cards: import('./card.js').Card[], warnings: string[] }>}
 */
export async function resolveScryfallIds(cards, fetchFn = fetch, cache = new Map()) {
  const identifiers = uniqueBy(
    cards.filter((card) => !card.scryfallId && !cache.has(printingKey(card))),
    printingKey,
  ).map((card) => ({ set: card.setCode.toLowerCase(), collector_number: card.collectorNumber }));

  for (const card of await fetchCollection(identifiers, fetchFn)) {
    cache.set(printingKey({ setCode: card.set, collectorNumber: card.collector_number }), {
      id: card.id,
      set_name: card.set_name,
    });
  }

  const warnings = [];
  const resolved = cards.map((card) => {
    if (card.scryfallId) return card;
    const match = cache.get(printingKey(card));
    if (!match) {
      warnings.push(`${card.name} (${card.setCode} ${card.collectorNumber}) wasn't found on Scryfall.`);
      return card;
    }
    return { ...card, scryfallId: match.id, setName: match.set_name };
  });
  return { cards: resolved, warnings };
}

/**
 * Looks up each printing's main card type (see {@link cardType}) by Scryfall
 * ID, e.g. to group a deck's cards. Types never change, so answers are kept
 * in `cache` and only unknown IDs are requested, 75 per request.
 *
 * @param {string[]} ids
 * @param {typeof fetch} [fetchFn] injectable for tests
 * @param {Pick<Map<string, string>, 'has' | 'get' | 'set'>} [cache] Scryfall ID → card type
 * @returns {Promise<void>} once every ID is in the cache ("Other" if Scryfall doesn't know it)
 */
export async function lookUpCardTypes(ids, fetchFn = fetch, cache = new Map()) {
  const missing = [...new Set(ids)].filter((id) => !cache.has(id));
  if (missing.length === 0) return;
  for (const card of await fetchCollection(missing.map((id) => ({ id })), fetchFn)) {
    cache.set(card.id, cardType(card.type_line ?? card.card_faces?.[0]?.type_line ?? ''));
  }
  for (const id of missing) if (!cache.has(id)) cache.set(id, 'Other');
}

/**
 * Card types in the order a deck list shows them.
 */
export const CARD_TYPES = Object.freeze([
  'Creature',
  'Planeswalker',
  'Battle',
  'Instant',
  'Sorcery',
  'Artifact',
  'Enchantment',
  'Land',
  'Other',
]);

/**
 * The one type a card is listed under, from its type line: creatures and
 * lands win over their other types (an artifact creature is a creature, an
 * artifact land a land). Double-faced cards go by their front.
 *
 * @param {string} typeLine e.g. "Artifact Creature — Golem"
 */
export function cardType(typeLine) {
  const types = typeLine.split(' // ')[0].split(' — ')[0].split(' ');
  const order = ['Creature', 'Land', ...CARD_TYPES.filter((type) => type !== 'Creature' && type !== 'Land')];
  return order.find((type) => types.includes(type)) ?? 'Other';
}

/**
 * Asks Scryfall's collection endpoint for cards, 75 identifiers per request
 * and at most ~10 requests a second, as Scryfall asks.
 *
 * @param {object[]} identifiers e.g. { id } or { set, collector_number }
 * @param {typeof fetch} fetchFn
 * @returns {Promise<any[]>} the cards Scryfall found
 */
async function fetchCollection(identifiers, fetchFn) {
  const cards = [];
  for (let i = 0; i < identifiers.length; i += BATCH_SIZE) {
    if (i > 0) await delay(BATCH_DELAY_MS);
    const response = await fetchFn(COLLECTION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ identifiers: identifiers.slice(i, i + BATCH_SIZE) }),
    });
    if (!response.ok) throw new Error(`Scryfall request failed (${response.status}).`);
    const { data } = await response.json();
    cards.push(...data);
  }
  return cards;
}

function printingKey({ setCode, collectorNumber }) {
  return `${setCode.toLowerCase()}|${collectorNumber}`;
}

function uniqueBy(items, keyFn) {
  return [...new Map(items.map((item) => [keyFn(item), item])).values()];
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
