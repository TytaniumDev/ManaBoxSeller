import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReceipt, indexByReceiptDescription, matchReceipt } from '../js/card-kingdom-receipt.js';
import { productKey } from '../js/card-kingdom-buylist.js';
import { readSample } from './helpers.js';

const product = (title, edition) => ({ title, edition, priceCents: 10, buyQuantity: 1 });

test('parseReceipt reads every card line in order and skips the header and totals', () => {
  const lines = parseReceipt(readSample('card-kingdom-receipt.txt'));
  assert.equal(lines.length, 138);
  assert.deepEqual(lines[0], { description: 'Aetherdrift: Gonti, Night Minister', quantity: 1, foil: false });
  assert.deepEqual(lines[1], {
    description: 'Avatar: The Last Airbender Eternal-Legal Foil: Chakra Meditation',
    quantity: 1,
    foil: true,
  });
  assert.deepEqual(
    lines.filter((line) => line.foil).map((line) => line.description),
    [
      'Avatar: The Last Airbender Eternal-Legal Foil: Chakra Meditation',
      'Murders at Karlov Manor Commander Decks Foil: Nelly Borca, Impulsive Accuser',
      'Secrets of Strixhaven Foil: Skycoach Conductor',
    ],
  );
  assert.equal(lines.at(-1).description, 'Tarkir: Dragonstorm: Tersa Lightshatter');
  assert.ok(lines.every((line) => !/Subtotal|Total|Store Credit|Description/.test(line.description)));
});

test('parseReceipt accepts spaces instead of tabs, dollar signs and quantities above 1', () => {
  const lines = parseReceipt('Foundations: Swamp (0286)   3   $0.50   $1.50\nSubtotal 1.50');
  assert.deepEqual(lines, [{ description: 'Foundations: Swamp (0286)', quantity: 3, foil: false }]);
});

test('matchReceipt finds printings by edition, foil and title, keeping the receipt order', () => {
  const products = new Map([
    [productKey('swamp', false), product('Swamp (0286)', 'Foundations')],
    [productKey('nelly', false), product('Nelly Borca, Impulsive Accuser', 'Murders at Karlov Manor Commander Decks')],
    [productKey('nelly-foil', true), product('Nelly Borca, Impulsive Accuser', 'Murders at Karlov Manor Commander Decks')],
  ]);
  const lines = parseReceipt(
    [
      'Murders at Karlov Manor Commander Decks Foil: Nelly Borca, Impulsive Accuser\t1\t0.15\t0.15',
      'Foundations: Swamp (0286)\t2\t0.50\t1.00',
      'Foundations: Island (0280)\t1\t0.50\t0.50',
    ].join('\n'),
  );
  assert.deepEqual(
    matchReceipt(lines, indexByReceiptDescription(products)).map(({ scryfallId, quantity }) => [scryfallId, quantity]),
    [
      ['nelly-foil', 1],
      ['swamp', 2],
      [undefined, 1],
    ],
  );
});
