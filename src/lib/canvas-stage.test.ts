import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  hasCanvasTokens,
  isCanvasLayoutReady,
  isCanvasReady,
  mountCanvasStage,
  shouldDestroyOnPageHide,
} from './canvas-stage';

class FakeEventTarget {
  private listeners = new Map<string, Set<(event: unknown) => void>>();

  addEventListener(type: string, listener: (event: unknown) => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string, event: unknown = {}): void {
    for (const listener of [...(this.listeners.get(type) ?? [])]) {
      listener(event);
    }
  }
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('canvas readiness', () => {
  it('requires all CSS theme tokens to resolve', () => {
    const values = new Map<string, string>();
    const read = (name: string) => values.get(name) ?? '';
    expect(hasCanvasTokens(read, ['--color-accent'])).toBe(false);
    values.set('--color-accent', '  ');
    expect(hasCanvasTokens(read, ['--color-accent'])).toBe(false);
    values.set('--color-accent', '#e5a93c');
    expect(hasCanvasTokens(read, ['--color-accent'])).toBe(true);
  });

  it('rejects collapsed, non-finite, and host-overflowing layout boxes', () => {
    expect(isCanvasLayoutReady({ width: 0, height: 200 })).toBe(false);
    expect(isCanvasLayoutReady({ width: 320, height: 0 })).toBe(false);
    expect(isCanvasLayoutReady({ width: Number.NaN, height: 200 })).toBe(false);
    expect(isCanvasLayoutReady({ width: 300, height: 150 }, { width: 0, height: 0 })).toBe(false);
    expect(isCanvasLayoutReady({ width: 320, height: 200 }, { width: 320, height: 200 })).toBe(true);
    expect(isCanvasLayoutReady({ width: 300, height: 130 }, { width: 320, height: 200 })).toBe(true);
  });

  it('does not treat an unstyled inline canvas with intrinsic size as ready', () => {
    const tokens = new Map([['--color-accent', '#e5a93c']]);
    const base = {
      readToken: (name: string) => tokens.get(name) ?? '',
      requiredTokens: ['--color-accent'],
    };
    expect(
      isCanvasReady({
        ...base,
        display: 'inline',
        rect: { width: 300, height: 150 },
        hostRect: { width: 0, height: 0 },
      }),
    ).toBe(false);
    expect(
      isCanvasReady({
        ...base,
        display: 'block',
        rect: { width: 320, height: 200 },
        hostRect: { width: 320, height: 200 },
      }),
    ).toBe(true);
  });

  it('keeps bfcache pages alive and tears down only non-persisted pagehide', () => {
    expect(shouldDestroyOnPageHide(true)).toBe(false);
    expect(shouldDestroyOnPageHide(false)).toBe(true);
  });
});

describe('mountCanvasStage', () => {
  function setupCanvas(initialToken = '') {
    vi.useFakeTimers();
    const windowTarget = new FakeEventTarget();
    const documentTarget = new FakeEventTarget();
    const tokens = new Map<string, string>();
    if (initialToken) tokens.set('--color-accent', initialToken);
    const rect = { width: 320, height: 200 };
    const host = { getBoundingClientRect: () => ({ ...rect }) };
    const canvas = {
      parentElement: host,
      getBoundingClientRect: () => ({ ...rect }),
    } as unknown as HTMLCanvasElement;

    vi.stubGlobal('window', windowTarget);
    vi.stubGlobal('document', {
      hidden: false,
      addEventListener: documentTarget.addEventListener.bind(documentTarget),
      removeEventListener: documentTarget.removeEventListener.bind(documentTarget),
    });
    vi.stubGlobal('getComputedStyle', () => ({
      display: 'block',
      getPropertyValue: (name: string) => tokens.get(name) ?? '',
    }));

    return { windowTarget, documentTarget, tokens, canvas };
  }

  it('retries until theme tokens resolve and refreshes after bfcache restore', () => {
    const { windowTarget, tokens, canvas } = setupCanvas();
    const destroy = vi.fn();
    const refresh = vi.fn();
    const mount = vi.fn(() => ({ destroy, refresh }));

    mountCanvasStage({ canvas, mount, requiredTokens: ['--color-accent'] });
    expect(mount).not.toHaveBeenCalled();

    tokens.set('--color-accent', '#e5a93c');
    vi.advanceTimersByTime(60);
    expect(mount).toHaveBeenCalledTimes(1);

    windowTarget.dispatch('pagehide', { persisted: true });
    expect(destroy).not.toHaveBeenCalled();
    windowTarget.dispatch('pageshow', { persisted: true });
    expect(refresh).toHaveBeenCalledTimes(1);

    windowTarget.dispatch('pagehide', { persisted: false });
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('mounts immediately when tokens and layout are already ready', () => {
    const { canvas } = setupCanvas('#e5a93c');
    const mount = vi.fn(() => ({ destroy: vi.fn(), refresh: vi.fn() }));

    mountCanvasStage({ canvas, mount, requiredTokens: ['--color-accent'] });
    expect(mount).toHaveBeenCalledTimes(1);
  });
});
