import {
  SimulationEngine,
  type SimulationState,
  type SimulationStep,
  type StepChange,
} from './simulation-engine';

export const SPEED_STEPS = [0.5, 1, 2] as const;

export interface SimulationControls {
  playing: boolean;
  speed: number;
  /** Incremented by Reset so stages can restart without subscribing to clicks. */
  resetToken: number;
  /** Current range-input values keyed by data-param. */
  params: Readonly<Record<string, number>>;
}

export interface SimulationController {
  readonly root: HTMLElement;
  readonly engine: SimulationEngine<SimulationState>;
  getControls(): SimulationControls;
  /** Subscribe to playback control changes. The listener is called immediately. */
  subscribeControls(listener: (controls: SimulationControls) => void): () => void;
  destroy(): void;
}

interface SimulationData {
  steps: SimulationStep<SimulationState>[];
}

const controllers = new WeakMap<HTMLElement, SimulationController>();

function requireElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Simulation markup is missing "${selector}".`);
  }
  return element;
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

function parseFiniteNumber(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Wire a [data-simulation] root to the step engine, playback controls, sliders,
 * and shareable URL query state. Calling it again returns the existing controller.
 */
export function mountSimulation(root: HTMLElement): SimulationController {
  const existing = controllers.get(root);
  if (existing) return existing;

  const dataElement = requireElement<HTMLScriptElement>(
    root,
    '[data-simulation-data]',
  );
  const data = JSON.parse(dataElement.textContent ?? '') as SimulationData;
  const url = new URL(window.location.href);
  const requestedStep = parseFiniteNumber(url.searchParams.get('step'));
  const initialIndex =
    requestedStep !== null &&
    Number.isInteger(requestedStep) &&
    requestedStep >= 1 &&
    requestedStep <= data.steps.length
      ? requestedStep - 1
      : 0;
  const engine = new SimulationEngine<SimulationState>(data.steps, {
    initialIndex,
  });

  const stepPosition = requireElement<HTMLElement>(root, '[data-step-position]');
  const stepTitle = root.querySelector<HTMLElement>('[data-step-title]');
  const stepper = requireElement<HTMLElement>(root, '[data-stepper]');
  const dots = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-step-index]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-step-panel]'));
  const backButton = requireElement<HTMLButtonElement>(root, '[data-nav="back"]');
  const nextButton = requireElement<HTMLButtonElement>(root, '[data-nav="next"]');
  const playButton = requireElement<HTMLButtonElement>(root, '[data-control="play"]');
  const resetButton = requireElement<HTMLButtonElement>(root, '[data-control="reset"]');
  const speedButton = requireElement<HTMLButtonElement>(root, '[data-control="speed"]');
  const sliderInputs = Array.from(
    root.querySelectorAll<HTMLInputElement>('input[type="range"][data-param]'),
  );

  const params: Record<string, number> = {};
  for (const input of sliderInputs) {
    const key = input.dataset.param;
    if (!key) continue;
    const fallback = parseFiniteNumber(input.value) ?? 0;
    const requested = parseFiniteNumber(url.searchParams.get(key));
    const value = normalizeSliderValue(
      input,
      requested ?? fallback,
      fallback,
    );
    params[key] = value;
    input.value = String(value);
    syncParamOutput(root, input, value);
  }

  let controls: SimulationControls = {
    playing: false,
    speed: 1,
    resetToken: 0,
    params: { ...params },
  };
  const controlListeners = new Set<(controls: SimulationControls) => void>();

  function syncUrl(): void {
    const next = new URL(window.location.href);
    next.searchParams.set('step', String(engine.index + 1));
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

  function syncControlLabels(): void {
    playButton.textContent = controls.playing ? 'Pause' : 'Play';
    playButton.setAttribute('aria-pressed', String(controls.playing));
    speedButton.textContent = `${controls.speed}x`;
    speedButton.setAttribute('aria-label', `Playback speed: ${controls.speed}x`);
  }

  function updateControls(patch: Partial<SimulationControls>): void {
    controls = { ...controls, ...patch };
    syncControlLabels();
    for (const listener of [...controlListeners]) {
      if (controlListeners.has(listener)) listener(controls);
    }
  }

  function renderStep(change: StepChange<SimulationState>): void {
    const { index, canGoBack, canGoForward } = change;

    stepPosition.textContent = `Step ${index + 1} of ${engine.stepCount}`;
    if (stepTitle) stepTitle.textContent = engine.currentStep.title;

    panels.forEach((panel, panelIndex) => {
      panel.hidden = panelIndex !== index;
    });

    dots.forEach((dot, dotIndex) => {
      dot.classList.toggle('is-current', dotIndex === index);
      if (dotIndex === index) {
        dot.setAttribute('aria-current', 'step');
      } else {
        dot.removeAttribute('aria-current');
      }
    });

    backButton.disabled = !canGoBack;
    nextButton.disabled = !canGoForward;
    nextButton.textContent = canGoForward
      ? `Next: ${engine.steps[index + 1]!.title}`
      : 'End of lesson';
    syncUrl();
  }

  function onStepperClick(event: MouseEvent): void {
    const target = (event.target as Element | null)?.closest<HTMLButtonElement>(
      '[data-step-index]',
    );
    if (!target || !stepper.contains(target)) return;
    const index = Number(target.dataset.stepIndex);
    if (Number.isInteger(index)) engine.goTo(index);
  }

  function onBackClick(): void {
    engine.back();
  }

  function onNextClick(): void {
    engine.next();
  }

  function onPlayClick(): void {
    updateControls({ playing: !controls.playing });
  }

  function onResetClick(): void {
    updateControls({
      playing: false,
      resetToken: controls.resetToken + 1,
    });
  }

  function onSpeedClick(): void {
    const currentIndex = SPEED_STEPS.indexOf(
      controls.speed as (typeof SPEED_STEPS)[number],
    );
    const nextSpeed = SPEED_STEPS[(currentIndex + 1) % SPEED_STEPS.length]!;
    updateControls({ speed: nextSpeed });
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
    updateControls({ params: { ...params } });
    syncUrl();
  }

  for (const input of sliderInputs) {
    input.addEventListener('input', onParamInput);
  }
  stepper.addEventListener('click', onStepperClick);
  backButton.addEventListener('click', onBackClick);
  nextButton.addEventListener('click', onNextClick);
  playButton.addEventListener('click', onPlayClick);
  resetButton.addEventListener('click', onResetClick);
  speedButton.addEventListener('click', onSpeedClick);

  syncControlLabels();
  const unsubscribeEngine = engine.subscribe(renderStep);

  const controller: SimulationController = {
    root,
    engine,
    getControls: () => controls,
    subscribeControls(listener) {
      controlListeners.add(listener);
      listener(controls);
      return () => {
        controlListeners.delete(listener);
      };
    },
    destroy() {
      unsubscribeEngine();
      for (const input of sliderInputs) {
        input.removeEventListener('input', onParamInput);
      }
      stepper.removeEventListener('click', onStepperClick);
      backButton.removeEventListener('click', onBackClick);
      nextButton.removeEventListener('click', onNextClick);
      playButton.removeEventListener('click', onPlayClick);
      resetButton.removeEventListener('click', onResetClick);
      speedButton.removeEventListener('click', onSpeedClick);
      controlListeners.clear();
      controllers.delete(root);
    },
  };

  controllers.set(root, controller);
  return controller;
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
  const decimals = Math.max(
    0,
    Math.trunc(Number(input.dataset.decimals ?? '0')),
  );
  const unit = input.dataset.unit ?? '';
  output.textContent = `${value.toFixed(decimals)}${unit ? ` ${unit}` : ''}`;
}
