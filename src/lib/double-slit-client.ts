import {
  DOUBLE_SLIT_CONFIG,
  doubleSlitHint,
} from '../data/double-slit';
import {
  decoherenceMessageFor,
  densityModelFor,
  detectorValue,
  isBarrierConfig,
  isDetectorState,
  normalizeRunState,
  parseBarrierConfig,
  parseDetectorState,
  runStateEquals,
  selectBarrier,
  selectDetector,
  type BarrierConfig,
  type DetectorState,
  type DoubleSlitRunState,
} from './explorable-state';

export interface DoubleSlitParamValues {
  lambda: number;
  d: number;
  flux: number;
}

export interface DoubleSlitControlState {
  playing: boolean;
  /** Incremented by Clear Screen so the renderer wipes hits without resetting state. */
  clearToken: number;
  params: Readonly<DoubleSlitParamValues>;
}

export interface DoubleSlitController {
  readonly root: HTMLElement;
  getRunState(): DoubleSlitRunState;
  /** Subscribe to barrier/detector changes. The listener is called immediately. */
  subscribeRunState(listener: (state: DoubleSlitRunState) => void): () => void;
  getControls(): DoubleSlitControlState;
  /** Subscribe to playback, clear, and parameter changes. Called immediately. */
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
  return `${fixed} ${unit}`;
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

/** Wire radio-style arrow keys, skipping disabled buttons. */
function handleRadioKeydown(
  event: KeyboardEvent,
  buttons: HTMLButtonElement[],
  onSelect: (button: HTMLButtonElement) => void,
): void {
  const current = buttons.indexOf(event.currentTarget as HTMLButtonElement);
  if (current < 0) return;
  const enabled = buttons.filter((button) => !button.disabled);
  const currentEnabled = enabled.indexOf(buttons[current]!);
  if (currentEnabled < 0) return;
  let nextIndex: number | null = null;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    nextIndex = (currentEnabled + 1) % enabled.length;
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    nextIndex = (currentEnabled - 1 + enabled.length) % enabled.length;
  } else if (event.key === 'Home') {
    nextIndex = 0;
  } else if (event.key === 'End') {
    nextIndex = enabled.length - 1;
  }
  if (nextIndex === null) return;
  event.preventDefault();
  const next = enabled[nextIndex]!;
  onSelect(next);
  next.focus();
}

/**
 * Wire the double-slit experiment: barrier configuration, which-way detector
 * D = 0/1, physical sliders, transport, Clear Screen, and URL query state.
 */
export function mountDoubleSlit(root: HTMLElement): DoubleSlitController {
  const existing = controllers.get(root);
  if (existing) return existing;

  const url = new URL(window.location.href);
  let runState: DoubleSlitRunState = normalizeRunState({
    barrier: parseBarrierConfig(url.searchParams.get('barrier')),
    detector: parseDetectorState(
      url.searchParams.get('detector') ?? url.searchParams.get('D'),
    ),
  });

  const barrierGroup = requireElement<HTMLElement>(root, '[data-barrier-group]');
  const barrierButtons = Array.from(
    barrierGroup.querySelectorAll<HTMLButtonElement>('[data-barrier]'),
  );
  const detectorGroup = requireElement<HTMLElement>(root, '[data-detector-group]');
  const detectorButtons = Array.from(
    detectorGroup.querySelectorAll<HTMLButtonElement>('[data-detector]'),
  );
  const callout = requireElement<HTMLElement>(root, '[data-callout]');
  const calloutText = requireElement<HTMLElement>(root, '[data-callout-text]');
  const playButton = requireElement<HTMLButtonElement>(
    root,
    '[data-control="play"]',
  );
  const clearButton = requireElement<HTMLButtonElement>(
    root,
    '[data-control="clear"]',
  );
  const sliderInputs = Array.from(
    root.querySelectorAll<HTMLInputElement>('input[type="range"][data-param]'),
  );
  const dInput = root.querySelector<HTMLInputElement>(
    'input[type="range"][data-param="d"]',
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
      lambda: params.lambda ?? DOUBLE_SLIT_CONFIG.wavelength.defaultPm,
      d: params.d ?? DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
      flux: params.flux ?? DOUBLE_SLIT_CONFIG.flux.default,
    };
  }

  let controls: DoubleSlitControlState = {
    playing: !reducedMotion,
    clearToken: 0,
    params: currentParamValues(),
  };

  const runListeners = new Set<(state: DoubleSlitRunState) => void>();
  const controlListeners = new Set<(state: DoubleSlitControlState) => void>();
  let calloutTimer: number | undefined;

  function syncUrl(): void {
    const next = new URL(window.location.href);
    next.searchParams.set('barrier', runState.barrier);
    next.searchParams.set('detector', String(detectorValue(runState)));
    for (const input of sliderInputs) {
      const key = input.dataset.param;
      if (!key) continue;
      next.searchParams.set(key, String(params[key] ?? input.value));
    }
    // Remove legacy lesson parameters so shared URLs stay canonical.
    next.searchParams.delete('source');
    next.searchParams.delete('observer');
    next.searchParams.delete('D');
    next.searchParams.delete('rate');
    next.searchParams.delete('step');
    window.history.replaceState(
      window.history.state,
      '',
      `${next.pathname}${next.search}${next.hash}`,
    );
  }

  function syncTransport(): void {
    playButton.textContent = controls.playing ? 'Pause' : 'Run';
    playButton.setAttribute('aria-pressed', String(controls.playing));
  }

  function syncRunStateUI(): void {
    for (const button of barrierButtons) {
      const selected = button.dataset.barrier === runState.barrier;
      button.setAttribute('aria-checked', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    const single = runState.barrier === 'single';
    for (const button of detectorButtons) {
      const id = button.dataset.detector;
      const disabled = single && id === 'decoupled';
      const selected = id === runState.detector;
      button.disabled = disabled;
      button.setAttribute('aria-checked', String(selected));
      button.setAttribute('aria-disabled', String(disabled));
      button.tabIndex = selected ? 0 : -1;
    }
    if (dInput) dInput.disabled = single;
    root.dataset.activeBarrier = runState.barrier;
    root.dataset.activeDetector = runState.detector;
    root.dataset.detectorValue = String(detectorValue(runState));
    root.dataset.densityModel = densityModelFor(runState);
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
    const message = decoherenceMessageFor(previous, next);
    if (message) showCallout(message);
    else clearCallout();
    syncRunStateUI();
    syncUrl();
    for (const listener of [...runListeners]) {
      if (runListeners.has(listener)) listener(runState);
    }
  }

  function onBarrierClick(event: MouseEvent): void {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>(
      '[data-barrier]',
    );
    if (!button || !barrierGroup.contains(button)) return;
    const barrier = button.dataset.barrier;
    if (!isBarrierConfig(barrier)) return;
    commitRunState(selectBarrier(runState, barrier as BarrierConfig));
  }

  function onBarrierKeydown(event: KeyboardEvent): void {
    handleRadioKeydown(event, barrierButtons, (button) => {
      const barrier = button.dataset.barrier;
      if (isBarrierConfig(barrier)) {
        commitRunState(selectBarrier(runState, barrier));
      }
    });
  }

  function onDetectorClick(event: MouseEvent): void {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>(
      '[data-detector]',
    );
    if (!button || !detectorGroup.contains(button) || button.disabled) return;
    const detector = button.dataset.detector;
    if (!isDetectorState(detector)) return;
    commitRunState(selectDetector(runState, detector as DetectorState));
  }

  function onDetectorKeydown(event: KeyboardEvent): void {
    handleRadioKeydown(event, detectorButtons, (button) => {
      if (button.disabled) return;
      const detector = button.dataset.detector;
      if (isDetectorState(detector)) {
        commitRunState(selectDetector(runState, detector));
      }
    });
  }

  function onPlayClick(): void {
    updateControls({ playing: !controls.playing });
  }

  function onClearClick(): void {
    updateControls({ clearToken: controls.clearToken + 1 });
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

  barrierGroup.addEventListener('click', onBarrierClick);
  barrierGroup.addEventListener('keydown', onBarrierKeydown);
  detectorGroup.addEventListener('click', onDetectorClick);
  detectorGroup.addEventListener('keydown', onDetectorKeydown);
  playButton.addEventListener('click', onPlayClick);
  clearButton.addEventListener('click', onClearClick);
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
      barrierGroup.removeEventListener('click', onBarrierClick);
      barrierGroup.removeEventListener('keydown', onBarrierKeydown);
      detectorGroup.removeEventListener('click', onDetectorClick);
      detectorGroup.removeEventListener('keydown', onDetectorKeydown);
      playButton.removeEventListener('click', onPlayClick);
      clearButton.removeEventListener('click', onClearClick);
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
