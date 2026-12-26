/**
 * Returns the next tab index for roving-tabindex keyboard navigation,
 * or null when the key does not move focus.
 */
export function nextTabIndex(
  key: string,
  currentIndex: number,
  count: number,
): number | null {
  if (count <= 0) return null;
  const index = Math.min(Math.max(currentIndex, 0), count - 1);

  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (index + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

/**
 * Wire the landing field selector (WAI-ARIA tabs) with click, arrow-key,
 * Home, and End support. Panels are found by each tab's aria-controls id.
 */
export function mountFieldTabs(root: HTMLElement): () => void {
  const tabs = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-field-tab]'),
  );
  if (tabs.length === 0) return () => {};

  function panelFor(tab: HTMLButtonElement): HTMLElement | null {
    const id = tab.getAttribute('aria-controls');
    return id ? document.getElementById(id) : null;
  }

  function select(tab: HTMLButtonElement, moveFocus = false): void {
    for (const candidate of tabs) {
      const selected = candidate === tab;
      candidate.setAttribute('aria-selected', String(selected));
      candidate.tabIndex = selected ? 0 : -1;
      const panel = panelFor(candidate);
      if (panel) panel.hidden = !selected;
    }
    root.dispatchEvent(new CustomEvent('fieldchange', {
      detail: { category: tab.dataset.waveCategory },
    }));
    if (moveFocus) tab.focus();
  }

  function tabFromEvent(event: Event): HTMLButtonElement | null {
    const target = (event.target as Element | null)?.closest<HTMLButtonElement>(
      '[data-field-tab]',
    );
    return target && tabs.includes(target) ? target : null;
  }

  function onClick(event: MouseEvent): void {
    const tab = tabFromEvent(event);
    if (tab) select(tab);
  }

  function onKeydown(event: KeyboardEvent): void {
    const tab = tabFromEvent(event);
    if (!tab) return;
    const next = nextTabIndex(event.key, tabs.indexOf(tab), tabs.length);
    if (next === null) return;
    event.preventDefault();
    select(tabs[next]!, true);
  }

  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKeydown);

  const initial =
    tabs.find((tab) => tab.getAttribute('aria-selected') === 'true') ?? tabs[0]!;
  select(initial);

  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('keydown', onKeydown);
  };
}
