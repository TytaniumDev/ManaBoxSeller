import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCardConduitOffer, splitByOffer, inOfferOrder, countOffered, isCardConduitOffer } from '../js/cardconduit-offer.js';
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
  assert.deepEqual(offer.get(productKey('ad5ea98a-e36e-4ab9-b4da-cc572f3777db', false)), { quantity: 1, priceCents: 1050 });
  assert.deepEqual(offer.get(productKey('a88c6f09-a0b2-46c9-a291-59408dfa52b0', true)), { quantity: 1, priceCents: 1750 });
  assert.equal(offer.get(productKey('a88c6f09-a0b2-46c9-a291-59408dfa52b0', false)), undefined);
});

test('sums repeated printings and warns about unusable rows', () => {
  const csv =
    'QUANTITY,NM_VALUE,FOIL,SCRYFALL_ID\n' + '2,0.5,,a\n' + '1,0.5,,a\n' + '1,1.25,FOIL,a\n' + '1,1,,\n' + 'x,1,,b\n' + '1,,,c\n';
  const { offer, warnings } = parseCardConduitOffer(csv);
  assert.deepEqual(
    [...offer],
    [
      [productKey('a', false), { quantity: 3, priceCents: 50 }],
      [productKey('a', true), { quantity: 1, priceCents: 125 }],
    ],
  );
  assert.equal(warnings.length, 3);
});

test('rejects a CSV that is not a CardConduit offer', () => {
  assert.throws(() => parseCardConduitOffer('Name,Set code\nSol Ring,C21\n'), /missing QUANTITY, NM_VALUE, FOIL, SCRYFALL_ID/);
  assert.throws(() => parseCardConduitOffer(''), /CardConduit offer/);
});

test('splitByOffer takes only the copies CardConduit offered for, matching foil', () => {
  const offer = new Map([
    [productKey('a', false), { quantity: 1, priceCents: 300 }],
    [productKey('b', true), { quantity: 2, priceCents: 150 }],
  ]);
  const { accepted, rest, totalCents } = splitByOffer([row('a', 3), row('b', 1), row('b', 1, true), row('c', 1)], offer);
  assert.deepEqual(
    accepted.map((r) => [r.name, r.foil, r.quantity, r.priceCents]),
    [['Card a', false, 1, 300], ['Card b', true, 1, 150]],
  );
  assert.equal(totalCents, 450);
  assert.deepEqual(
    rest.map((r) => [r.name, r.foil, r.quantity]),
    [['Card a', false, 2], ['Card b', false, 1], ['Card c', false, 1]],
  );
  assert.equal(offer.get(productKey('a', false)).quantity, 1, 'offer is not changed');
});

test("inOfferOrder puts rows in the offer CSV's order", () => {
  const header = 'QUANTITY,NM_VALUE,FOIL,SCRYFALL_ID\n';
  const { offer } = parseCardConduitOffer(`${header}1,1,,b\n2,1,FOIL,a\n`);
  const row = (name, scryfallId, foil = false) => ({ name, edition: 'X', foil, quantity: 1, printing: { scryfallId } });
  const rows = [row('A', 'a', true), row('Z', 'z'), row('B', 'b')];
  assert.deepEqual(inOfferOrder(rows, offer).map((r) => r.name), ['B', 'A', 'Z']);
  assert.equal(countOffered(offer), 3);
});

test('isCardConduitOffer tells an offer from a Card Kingdom CSV', () => {
  assert.equal(isCardConduitOffer(readSample('CardConduit offer.csv')), true);
  assert.equal(isCardConduitOffer('Shock,Bloomburrow,FALSE,1\n'), false);
  assert.equal(isCardConduitOffer(''), false);
});
