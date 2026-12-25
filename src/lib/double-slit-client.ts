import {
  DOUBLE_SLIT_CONFIG,
  detectorStatusText,
  doubleSlitHint,
} from '../data/double-slit';
import {
  decoherenceMessageFor,
  densityModelFor,
  detectorValue,
  isDetectorState,
  isSlitCount,
  normalizeRunState,
  parseDetectorState,
  parseSlitCount,
  runStateEquals,
  selectDetector,
  selectSlits,
  type DetectorState,
  type DoubleSlitRunState,
  type SlitCount,
} from './explorable-state';

export interface DoubleSlitParamValues {
  lambda: number;
  d: number;
  flux: number;
}

export interface DoubleSlitControlState {
  playing: boolean;
  /** Incremented by Reset Screen so the renderer wipes hits without resetting state. */
  clearToken: number;
  params: Readonly<DoubleSlitParamValues>;
}

export interface DoubleSlitController {
  readonly root: HTMLElement;
  getRunState(): DoubleSlitRunState;
  /** Subscribe to slit-count/detector changes. The listener is called immediately. */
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
  const target = event.target as Element | null;
  const button = target?.closest<HTMLButtonElement>('button');
  if (!button) return;
  const current = buttons.indexOf(button);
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
 * Wire the N-slit experiment: 1/2/3 slit selector, which-way detector
 * D = 0/1, physical sliders, transport, Reset Screen, live state-specific
 * formulas, and URL query state.
 */
export function mountDoubleSlit(root: HTMLElement): DoubleSlitController {
  const existing = controllers.get(root);
  if (existing) return existing;

  const url = new URL(window.location.href);
  let runState: DoubleSlitRunState = normalizeRunState({
    slits: parseSlitCount(
      url.searchParams.get('slits') ??
        url.searchParams.get('barrier') ??
        url.searchParams.get('N'),
    ),
    detector: parseDetectorState(
      url.searchParams.get('detector') ?? url.searchParams.get('D'),
    ),
  });

  const slitsGroup = requireElement<HTMLElement>(root, '[data-slits-group]');
  const slitButtons = Array.from(
    slitsGroup.querySelectorAll<HTMLButtonElement>('[data-slits]'),
  );
  const detectorGroup = requireElement<HTMLElement>(root, '[data-detector-group]');
  const detectorButtons = Array.from(
    detectorGroup.querySelectorAll<HTMLButtonElement>('[data-detector]'),
  );
  const detectorStatus = requireElement<HTMLElement>(
    root,
    '[data-detector-status]',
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
    next.searchParams.set('slits', String(runState.slits));
    next.searchParams.set('detector', String(detectorValue(runState)));
    for (const input of sliderInputs) {
      const key = input.dataset.param;
      if (!key) continue;
      next.searchParams.set(key, String(params[key] ?? input.value));
    }
    // Remove legacy lesson parameters so shared URLs stay canonical.
    next.searchParams.delete('barrier');
    next.searchParams.delete('source');
    next.searchParams.delete('observer');
    next.searchParams.delete('D');
    next.searchParams.delete('N');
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

  function syncFormulaVisibility(): void {
    const values: Record<string, string> = {
      slits: String(runState.slits),
      detector: runState.detector,
    };
    for (const formula of root.querySelectorAll<HTMLElement>(
      '[data-formula-when]',
    )) {
      let when: Record<string, string | string[]> = {};
      try {
        when = JSON.parse(formula.dataset.formulaWhen ?? '{}') as Record<
          string,
          string | string[]
        >;
      } catch {
        when = {};
      }
      formula.hidden = !Object.entries(when).every(([key, expected]) => {
        const actual = values[key];
        return Array.isArray(expected)
          ? expected.includes(actual ?? '')
          : expected === actual;
      });
    }
  }

  function syncRunStateUI(): void {
    for (const button of slitButtons) {
      const selected = Number(button.dataset.slits) === runState.slits;
      button.setAttribute('aria-checked', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    const single = runState.slits === 1;
    for (const button of detectorButtons) {
      const selected = button.dataset.detector === runState.detector;
      button.disabled = single;
      button.setAttribute('aria-checked', String(selected));
      button.setAttribute('aria-disabled', String(single));
      button.tabIndex = selected && !single ? 0 : -1;
    }
    if (dInput) dInput.disabled = single;
    root.dataset.activeSlits = String(runState.slits);
    root.dataset.activeDetector = runState.detector;
    root.dataset.detectorValue = String(detectorValue(runState));
    root.dataset.densityModel = densityModelFor(runState);
    detectorStatus.textContent = detectorStatusText(runState);
    if (!callout.classList.contains('is-callout')) {
      calloutText.textContent = doubleSlitHint(runState);
    }
    syncFormulaVisibility();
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

  function onSlitClick(event: MouseEvent): void {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>(
      '[data-slits]',
    );
    if (!button || !slitsGroup.contains(button)) return;
    const slits = Number(button.dataset.slits);
    if (!isSlitCount(slits)) return;
    commitRunState(selectSlits(runState, slits as SlitCount));
  }

  function onSlitKeydown(event: KeyboardEvent): void {
    handleRadioKeydown(event, slitButtons, (button) => {
      const slits = Number(button.dataset.slits);
      if (isSlitCount(slits)) {
        commitRunState(selectSlits(runState, slits));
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

  slitsGroup.addEventListener('click', onSlitClick);
  slitsGroup.addEventListener('keydown', onSlitKeydown);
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
      slitsGroup.removeEventListener('click', onSlitClick);
      slitsGroup.removeEventListener('keydown', onSlitKeydown);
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
