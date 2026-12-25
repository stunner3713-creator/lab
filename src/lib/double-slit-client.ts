import {
  DOUBLE_SLIT_CONFIG,
  DOUBLE_SLIT_OBSERVER_LABELS,
  doubleSlitHint,
} from '../data/double-slit';
import {
  collapseMessageFor,
  isSourceMode,
  nextObserverToggle,
  parseObserverToggle,
  parseSourceMode,
  runStateEquals,
  visualModeFor,
  type DoubleSlitRunState,
} from './explorable-state';

export interface DoubleSlitParamValues {
  d: number;
  rate: number;
}

export interface DoubleSlitControlState {
  playing: boolean;
  /** Incremented by Reset so the renderer can restart without subscribing to clicks. */
  resetToken: number;
  params: Readonly<DoubleSlitParamValues>;
}

export interface DoubleSlitController {
  readonly root: HTMLElement;
  getRunState(): DoubleSlitRunState;
  /** Subscribe to source/observer changes. The listener is called immediately. */
  subscribeRunState(listener: (state: DoubleSlitRunState) => void): () => void;
  getControls(): DoubleSlitControlState;
  /** Subscribe to playback, reset, and parameter changes. Called immediately. */
  subscribeControls(
    listener: (controls: DoubleSlitControlState) => void,
  ): () => void;
  destroy(): void;
}

const CALLOUT_MS = 4200;
const controllers = new WeakMap<HTMLElement, DoubleSlitController>();

function requireElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Double-slit controls are missing "${selector}".`);
  }
  return element;
}

function parseFiniteNumber(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeSliderValue(
  input: HTMLInputElement,
  raw: number,
  fallback: number,
): number {
  if (!Number.isFinite(raw)) return fallback;
  const min = Number(input.min);
  const max = Number(input.max);
  const step = Number(input.step);
  let value = raw;
  if (Number.isFinite(min) && Number.isFinite(max)) {
    value = Math.min(max, Math.max(min, value));
  }
  if (Number.isFinite(step) && step > 0 && Number.isFinite(min)) {
    value = min + Math.round((value - min) / step) * step;
  }
  return Number(value.toFixed(6));
}

function formatParamValue(
  value: number,
  decimals: number,
  unit: string,
): string {
  const fixed = value.toFixed(decimals);
  if (!unit) return fixed;
  return unit === '×' ? `${fixed}×` : `${fixed} ${unit}`;
}

function syncParamOutput(
  root: HTMLElement,
  input: HTMLInputElement,
  value: number,
): void {
  const key = input.dataset.param;
  if (!key) return;
  const output = root.querySelector<HTMLOutputElement>(
    `[data-param-output="${key}"]`,
  );
  if (!output) return;
  const decimals = Math.max(0, Math.trunc(Number(input.dataset.decimals ?? '0')));
  output.textContent = formatParamValue(
    value,
    decimals,
    input.dataset.unit ?? '',
  );
}

/**
 * Wire the double-slit explorable: source-mode segmented control, observer
 * switch, precision sliders, transport, collapse callout, and URL query state.
 * Calling it again for the same root returns the existing controller.
 */
export function mountDoubleSlit(root: HTMLElement): DoubleSlitController {
  const existing = controllers.get(root);
  if (existing) return existing;

  const url = new URL(window.location.href);
  let runState: DoubleSlitRunState = {
    source: parseSourceMode(url.searchParams.get('source')),
    observer: parseObserverToggle(url.searchParams.get('observer')),
  };

  const sourceGroup = requireElement<HTMLElement>(root, '[data-source-group]');
  const sourceButtons = Array.from(
    sourceGroup.querySelectorAll<HTMLButtonElement>('[data-source-mode]'),
  );
  const observerSwitch = requireElement<HTMLButtonElement>(
    root,
    '[data-observer-toggle]',
  );
  const observerStatus = requireElement<HTMLElement>(
    root,
    '[data-observer-status]',
  );
  const callout = requireElement<HTMLElement>(root, '[data-callout]');
  const calloutText = requireElement<HTMLElement>(root, '[data-callout-text]');
  const playButton = requireElement<HTMLButtonElement>(
    root,
    '[data-control="play"]',
  );
  const resetButton = requireElement<HTMLButtonElement>(
    root,
    '[data-control="reset"]',
  );
  const sliderInputs = Array.from(
    root.querySelectorAll<HTMLInputElement>('input[type="range"][data-param]'),
  );

  const params: Record<string, number> = {};
  for (const input of sliderInputs) {
    const key = input.dataset.param;
    if (!key) continue;
    const fallback = parseFiniteNumber(input.value) ?? 0;
    const requested = parseFiniteNumber(url.searchParams.get(key));
    const value = normalizeSliderValue(input, requested ?? fallback, fallback);
    params[key] = value;
    input.value = String(value);
    syncParamOutput(root, input, value);
  }

  const reducedMotion = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  function currentParamValues(): DoubleSlitParamValues {
    return {
      d: params.d ?? DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
      rate: params.rate ?? DOUBLE_SLIT_CONFIG.rate.default,
    };
  }

  let controls: DoubleSlitControlState = {
    playing: !reducedMotion,
    resetToken: 0,
    params: currentParamValues(),
  };

  const runListeners = new Set<(state: DoubleSlitRunState) => void>();
  const controlListeners = new Set<(state: DoubleSlitControlState) => void>();
  let calloutTimer: number | undefined;

  function syncUrl(): void {
    const next = new URL(window.location.href);
    next.searchParams.set('source', runState.source);
    next.searchParams.set('observer', runState.observer);
    next.searchParams.delete('step');
    next.searchParams.delete('lambda');
    for (const input of sliderInputs) {
      const key = input.dataset.param;
      if (!key) continue;
      next.searchParams.set(key, String(params[key] ?? input.value));
    }
    window.history.replaceState(
      window.history.state,
      '',
      `${next.pathname}${next.search}${next.hash}`,
    );
  }

  function syncTransport(): void {
    playButton.textContent = controls.playing ? 'Pause' : 'Play';
    playButton.setAttribute('aria-pressed', String(controls.playing));
  }

  function syncRunStateUI(): void {
    for (const button of sourceButtons) {
      const selected = button.dataset.sourceMode === runState.source;
      button.setAttribute('aria-checked', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    const watching = runState.observer === 'on';
    observerSwitch.setAttribute('aria-checked', String(watching));
    observerStatus.textContent = DOUBLE_SLIT_OBSERVER_LABELS[runState.observer];
    root.dataset.source = runState.source;
    root.dataset.observer = runState.observer;
    root.dataset.visualMode = visualModeFor(runState);
    if (!callout.classList.contains('is-callout')) {
      calloutText.textContent = doubleSlitHint(runState);
    }
  }

  function clearCallout(): void {
    if (calloutTimer !== undefined) {
      window.clearTimeout(calloutTimer);
      calloutTimer = undefined;
    }
    callout.classList.remove('is-callout');
    calloutText.textContent = doubleSlitHint(runState);
  }

  function showCallout(message: string): void {
    if (calloutTimer !== undefined) window.clearTimeout(calloutTimer);
    callout.classList.remove('is-callout');
    // Restart the entrance animation if the callout is re-triggered.
    void callout.offsetWidth;
    calloutText.textContent = message;
    callout.classList.add('is-callout');
    calloutTimer = window.setTimeout(() => {
      calloutTimer = undefined;
      callout.classList.remove('is-callout');
      calloutText.textContent = doubleSlitHint(runState);
    }, CALLOUT_MS);
  }

  function updateControls(patch: Partial<DoubleSlitControlState>): void {
    controls = { ...controls, ...patch };
    syncTransport();
    for (const listener of [...controlListeners]) {
      if (controlListeners.has(listener)) listener(controls);
    }
  }

  function commitRunState(next: DoubleSlitRunState): void {
    if (runStateEquals(runState, next)) return;
    const previous = runState;
    runState = next;
    const message = collapseMessageFor(previous, next);
    if (message) showCallout(message);
    else clearCallout();
    syncRunStateUI();
    syncUrl();
    for (const listener of [...runListeners]) {
      if (runListeners.has(listener)) listener(runState);
    }
  }

  function onSourceClick(event: MouseEvent): void {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>(
      '[data-source-mode]',
    );
    if (!button || !sourceGroup.contains(button)) return;
    const source = button.dataset.sourceMode;
    if (!isSourceMode(source) || source === runState.source) return;
    commitRunState({ ...runState, source });
  }

  function onSourceKeydown(event: KeyboardEvent): void {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>(
      '[data-source-mode]',
    );
    if (!button) return;
    const current = sourceButtons.indexOf(button);
    if (current < 0) return;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (current + 1) % sourceButtons.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (current - 1 + sourceButtons.length) % sourceButtons.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = sourceButtons.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const nextButton = sourceButtons[nextIndex]!;
    const source = nextButton.dataset.sourceMode;
    if (isSourceMode(source)) commitRunState({ ...runState, source });
    nextButton.focus();
  }

  function onObserverClick(): void {
    commitRunState({
      ...runState,
      observer: nextObserverToggle(runState.observer),
    });
  }

  function onPlayClick(): void {
    updateControls({ playing: !controls.playing });
  }

  function onResetClick(): void {
    updateControls({ resetToken: controls.resetToken + 1 });
  }

  function onParamInput(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const key = input.dataset.param;
    if (!key) return;
    const fallback = params[key] ?? Number(input.value);
    const value = normalizeSliderValue(input, Number(input.value), fallback);
    params[key] = value;
    input.value = String(value);
    syncParamOutput(root, input, value);
    updateControls({ params: currentParamValues() });
    syncUrl();
  }

  sourceGroup.addEventListener('click', onSourceClick);
  sourceGroup.addEventListener('keydown', onSourceKeydown);
  observerSwitch.addEventListener('click', onObserverClick);
  playButton.addEventListener('click', onPlayClick);
  resetButton.addEventListener('click', onResetClick);
  for (const input of sliderInputs) {
    input.addEventListener('input', onParamInput);
  }

  syncTransport();
  syncRunStateUI();
  syncUrl();

  const controller: DoubleSlitController = {
    root,
    getRunState: () => runState,
    subscribeRunState(listener) {
      runListeners.add(listener);
      listener(runState);
      return () => {
        runListeners.delete(listener);
      };
    },
    getControls: () => controls,
    subscribeControls(listener) {
      controlListeners.add(listener);
      listener(controls);
      return () => {
        controlListeners.delete(listener);
      };
    },
    destroy() {
      if (calloutTimer !== undefined) window.clearTimeout(calloutTimer);
      sourceGroup.removeEventListener('click', onSourceClick);
      sourceGroup.removeEventListener('keydown', onSourceKeydown);
      observerSwitch.removeEventListener('click', onObserverClick);
      playButton.removeEventListener('click', onPlayClick);
      resetButton.removeEventListener('click', onResetClick);
      for (const input of sliderInputs) {
        input.removeEventListener('input', onParamInput);
      }
      runListeners.clear();
      controlListeners.clear();
      controllers.delete(root);
    },
  };

  controllers.set(root, controller);
  return controller;
}
