/**
 * Pure state model for the double-slit explorable.
 *
 * There is no linear lesson progression: the visitor directly chooses a
 * source mode and whether which-way detection is watching the slits.
 */
export type SourceMode = 'classical' | 'wave' | 'quantum';
export type ObserverToggle = 'off' | 'on';
export type VisualMode = 'classical' | 'wave' | 'quantum' | 'collapsed';
export type PatternKind = 'bands' | 'interference';

export interface DoubleSlitRunState {
  source: SourceMode;
  observer: ObserverToggle;
}

export const SOURCE_MODES: readonly SourceMode[] = [
  'classical',
  'wave',
  'quantum',
];

export const OBSERVER_TOGGLES: readonly ObserverToggle[] = ['off', 'on'];

export const DEFAULT_RUN_STATE: Readonly<DoubleSlitRunState> = Object.freeze({
  source: 'quantum',
  observer: 'off',
});

export const COLLAPSE_MESSAGE =
  'Wavefunction collapsed: Which-way information acquired → Interference destroyed.';

export function isSourceMode(value: unknown): value is SourceMode {
  return value === 'classical' || value === 'wave' || value === 'quantum';
}

export function isObserverToggle(value: unknown): value is ObserverToggle {
  return value === 'off' || value === 'on';
}

/** Tolerant URL parser: unknown or missing values fall back to the default. */
export function parseSourceMode(value: unknown): SourceMode {
  return isSourceMode(value) ? value : DEFAULT_RUN_STATE.source;
}

export function parseObserverToggle(value: unknown): ObserverToggle {
  return isObserverToggle(value) ? value : DEFAULT_RUN_STATE.observer;
}

export function runStateEquals(
  a: DoubleSlitRunState,
  b: DoubleSlitRunState,
): boolean {
  return a.source === b.source && a.observer === b.observer;
}

export function selectSource(
  state: DoubleSlitRunState,
  source: SourceMode,
): DoubleSlitRunState {
  return state.source === source ? state : { ...state, source };
}

export function nextObserverToggle(observer: ObserverToggle): ObserverToggle {
  return observer === 'on' ? 'off' : 'on';
}

export function toggleObserver(state: DoubleSlitRunState): DoubleSlitRunState {
  return { ...state, observer: nextObserverToggle(state.observer) };
}

/**
 * Rendering mode after combining the source with the observer switch:
 * - classical particles always take one slit;
 * - a continuous wave always remains a wave;
 * - quantum electrons collapse to classical bands only while observed.
 */
export function visualModeFor(state: DoubleSlitRunState): VisualMode {
  if (state.source === 'quantum' && state.observer === 'on') return 'collapsed';
  return state.source;
}

export function patternFor(state: DoubleSlitRunState): PatternKind {
  const visual = visualModeFor(state);
  return visual === 'wave' || visual === 'quantum' ? 'interference' : 'bands';
}

/** Physical detector hardware and sensor beams follow the observer toggle. */
export function detectorIsActive(state: DoubleSlitRunState): boolean {
  return state.observer === 'on';
}

/**
 * The dramatic callout fires only on the off -> on transition while the
 * quantum source is selected. Switching sources or toggling back is silent.
 */
export function collapseMessageFor(
  previous: DoubleSlitRunState,
  next: DoubleSlitRunState,
): string | null {
  if (
    previous.source === 'quantum' &&
    next.source === 'quantum' &&
    previous.observer === 'off' &&
    next.observer === 'on'
  ) {
    return COLLAPSE_MESSAGE;
  }
  return null;
}
