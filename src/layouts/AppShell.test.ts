import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const appShell = readFileSync(
  new URL('./AppShell.astro', import.meta.url),
  'utf8',
);
const tokens = readFileSync(
  new URL('../styles/tokens.css', import.meta.url),
  'utf8',
);
const shellClient = readFileSync(
  new URL('../lib/shell-client.ts', import.meta.url),
  'utf8',
);

describe('AppShell header behavior', () => {
  it('keeps the mobile header in normal flow and only sticks it at >=1024px', () => {
    const headerRule = appShell.match(/\.app-header\s*\{[^}]*\}/)?.[0] ?? '';
    expect(headerRule).toContain('position: static');
    expect(headerRule).not.toContain('sticky');
    expect(headerRule).not.toContain('safe-area-inset-top');

    const desktopRule =
      appShell.match(
        /@media \(min-width: 1024px\)\s*\{\s*\.app-header\s*\{[^}]*\}/,
      )?.[0] ?? '';
    expect(desktopRule).toContain('position: sticky');
    expect(desktopRule).toContain('top: 0');
  });

  it('does not use safe-area top padding in the header height variable', () => {
    const height = tokens.match(/--app-header-height:\s*([^;]+);/)?.[1];
    expect(height?.trim()).toBe('3.5rem');
    expect(tokens).not.toContain('safe-area-inset-top');
  });

  it('provides a fixed mobile dock with back-to-top and menu buttons', () => {
    expect(appShell).toContain('data-mobile-dock');
    expect(appShell).toContain('data-back-to-top');
    expect(appShell).toContain('data-mobile-menu');
    expect(appShell).toContain('aria-label="Back to top"');
    expect(appShell).toContain('aria-label="Open menu"');
    const dockRule =
      appShell.match(/\.mobile-dock:not\(\[hidden\]\)\s*\{[^}]*\}/)?.[0] ?? '';
    expect(dockRule).toContain('position: fixed');
    expect(dockRule).toContain('right: 0.9rem');
    expect(dockRule).toContain(
      'bottom: calc(0.9rem + env(safe-area-inset-bottom, 0px))',
    );
    expect(appShell).toMatch(
      /\.dock-button\s*\{[^}]*width: 2\.75rem;[^}]*height: 2\.75rem;/s,
    );
    expect(appShell).toContain('data-mobile-dock hidden');
    expect(shellClient).toContain('mobileDock.hidden = !show');
    expect(shellClient).toContain('window.scrollY > dockScrollThreshold');
  });
});
