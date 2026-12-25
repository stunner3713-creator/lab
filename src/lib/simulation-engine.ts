export type SimulationState = Record<string, unknown>;

export interface Formula {
  latex: string;
  caption?: string;
}

export interface SimulationStep<TState extends SimulationState = SimulationState> {
  id: string;
  title: string;
  description: string;
  takeaways: string[];
  formulas: Formula[];
  stateConfig: TState;
}

export type StepDirection = 'init' | 'next' | 'back' | 'jump' | 'reset';

export interface StepChange<TState extends SimulationState = SimulationState> {
  index: number;
  previousIndex: number | null;
  step: SimulationStep<TState>;
  state: TState;
  direction: StepDirection;
  canGoBack: boolean;
  canGoForward: boolean;
}

export type StepListener<TState extends SimulationState = SimulationState> = (
  change: StepChange<TState>,
) => void;

export interface SimulationEngineOptions {
  initialIndex?: number;
}

/**
 * Pure step engine for interactive lessons. It owns the current step index and
 * emits the active step's stateConfig on every transition.
 */
export class SimulationEngine<TState extends SimulationState = SimulationState> {
  readonly steps: readonly SimulationStep<TState>[];
  #index: number;
  #listeners = new Set<StepListener<TState>>();

  constructor(
    steps: readonly SimulationStep<TState>[],
    options: SimulationEngineOptions = {},
  ) {
    if (steps.length === 0) {
      throw new Error('A simulation needs at least one step.');
    }

    const ids = new Set<string>();
    for (const step of steps) {
      if (step.id.trim() === '') {
        throw new Error('Every simulation step needs a non-empty id.');
      }
      if (ids.has(step.id)) {
        throw new Error(`Duplicate simulation step id: "${step.id}".`);
      }
      ids.add(step.id);
    }

    const initialIndex = options.initialIndex ?? 0;
    if (
      !Number.isInteger(initialIndex) ||
      initialIndex < 0 ||
      initialIndex >= steps.length
    ) {
      throw new RangeError(
        `initialIndex ${initialIndex} is outside 0..${steps.length - 1}.`,
      );
    }

    this.steps = [...steps];
    this.#index = initialIndex;
  }

  get index(): number {
    return this.#index;
  }

  get stepCount(): number {
    return this.steps.length;
  }

  get currentStep(): SimulationStep<TState> {
    return this.steps[this.#index]!;
  }

  get state(): TState {
    return this.currentStep.stateConfig;
  }

  get canGoBack(): boolean {
    return this.#index > 0;
  }

  get canGoForward(): boolean {
    return this.#index < this.steps.length - 1;
  }

  get position(): { current: number; total: number } {
    return { current: this.#index + 1, total: this.steps.length };
  }

  next(): boolean {
    if (!this.canGoForward) return false;
    const previous = this.#index;
    this.#index += 1;
    this.#emit('next', previous);
    return true;
  }

  back(): boolean {
    if (!this.canGoBack) return false;
    const previous = this.#index;
    this.#index -= 1;
    this.#emit('back', previous);
    return true;
  }

  goTo(index: number): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.steps.length) {
      return false;
    }
    if (index === this.#index) return false;
    const previous = this.#index;
    this.#index = index;
    this.#emit('jump', previous);
    return true;
  }

  /** Return to the first step and emit, even when already on it. */
  reset(): void {
    const previous = this.#index;
    this.#index = 0;
    this.#emit('reset', previous);
  }

  /** Subscribe to step changes. The listener is called immediately with the current state. */
  subscribe(listener: StepListener<TState>): () => void {
    this.#listeners.add(listener);
    listener(this.#snapshot('init', null));
    return () => {
      this.#listeners.delete(listener);
    };
  }

  #emit(direction: StepDirection, previousIndex: number | null): void {
    const change = this.#snapshot(direction, previousIndex);
    for (const listener of [...this.#listeners]) {
      if (this.#listeners.has(listener)) listener(change);
    }
  }

  #snapshot(direction: StepDirection, previousIndex: number | null): StepChange<TState> {
    return {
      index: this.#index,
      previousIndex,
      step: this.currentStep,
      state: this.state,
      direction,
      canGoBack: this.canGoBack,
      canGoForward: this.canGoForward,
    };
  }
}

type ReadingStep = Pick<SimulationStep, 'title' | 'description' | 'takeaways'>;

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length;
}

export function estimateReadingTime(
  steps: readonly ReadingStep[],
  wordsPerMinute = 200,
): number {
  if (!(wordsPerMinute > 0)) {
    throw new RangeError('wordsPerMinute must be greater than zero.');
  }
  const words = steps.reduce((total, step) => {
    return (
      total +
      countWords(step.title) +
      countWords(step.description) +
      step.takeaways.reduce((sum, item) => sum + countWords(item), 0)
    );
  }, 0);
  return Math.max(1, Math.ceil(words / wordsPerMinute));
}
