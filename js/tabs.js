/**
 * Accessible tabs. Knows nothing about cards: the tab list holds buttons
 * with role="tab" and aria-controls naming the panel each one shows.
 * Arrow keys move between visible tabs.
 */
export class Tabs {
  /** @param {HTMLElement} tabList element with role="tablist" */
  constructor(tabList) {
    /** @type {HTMLButtonElement[]} */
    this.tabs = [...tabList.querySelectorAll('[role="tab"]')];
    for (const tab of this.tabs) {
      tab.addEventListener('click', () => this.select(tab.id));
      tab.addEventListener('keydown', (event) => this.#onKey(event, tab));
    }
    this.select(this.tabs[0].id);
  }

  /**
   * Shows one tab's panel and hides the others.
   *
   * @param {string} tabId
   */
  select(tabId) {
    for (const tab of this.tabs) {
      const selected = tab.id === tabId;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panelOf(tab).hidden = !selected;
    }
  }

  /**
   * Shows or hides a tab. Hiding the selected tab selects the first visible one.
   *
   * @param {string} tabId
   * @param {boolean} visible
   */
  setVisible(tabId, visible) {
    const tab = this.tabs.find((other) => other.id === tabId);
    tab.hidden = !visible;
    if (!visible && tab.getAttribute('aria-selected') === 'true') this.select(this.#visible()[0].id);
  }

  #visible() {
    return this.tabs.filter((tab) => !tab.hidden);
  }

  /**
   * @param {KeyboardEvent} event
   * @param {HTMLButtonElement} tab
   */
  #onKey(event, tab) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const visible = this.#visible();
    const next = visible[(visible.indexOf(tab) + step + visible.length) % visible.length];
    this.select(next.id);
    next.focus();
  }
}

/** @param {HTMLElement} tab */
function panelOf(tab) {
  return document.getElementById(tab.getAttribute('aria-controls'));
}
