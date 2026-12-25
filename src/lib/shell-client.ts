/**
 * Mobile drawer behaviour for the global app shell.
 * Desktop keeps the sidebar visible at all times.
 */
export function mountShell(root: HTMLElement): () => void {
  const toggle = root.querySelector<HTMLButtonElement>('[data-sidebar-toggle]');
  if (!toggle) return () => {};

  const closeButton = root.querySelector<HTMLButtonElement>('[data-sidebar-close]');
  const backdrop = root.querySelector<HTMLElement>('[data-sidebar-backdrop]');
  const appColumn = root.querySelector<HTMLElement>('.app-column');
  const mobileQuery = window.matchMedia('(max-width: 960px)');

  let returnFocus: HTMLElement | null = null;

  const isOpen = (): boolean => root.dataset.sidebarOpen === 'true';

  function close(restoreFocus = true): void {
    const wasOpen = isOpen();
    root.dataset.sidebarOpen = 'false';
    toggle!.setAttribute('aria-expanded', 'false');
    appColumn?.removeAttribute('inert');
    document.body.classList.remove('nav-open');
    if (wasOpen && restoreFocus && returnFocus) {
      returnFocus.focus();
    }
  }

  function open(): void {
    returnFocus = toggle!;
    root.dataset.sidebarOpen = 'true';
    toggle!.setAttribute('aria-expanded', 'true');
    appColumn?.setAttribute('inert', '');
    document.body.classList.add('nav-open');
    closeButton?.focus();
  }

  function onToggle(): void {
    if (isOpen()) close();
    else open();
  }

  function onClose(): void {
    close();
  }

  function onBackdrop(): void {
    close();
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      close();
    }
  }

  function onMediaChange(): void {
    if (!mobileQuery.matches) close(false);
  }

  toggle.addEventListener('click', onToggle);
  closeButton?.addEventListener('click', onClose);
  backdrop?.addEventListener('click', onBackdrop);
  document.addEventListener('keydown', onKeydown);
  mobileQuery.addEventListener('change', onMediaChange);

  // Start from the closed state so a restored bfcache page is consistent.
  close(false);

  return () => {
    toggle.removeEventListener('click', onToggle);
    closeButton?.removeEventListener('click', onClose);
    backdrop?.removeEventListener('click', onBackdrop);
    document.removeEventListener('keydown', onKeydown);
    mobileQuery.removeEventListener('change', onMediaChange);
    appColumn?.removeAttribute('inert');
    document.body.classList.remove('nav-open');
  };
}
