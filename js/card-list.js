import { TableSort } from './table-sort.js';
import { formatDollars } from './card-kingdom-buylist.js';

/**
 * One list of sell-list rows on the page: a summary line, an optional
 * download button and a sortable table. The panel's HTML holds a
 * `.summary` paragraph, an optional `.download` button and a table whose
 * last column, if its heading sorts by priceCents, shows each row's price.
 *
 * @template {import('./card-kingdom.js').CardKingdomRow & { priceCents?: number }} Row
 */
export class CardList {
  /**
   * @param {HTMLElement} panel
   * @param {() => void} onSort called when a column heading is clicked, to redraw
   * @param {object} [options]
   * @param {(rows: Row[]) => void} [options.onDownload] called with the current rows
   * @param {{ key?: string, descending?: boolean }} [options.initialSort]
   */
  constructor(panel, onSort, { onDownload, initialSort } = {}) {
    this.summary = panel.querySelector('.summary');
    this.body = panel.querySelector('tbody');
    this.download = panel.querySelector('.download');
    this.priced = panel.querySelector('th button[data-sort="priceCents"]') !== null;
    this.sorter = new TableSort(panel.querySelector('table'), onSort, initialSort);
    /** @type {Row[]} */
    this.rows = [];
    this.download?.addEventListener('click', () => onDownload?.(this.rows));
  }

  /**
   * @param {Row[]} rows
   * @param {string} summary
   */
  show(rows, summary) {
    this.rows = rows;
    this.summary.textContent = summary;
    if (this.download) this.download.disabled = rows.length === 0;
    this.body.replaceChildren(
      ...this.sorter.sort(rows).map((row) => {
        const tr = document.createElement('tr');
        const cells = [row.name, row.edition, row.foil ? 'Yes' : '', row.quantity];
        if (this.priced) cells.push(formatDollars(row.priceCents ?? 0));
        for (const value of cells) tr.append(Object.assign(document.createElement('td'), { textContent: value }));
        return tr;
      }),
    );
  }
}
