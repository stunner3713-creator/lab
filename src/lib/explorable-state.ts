/**
 * Pure state model for the N-slit experiment.
 *
 * The simulation always models an electron wavefunction. The controls select
 * the number of open slits and whether which-way detectors acquire a record:
 *
 * - slits:    1 -> control; one path, diffraction envelope only, detector inactive
 *             2 -> canonical two-path superposition
 *             3 -> three-path superposition
 * - detector: 'coherent'  -> D = 0, unobserved, coherent superposition
 *             'decoupled' -> D = 1, measured, orthogonal detector records
 *
 * A single slit has no which-way alternative, so it is always coherent.
 */
export type SlitCount = 1 | 2 | 3;
export type DetectorState = 'coherent' | 'decoupled';
export type DensityModel = 'single' | 'coherent' | 'decoupled';
export type PatternKind = 'diffraction' | 'interference' | 'incoherent';

export interface DoubleSlitRunState {
  slits: SlitCount;
  detector: DetectorState;
}

export const SLIT_COUNTS: readonly SlitCount[] = [1, 2, 3];
export const DETECTOR_STATES: readonly DetectorState[] = [
  'coherent',
  'decoupled',
];

export const DEFAULT_RUN_STATE: Readonly<DoubleSlitRunState> = Object.freeze({
  slits: 2,
  detector: 'coherent',
});

export const DECOHERENCE_MESSAGE =
  'Which-way information acquired: ⟨D₁|D₂⟩ = 0, so the interference term vanishes.';

export const THREE_SLIT_DECOHERENCE_MESSAGE =
  'Which-way information acquired: ⟨D_i|D_j⟩ = 0 for every path pair, so all cross terms vanish.';

export function isSlitCount(value: unknown): value is SlitCount {
  return value === 1 || value === 2 || value === 3;
}

export function isDetectorState(value: unknown): value is DetectorState {
  return value === 'coherent' || value === 'decoupled';
}

/** Tolerant URL parser: accepts 1/2/3 and legacy single/double names. */
export function parseSlitCount(value: unknown): SlitCount {
  if (isSlitCount(value)) return value;
  if (value === '1' || value === 'single' || value === 'single-slit') {
    return 1;
  }
  if (value === '2' || value === 'double' || value === 'double-slit') {
    return 2;
  }
  if (
    value === '3' ||
    value === 'triple' ||
    value === 'triple-slit' ||
    value === '3-slit'
  ) {
    return 3;
  }
  return DEFAULT_RUN_STATE.slits;
}

/** Tolerant URL parser accepting D = 0/1 or explicit regime names. */
export function parseDetectorState(value: unknown): DetectorState {
  if (isDetectorState(value)) return value;
  if (value === '1' || value === 'on' || value === 'measured' || value === 'D1') {
    return 'decoupled';
  }
  if (
    value === '0' ||
    value === 'off' ||
    value === 'unobserved' ||
    value === 'D0'
  ) {
    return 'coherent';
  }
  return DEFAULT_RUN_STATE.detector;
}

/** A single slit is always coherent; only multi-slit barriers can decouple. */
export function normalizeRunState(state: DoubleSlitRunState): DoubleSlitRunState {
  if (state.slits === 1 && state.detector !== 'coherent') {
    return { slits: 1, detector: 'coherent' };
  }
  return state;
}

export function runStateEquals(
  a: DoubleSlitRunState,
  b: DoubleSlitRunState,
): boolean {
  return a.slits === b.slits && a.detector === b.detector;
}

export function selectSlits(
  state: DoubleSlitRunState,
  slits: SlitCount,
): DoubleSlitRunState {
  if (state.slits === slits) return state;
  if (slits === 1) {
    return { slits: 1, detector: 'coherent' };
  }
  return { slits, detector: state.detector };
}

export function selectDetector(
  state: DoubleSlitRunState,
  detector: DetectorState,
): DoubleSlitRunState {
  if (state.detector === detector) return state;
  if (state.slits === 1 && detector === 'decoupled') return state;
  return { ...state, detector };
}

export function toggleDetector(state: DoubleSlitRunState): DoubleSlitRunState {
  if (state.slits === 1) return state;
  return {
    ...state,
    detector: state.detector === 'coherent' ? 'decoupled' : 'coherent',
  };
}

/** D = 0 (coherent / unobserved) or D = 1 (measured / observed). */
export function detectorValue(state: DoubleSlitRunState): 0 | 1 {
  return state.slits > 1 && state.detector === 'decoupled' ? 1 : 0;
}

/** Physical which-way detector hardware is active only for D = 1. */
export function detectorIsActive(state: DoubleSlitRunState): boolean {
  return detectorValue(state) === 1;
}

/** Probability density selected by the current slit count and detector state. */
export function densityModelFor(state: DoubleSlitRunState): DensityModel {
  if (state.slits === 1) return 'single';
  return state.detector === 'coherent' ? 'coherent' : 'decoupled';
}

export function patternFor(state: DoubleSlitRunState): PatternKind {
  const model = densityModelFor(state);
  if (model === 'single') return 'diffraction';
  return model === 'coherent' ? 'interference' : 'incoherent';
}

/**
 * The decoherence callout fires only when D changes from coherent to decoupled
 * at a fixed multi-slit configuration. Toggling back or changing slit count is
 * silent.
 */
export function decoherenceMessageFor(
  previous: DoubleSlitRunState,
  next: DoubleSlitRunState,
): string | null {
  if (
    previous.slits === next.slits &&
    previous.slits > 1 &&
    previous.detector === 'coherent' &&
    next.detector === 'decoupled'
  ) {
    return next.slits === 3 ? THREE_SLIT_DECOHERENCE_MESSAGE : DECOHERENCE_MESSAGE;
  }
  return null;
}
