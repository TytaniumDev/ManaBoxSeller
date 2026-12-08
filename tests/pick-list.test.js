import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignPicks, cardImageUrl } from '../js/pick-list.js';
import { parseCardKingdomCsv, toCardKingdomCsv } from '../js/card-kingdom.js';

const row = (name, quantity, scryfallId = `id-${name}`) => ({
  name,
  edition: 'Bloomburrow',
  foil: false,
  quantity,
  printing: { scryfallId },
});
const sold = (name, quantity) => ({ name, edition: 'Bloomburrow', foil: false, quantity });

test('each deck gets its copies split between buyers, CardConduit first', () => {
  const decks = [
    { name: 'A', rows: [row('Shock', 2), row('Opt', 1)] },
    { name: 'B', rows: [row('Shock', 1)] },
  ];
  const { decks: picked } = assignPicks(decks, [
    { name: 'CardConduit', rows: [sold('Shock', 1)] },
    { name: 'Card Kingdom', rows: [sold('Shock', 2)] },
  ]);
  assert.deepEqual(
    picked.map(({ name, picks }) => [name, picks.map((pick) => [pick.row.name, pick.quantity, pick.buyer])]),
    [
      ['A', [['Shock', 1, 'CardConduit'], ['Shock', 1, 'Card Kingdom'], ['Opt', 1, undefined]]],
      ['B', [['Shock', 1, 'Card Kingdom']]],
    ],
  );
});

test("a buyer's rows keep their order and name the decks they come from", () => {
  const decks = [
    { name: 'A', rows: [row('Shock', 1)] },
    { name: 'B', rows: [row('Shock', 1), row('Bolt', 1)] },
  ];
  const { buyers } = assignPicks(decks, [{ name: 'Card Kingdom', rows: [sold('Shock', 2), sold('Bolt', 1), sold('Opt', 1)] }]);
  assert.deepEqual(
    buyers[0].rows.map(({ row, scryfallId, sources, missing }) => [row.name, scryfallId, sources, missing]),
    [
      ['Shock', 'id-Shock', [{ deck: 'A', quantity: 1 }, { deck: 'B', quantity: 1 }], 0],
      ['Bolt', 'id-Bolt', [{ deck: 'B', quantity: 1 }], 0],
      ['Opt', undefined, [], 1],
    ],
  );
});

test('foil and non-foil copies are different cards', () => {
  const foil = { ...row('Shock', 1), foil: true };
  const { decks } = assignPicks([{ name: 'A', rows: [foil] }], [{ name: 'Card Kingdom', rows: [sold('Shock', 1)] }]);
  assert.equal(decks[0].picks[0].buyer, undefined);
});

test('card images come from Scryfall’s image server by ID', () => {
  assert.equal(
    cardImageUrl('ad5ea98a-e36e-4ab9-b4da-cc572f3777db'),
    'https://cards.scryfall.io/normal/front/a/d/ad5ea98a-e36e-4ab9-b4da-cc572f3777db.jpg',
  );
});

test('a Card Kingdom CSV reads back in its own order', () => {
  const rows = [
    { name: 'Zur, Eternal Schemer', edition: 'Duskmourn Commander Decks', foil: false, quantity: 1 },
    { name: 'Abrade (0102 - JPN Alternate Art)', edition: 'Secrets of Strixhaven Mystical Archive JPN', foil: true, quantity: 2 },
  ];
  assert.deepEqual(parseCardKingdomCsv(toCardKingdomCsv(rows)), { rows, warnings: [] });
});

test('reading a Card Kingdom CSV skips broken lines', () => {
  const { rows, warnings } = parseCardKingdomCsv('Shock,Bloomburrow,FALSE,1\n,Bloomburrow,FALSE,1\nOpt,Bloomburrow,FALSE,x\n');
  assert.equal(rows.length, 1);
  assert.deepEqual(warnings, [
    'Line 2: skipped, needs a name, set, foil and quantity.',
    'Line 3: skipped, needs a name, set, foil and quantity.',
  ]);
});
