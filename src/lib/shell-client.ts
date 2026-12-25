/** Keys and helpers shared by the inline boot script and the shell controller. */
export const SIDEBAR_STORAGE_KEY = 'lab-sidebar-collapsed';

/**
 * Shell behaviour:
 * - Mobile: slide-in drawer opened from the top bar.
 * - Desktop: the sidebar width collapses to its fixed icon rail; state persists
 *   in localStorage.
 */
export function mountShell(root: HTMLElement): () => void {
  const html = document.documentElement;

  const toggle = root.querySelector<HTMLButtonElement>('[data-sidebar-toggle]');
  const closeButton = root.querySelector<HTMLButtonElement>('[data-sidebar-close]');
  const backdrop = root.querySelector<HTMLElement>('[data-sidebar-backdrop]');
  const appColumn = root.querySelector<HTMLElement>('.app-column');
  const mobileQuery = window.matchMedia('(max-width: 960px)');

  const collapseButton = root.querySelector<HTMLButtonElement>('[data-sidebar-collapse]');
  const fieldDetails = Array.from(
    root.querySelectorAll<HTMLDetailsElement>('details[data-field]'),
  );
  const fieldSummaries = fieldDetails
    .map((details) => details.querySelector<HTMLElement>('summary'))
    .filter((summary): summary is HTMLElement => summary !== null);

  let returnFocus: HTMLElement | null = null;

  function isDrawerOpen(): boolean {
    return root.dataset.sidebarOpen === 'true';
  }

  function closeDrawer(restoreFocus = true): void {
    const wasOpen = isDrawerOpen();
    root.dataset.sidebarOpen = 'false';
    toggle?.setAttribute('aria-expanded', 'false');
    appColumn?.removeAttribute('inert');
    document.body.classList.remove('nav-open');
    if (wasOpen && restoreFocus && returnFocus) {
      returnFocus.focus();
    }
  }

  function openDrawer(): void {
    if (!toggle) return;
    returnFocus = toggle;
    root.dataset.sidebarOpen = 'true';
    toggle.setAttribute('aria-expanded', 'true');
    appColumn?.setAttribute('inert', '');
    document.body.classList.add('nav-open');
    closeButton?.focus();
  }

  function onDrawerToggle(): void {
    if (isDrawerOpen()) closeDrawer();
    else openDrawer();
  }

  function onDrawerClose(): void {
    closeDrawer();
  }

  function onBackdrop(): void {
    closeDrawer();
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && isDrawerOpen()) {
      event.preventDefault();
      closeDrawer();
    }
  }

  function onMediaChange(): void {
    if (!mobileQuery.matches) closeDrawer(false);
  }

  function isRailCollapsed(): boolean {
    return (
      !mobileQuery.matches && html.dataset.sidebarCollapsed === 'true'
    );
  }

  function syncCollapseState(): void {
    const collapsed = html.dataset.sidebarCollapsed === 'true';
    const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    collapseButton?.setAttribute('aria-expanded', String(!collapsed));
    collapseButton?.setAttribute('aria-label', label);
    if (collapseButton) collapseButton.title = label;
  }

  function setCollapsed(collapsed: boolean, moveFocus = true): void {
    html.dataset.sidebarCollapsed = collapsed ? 'true' : 'false';
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? 'true' : 'false');
    } catch {
      // Storage can be unavailable (private mode, blocked cookies); the toggle still works.
    }
    syncCollapseState();
    if (moveFocus) collapseButton?.focus();
  }

  function onCollapseClick(): void {
    setCollapsed(html.dataset.sidebarCollapsed !== 'true');
  }

  function onFieldSummaryClick(event: MouseEvent): void {
    if (!isRailCollapsed()) return;
    const summary = event.currentTarget as HTMLElement | null;
    const details = summary?.parentElement;
    const slug = details?.dataset.field;
    if (!summary || !details || !slug) return;

    // A field icon in the rail opens the sidebar and reveals that field.
    event.preventDefault();
    setCollapsed(false, false);

    for (const candidate of fieldDetails) {
      candidate.open = candidate === details;
    }
    details.scrollIntoView({ block: 'nearest' });
    summary.focus({ preventScroll: true });
  }

  toggle?.addEventListener('click', onDrawerToggle);
  closeButton?.addEventListener('click', onDrawerClose);
  backdrop?.addEventListener('click', onBackdrop);
  document.addEventListener('keydown', onKeydown);
  mobileQuery.addEventListener('change', onMediaChange);
  collapseButton?.addEventListener('click', onCollapseClick);
  for (const summary of fieldSummaries) {
    summary.addEventListener('click', onFieldSummaryClick);
  }

  // Start from the current state so a restored bfcache page stays consistent.
  closeDrawer(false);
  syncCollapseState();

  return () => {
    toggle?.removeEventListener('click', onDrawerToggle);
    closeButton?.removeEventListener('click', onDrawerClose);
    backdrop?.removeEventListener('click', onBackdrop);
    document.removeEventListener('keydown', onKeydown);
    mobileQuery.removeEventListener('change', onMediaChange);
    collapseButton?.removeEventListener('click', onCollapseClick);
    for (const summary of fieldSummaries) {
      summary.removeEventListener('click', onFieldSummaryClick);
    }
    appColumn?.removeAttribute('inert');
    document.body.classList.remove('nav-open');
  };
}
