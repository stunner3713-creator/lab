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

/**
 * Wire a [data-simulation] root to the step engine and playback controls.
 * Calling it again for the same root returns the existing controller.
 */
export function mountSimulation(root: HTMLElement): SimulationController {
  const existing = controllers.get(root);
  if (existing) return existing;

  const dataElement = requireElement<HTMLScriptElement>(
    root,
    '[data-simulation-data]',
  );
  const data = JSON.parse(dataElement.textContent ?? '') as SimulationData;
  const engine = new SimulationEngine<SimulationState>(data.steps);

  const progress = requireElement<HTMLElement>(root, '[data-step-progress]');
  const stepper = requireElement<HTMLElement>(root, '[data-stepper]');
  const dots = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-step-index]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-step-panel]'));
  const backButton = requireElement<HTMLButtonElement>(root, '[data-nav="back"]');
  const nextButton = requireElement<HTMLButtonElement>(root, '[data-nav="next"]');
  const playButton = requireElement<HTMLButtonElement>(root, '[data-control="play"]');
  const resetButton = requireElement<HTMLButtonElement>(root, '[data-control="reset"]');
  const speedButton = requireElement<HTMLButtonElement>(root, '[data-control="speed"]');

  let controls: SimulationControls = {
    playing: false,
    speed: 1,
    resetToken: 0,
  };
  const controlListeners = new Set<(controls: SimulationControls) => void>();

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

    progress.textContent = `Step ${index + 1} of ${engine.stepCount}`;

    panels.forEach((panel, panelIndex) => {
      panel.hidden = panelIndex !== index;
    });

    dots.forEach((dot, dotIndex) => {
      dot.classList.toggle('is-current', dotIndex === index);
      dot.classList.toggle('is-done', dotIndex < index);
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
