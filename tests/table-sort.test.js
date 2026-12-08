import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortRows } from '../js/table-sort.js';

const rows = [
  { name: 'Shock', priceCents: 25, foil: false },
  { name: 'ancestral Recall', priceCents: 90000, foil: true },
  { name: 'Ransom Note (0045)', priceCents: 25, foil: true },
];
const names = (sorted) => sorted.map((row) => row.name);

test('sorts numbers high to low', () => {
  assert.deepEqual(names(sortRows(rows, 'priceCents', true)), ['ancestral Recall', 'Shock', 'Ransom Note (0045)']);
});

test('sorts numbers low to high, keeping ties in order', () => {
  assert.deepEqual(names(sortRows(rows, 'priceCents')), ['Shock', 'Ransom Note (0045)', 'ancestral Recall']);
});

test('sorts text ignoring case', () => {
  assert.deepEqual(names(sortRows(rows, 'name')), ['ancestral Recall', 'Ransom Note (0045)', 'Shock']);
});

test('sorts booleans with false first', () => {
  assert.deepEqual(names(sortRows(rows, 'foil')), ['Shock', 'ancestral Recall', 'Ransom Note (0045)']);
});

test('leaves the original rows alone', () => {
  sortRows(rows, 'name');
  assert.equal(rows[0].name, 'Shock');
});
