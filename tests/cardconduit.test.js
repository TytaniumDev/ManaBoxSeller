import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCardConduitCsv } from '../js/cardconduit.js';
import { parseManaboxCsv } from '../js/manabox-csv.js';
import { parseCsv } from '../js/csv.js';
import { readSample } from './helpers.js';

test('writes the Blame Game deck as a CardConduit generic CSV', () => {
  const { cards } = parseManaboxCsv(readSample('Blame Game.csv'));
  const [header, ...rows] = parseCsv(toCardConduitCsv(cards));

  assert.deepEqual(header, ['name', 'scryfall_id', 'set_code', 'set', 'collector_number', 'foil', 'quantity']);
  assert.equal(rows.length, cards.length);
  const nelly = rows.find(([name]) => name === 'Nelly Borca, Impulsive Accuser');
  assert.deepEqual(nelly.slice(2), ['MKC', 'Murders at Karlov Manor Commander', '4', 'foil', '1']);
  assert.match(nelly[1], /^[0-9a-f-]{36}$/);
});

test('maps finishes to CardConduit foil values and leaves missing fields empty', () => {
  const card = { name: 'Sol Ring', setCode: 'C21', collectorNumber: '263', quantity: 2 };
  const csv = toCardConduitCsv([
    { ...card, finish: 'normal' },
    { ...card, finish: 'foil' },
    { ...card, finish: 'etched' },
  ]);
  assert.equal(
    csv,
    'name,scryfall_id,set_code,set,collector_number,foil,quantity\n' +
      'Sol Ring,,C21,,263,,2\nSol Ring,,C21,,263,foil,2\nSol Ring,,C21,,263,etched,2\n',
  );
});
