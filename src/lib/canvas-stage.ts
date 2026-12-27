export interface CanvasSize {
  width: number;
  height: number;
}

export interface CanvasReadiness {
  display: string;
  rect: CanvasSize;
  hostRect?: CanvasSize | null;
  readToken: (name: string) => string;
  requiredTokens: readonly string[];
}

export interface CanvasStageHandle {
  destroy(): void;
  refresh?(): void;
}

export interface MountCanvasStageOptions {
  canvas: HTMLCanvasElement;
  mount: () => CanvasStageHandle;
  /** CSS custom properties that must resolve before the canvas may mount. */
  requiredTokens?: readonly string[];
  /** Optional controller teardown paired with the stage handle. */
  onDestroy?: () => void;
}

const DEFAULT_TOKENS = ['--color-accent', '--color-bg'] as const;
const HOST_TOLERANCE = 2;
const RETRY_INTERVAL_MS = 50;

/**
 * Safari can execute module scripts before external stylesheets are applied.
 * Reading theme tokens too early used to leave canvases permanently blank, so
 * every mount waits until both the design tokens and a real layout box exist.
 */
export function hasCanvasTokens(
  readToken: (name: string) => string,
  requiredTokens: readonly string[],
): boolean {
  return requiredTokens.every((token) => readToken(token).trim().length > 0);
}

export function isCanvasLayoutReady(
  rect: CanvasSize,
  hostRect?: CanvasSize | null,
  tolerance = HOST_TOLERANCE,
): boolean {
  if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height)) {
    return false;
  }
  if (rect.width < 1 || rect.height < 1) return false;
  if (hostRect) {
    if (
      !Number.isFinite(hostRect.width) ||
      !Number.isFinite(hostRect.height) ||
      rect.width > hostRect.width + tolerance ||
      rect.height > hostRect.height + tolerance
    ) {
      return false;
    }
  }
  return true;
}

export function isCanvasReady(state: CanvasReadiness): boolean {
  if (state.display === 'none' || state.display === 'inline') return false;
  if (!hasCanvasTokens(state.readToken, state.requiredTokens)) return false;
  return isCanvasLayoutReady(state.rect, state.hostRect);
}

/**
 * A persisted pagehide means the document is entering the back-forward cache:
 * keep the stage alive so pageshow can redraw and resume its animation loop.
 */
export function shouldDestroyOnPageHide(persisted: boolean): boolean {
  return !persisted;
}

/**
 * Shared lifecycle for every canvas instrument:
 * - waits for theme tokens and a settled layout box before mounting;
 * - retries through ResizeObserver, load, pageshow, visibility, and timers;
 * - skips teardown for bfcache pagehide and refreshes on restore.
 */
export function mountCanvasStage({
  canvas,
  mount,
  requiredTokens = DEFAULT_TOKENS,
  onDestroy,
}: MountCanvasStageOptions): Required<CanvasStageHandle> {
  let stage: CanvasStageHandle | null = null;
  let destroyed = false;
  let retryTimer = 0;

  function canvasIsReady(): boolean {
    const style = getComputedStyle(canvas);
    return isCanvasReady({
      display: style.display,
      rect: canvas.getBoundingClientRect(),
      hostRect: canvas.parentElement?.getBoundingClientRect() ?? null,
      readToken: (name) => style.getPropertyValue(name),
      requiredTokens,
    });
  }

  function tryMount(): boolean {
    if (destroyed || stage) return Boolean(stage);
    if (!canvasIsReady()) return false;
    stage = mount();
    return true;
  }

  function scheduleRetry(): void {
    if (destroyed || stage || retryTimer) return;
    retryTimer = globalThis.setTimeout(() => {
      retryTimer = 0;
      check();
    }, RETRY_INTERVAL_MS) as unknown as number;
  }

  function check(): void {
    if (destroyed || stage) return;
    if (!tryMount()) scheduleRetry();
  }

  function refresh(): void {
    if (destroyed) return;
    if (stage) stage.refresh?.();
    else check();
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    if (retryTimer) globalThis.clearTimeout(retryTimer);
    retryTimer = 0;
    resizeObserver?.disconnect();
    window.removeEventListener('resize', onWindowResize);
    window.removeEventListener('pageshow', onPageShow);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('load', check);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    stage?.destroy();
    stage = null;
    onDestroy?.();
  }

  const resizeObserver =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(check);
  resizeObserver?.observe(canvas);
  if (canvas.parentElement) resizeObserver?.observe(canvas.parentElement);

  const onWindowResize = () => refresh();
  const onPageShow = () => refresh();
  const onPageHide = (event: PageTransitionEvent) => {
    if (shouldDestroyOnPageHide(Boolean(event.persisted))) destroy();
  };
  const onVisibilityChange = () => {
    if (!document.hidden) refresh();
  };

  window.addEventListener('resize', onWindowResize, { passive: true });
  window.addEventListener('pageshow', onPageShow);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('load', check);
  document.addEventListener('visibilitychange', onVisibilityChange);

  if (!tryMount()) scheduleRetry();

  return { destroy, refresh };
}

/**
 * One-shot frame retry used inside a mounted stage when a resize callback
 * observes a collapsed or unstyled canvas box.
 */
export function createLayoutRetry(onRetry: () => void): {
  schedule(): void;
  cancel(): void;
} {
  let frame = 0;
  let cancelled = false;

  return {
    schedule() {
      if (cancelled || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!cancelled) onRetry();
      });
    },
    cancel() {
      cancelled = true;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
