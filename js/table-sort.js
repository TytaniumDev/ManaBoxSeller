/**
 * Click-to-sort table columns. Knows nothing about cards: each sortable
 * header holds a button whose data-sort names the row property to sort by.
 * Add data-sort-first="descending" to start a column high-to-low, e.g. prices.
 */
export class TableSort {
  /**
   * @param {HTMLTableElement} table
   * @param {() => void} onChange called after the sort changes, to redraw the rows
   * @param {{ key?: string, descending?: boolean }} [initial] the starting sort; none keeps rows in their given order
   */
  constructor(table, onChange, initial = {}) {
    this.key = initial.key;
    this.descending = initial.descending ?? false;
    this.buttons = [...table.querySelectorAll('th button[data-sort]')];
    for (const button of this.buttons) {
      button.addEventListener('click', () => {
        const key = button.dataset.sort;
        this.descending = key === this.key ? !this.descending : button.dataset.sortFirst === 'descending';
        this.key = key;
        this.#showState();
        onChange();
      });
    }
    this.#showState();
  }

  /**
   * @template T
   * @param {T[]} rows
   * @returns {T[]} a sorted copy
   */
  sort(rows) {
    return this.key ? sortRows(rows, this.key, this.descending) : rows;
  }

  #showState() {
    for (const button of this.buttons) {
      const th = button.closest('th');
      if (button.dataset.sort === this.key) th.setAttribute('aria-sort', this.descending ? 'descending' : 'ascending');
      else th.removeAttribute('aria-sort');
    }
  }
}

/**
 * Sorts rows by one property: numbers and booleans by value, anything else
 * as text. Ties keep their original order.
 *
 * @template T
 * @param {T[]} rows
 * @param {string} key
 * @param {boolean} [descending]
 * @returns {T[]} a sorted copy
 */
export function sortRows(rows, key, descending = false) {
  const direction = descending ? -1 : 1;
  return [...rows].sort((a, b) => direction * compare(a[key], b[key]));
}

/**
 * @param {unknown} a
 * @param {unknown} b
 */
function compare(a, b) {
  if (typeof a === 'number' || typeof a === 'boolean') return Number(a) - Number(b);
  return String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true, sensitivity: 'base' });
}
