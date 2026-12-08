import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCardConduitOffer, splitByOffer } from '../js/cardconduit-offer.js';
import { productKey } from '../js/card-kingdom-buylist.js';
import { readSample } from './helpers.js';

const row = (scryfallId, quantity, foil = false) => ({
  name: `Card ${scryfallId}`,
  edition: 'Bloomburrow',
  foil,
  quantity,
  printing: { name: `Card ${scryfallId}`, setCode: 'BLB', collectorNumber: '1', finish: foil ? 'foil' : 'normal', scryfallId },
});

test('parses a real CardConduit offer by Scryfall ID and foil', () => {
  const { offer, warnings } = parseCardConduitOffer(readSample('CardConduit offer.csv'));
  assert.deepEqual(warnings, []);
  assert.equal(offer.size, 5);
  assert.equal(offer.get(productKey('ad5ea98a-e36e-4ab9-b4da-cc572f3777db', false)), 1);
  assert.equal(offer.get(productKey('a88c6f09-a0b2-46c9-a291-59408dfa52b0', true)), 1);
  assert.equal(offer.get(productKey('a88c6f09-a0b2-46c9-a291-59408dfa52b0', false)), undefined);
});

test('sums repeated printings and warns about unusable rows', () => {
  const csv =
    'QUANTITY,FOIL,SCRYFALL_ID\n' + '2,,a\n' + '1,,a\n' + '1,FOIL,a\n' + '1,,\n' + 'x,,b\n';
  const { offer, warnings } = parseCardConduitOffer(csv);
  assert.deepEqual([...offer], [[productKey('a', false), 3], [productKey('a', true), 1]]);
  assert.equal(warnings.length, 2);
});

test('rejects a CSV that is not a CardConduit offer', () => {
  assert.throws(() => parseCardConduitOffer('Name,Set code\nSol Ring,C21\n'), /missing QUANTITY, FOIL, SCRYFALL_ID/);
  assert.throws(() => parseCardConduitOffer(''), /CardConduit offer/);
});

test('splitByOffer takes only the copies CardConduit offered for, matching foil', () => {
  const offer = new Map([
    [productKey('a', false), 1],
    [productKey('b', true), 2],
  ]);
  const { accepted, rest } = splitByOffer([row('a', 3), row('b', 1), row('b', 1, true), row('c', 1)], offer);
  assert.deepEqual(
    accepted.map((r) => [r.name, r.foil, r.quantity]),
    [['Card a', false, 1], ['Card b', true, 1]],
  );
  assert.deepEqual(
    rest.map((r) => [r.name, r.foil, r.quantity]),
    [['Card a', false, 2], ['Card b', false, 1], ['Card c', false, 1]],
  );
  assert.equal(offer.get(productKey('a', false)), 1, 'offer is not changed');
});
