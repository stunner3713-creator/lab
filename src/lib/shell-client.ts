/** Keys and helpers shared by the inline boot script and the shell controller. */
export const SIDEBAR_STORAGE_KEY = 'lab-sidebar-collapsed';

/**
 * Shell behaviour:
 * - Mobile: slide-in drawer opened from the top bar.
 * - Desktop: sidebar collapses to an icon-only rail; state persists in localStorage.
 */
export function mountShell(root: HTMLElement): () => void {
  const html = document.documentElement;

  const toggle = root.querySelector<HTMLButtonElement>('[data-sidebar-toggle]');
  const closeButton = root.querySelector<HTMLButtonElement>('[data-sidebar-close]');
  const backdrop = root.querySelector<HTMLElement>('[data-sidebar-backdrop]');
  const appColumn = root.querySelector<HTMLElement>('.app-column');
  const mobileQuery = window.matchMedia('(max-width: 960px)');

  const collapseButtons = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-sidebar-collapse]'),
  );
  const railFieldButtons = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-rail-field]'),
  );
  const fieldDetails = Array.from(
    root.querySelectorAll<HTMLDetailsElement>('details[data-field]'),
  );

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

  function isCollapsed(): boolean {
    return html.dataset.sidebarCollapsed === 'true';
  }

  function syncCollapseState(): void {
    const expanded = !isCollapsed();
    for (const button of collapseButtons) {
      button.setAttribute('aria-expanded', String(expanded));
    }
  }

  function visibleCollapseButton(): HTMLButtonElement | undefined {
    return collapseButtons.find((button) => button.getClientRects().length > 0);
  }

  function setCollapsed(collapsed: boolean, moveFocus = true): void {
    html.dataset.sidebarCollapsed = collapsed ? 'true' : 'false';
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? 'true' : 'false');
    } catch {
      // Storage can be unavailable (private mode, blocked cookies); the toggle still works.
    }
    syncCollapseState();
    if (moveFocus) visibleCollapseButton()?.focus();
  }

  function onCollapseClick(): void {
    setCollapsed(!isCollapsed());
  }

  function onRailFieldClick(event: MouseEvent): void {
    const button = (event.currentTarget as HTMLButtonElement | null) ?? null;
    const slug = button?.dataset.railField;
    if (!slug) return;

    setCollapsed(false, false);

    const target = fieldDetails.find((details) => details.dataset.field === slug);
    if (!target) {
      visibleCollapseButton()?.focus();
      return;
    }

    for (const details of fieldDetails) {
      details.open = details === target;
    }
    const summary = target.querySelector<HTMLElement>('summary');
    target.scrollIntoView({ block: 'nearest' });
    summary?.focus({ preventScroll: true });
  }

  toggle?.addEventListener('click', onDrawerToggle);
  closeButton?.addEventListener('click', onDrawerClose);
  backdrop?.addEventListener('click', onBackdrop);
  document.addEventListener('keydown', onKeydown);
  mobileQuery.addEventListener('change', onMediaChange);
  for (const button of collapseButtons) {
    button.addEventListener('click', onCollapseClick);
  }
  for (const button of railFieldButtons) {
    button.addEventListener('click', onRailFieldClick);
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
    for (const button of collapseButtons) {
      button.removeEventListener('click', onCollapseClick);
    }
    for (const button of railFieldButtons) {
      button.removeEventListener('click', onRailFieldClick);
    }
    appColumn?.removeAttribute('inert');
    document.body.classList.remove('nav-open');
  };
}
