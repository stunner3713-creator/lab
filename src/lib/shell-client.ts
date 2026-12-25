/** Keys and helpers shared by the inline boot script and the shell controller. */
export const SIDEBAR_STORAGE_KEY = 'paradocs-sidebar-collapsed';

/**
 * Shell behaviour:
 * - At >=1024px the header trigger collapses the persistent sidebar to its
 *   fixed icon rail; the state persists in localStorage.
 * - Below 1024px the same trigger opens the full sidebar as a left drawer with
 *   a backdrop; Escape, backdrop click, and the close button dismiss it.
 */
export function mountShell(root: HTMLElement): () => void {
  const html = document.documentElement;

  const trigger = root.querySelector<HTMLButtonElement>('[data-sidebar-trigger]');
  const closeButton = root.querySelector<HTMLButtonElement>('[data-sidebar-close]');
  const backdrop = root.querySelector<HTMLElement>('[data-sidebar-backdrop]');
  const header = root.querySelector<HTMLElement>('.app-header');
  const appColumn = root.querySelector<HTMLElement>('.app-column');
  const mobileQuery = window.matchMedia('(max-width: 1023px)');

  const inertTargets = [header, appColumn].filter(
    (element): element is HTMLElement => element !== null,
  );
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

  function setBackgroundInert(inert: boolean): void {
    for (const target of inertTargets) {
      if (inert) target.setAttribute('inert', '');
      else target.removeAttribute('inert');
    }
  }

  function syncTrigger(): void {
    if (!trigger) return;

    if (mobileQuery.matches) {
      const open = isDrawerOpen();
      const label = open ? 'Close navigation' : 'Open navigation';
      trigger.setAttribute('aria-expanded', String(open));
      trigger.setAttribute('aria-label', label);
      trigger.title = label;
      return;
    }

    const collapsed = html.dataset.sidebarCollapsed === 'true';
    const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    trigger.setAttribute('aria-expanded', String(!collapsed));
    trigger.setAttribute('aria-label', label);
    trigger.title = label;
  }

  function closeDrawer(restoreFocus = true): void {
    const wasOpen = isDrawerOpen();
    root.dataset.sidebarOpen = 'false';
    setBackgroundInert(false);
    document.body.classList.remove('nav-open');
    syncTrigger();
    if (wasOpen && restoreFocus && returnFocus) {
      returnFocus.focus();
    }
  }

  function openDrawer(): void {
    if (!trigger) return;
    returnFocus = trigger;
    root.dataset.sidebarOpen = 'true';
    setBackgroundInert(true);
    document.body.classList.add('nav-open');
    syncTrigger();
    closeButton?.focus();
  }

  function onTriggerClick(): void {
    if (mobileQuery.matches) {
      if (isDrawerOpen()) closeDrawer();
      else openDrawer();
      return;
    }
    setCollapsed(html.dataset.sidebarCollapsed !== 'true');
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
    closeDrawer(false);
    syncTrigger();
  }

  function isRailCollapsed(): boolean {
    return !mobileQuery.matches && html.dataset.sidebarCollapsed === 'true';
  }

  function setCollapsed(collapsed: boolean, moveFocus = true): void {
    html.dataset.sidebarCollapsed = collapsed ? 'true' : 'false';
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? 'true' : 'false');
    } catch {
      // Storage can be unavailable (private mode, blocked cookies); the toggle still works.
    }
    syncTrigger();
    if (moveFocus) trigger?.focus();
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

  trigger?.addEventListener('click', onTriggerClick);
  closeButton?.addEventListener('click', onDrawerClose);
  backdrop?.addEventListener('click', onBackdrop);
  document.addEventListener('keydown', onKeydown);
  mobileQuery.addEventListener('change', onMediaChange);
  for (const summary of fieldSummaries) {
    summary.addEventListener('click', onFieldSummaryClick);
  }

  // Start from the current state so a restored bfcache page stays consistent.
  closeDrawer(false);
  syncTrigger();

  return () => {
    trigger?.removeEventListener('click', onTriggerClick);
    closeButton?.removeEventListener('click', onDrawerClose);
    backdrop?.removeEventListener('click', onBackdrop);
    document.removeEventListener('keydown', onKeydown);
    mobileQuery.removeEventListener('change', onMediaChange);
    for (const summary of fieldSummaries) {
      summary.removeEventListener('click', onFieldSummaryClick);
    }
    setBackgroundInert(false);
    document.body.classList.remove('nav-open');
  };
}
