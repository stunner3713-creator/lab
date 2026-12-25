/**
 * Pure state model for the double-slit experiment.
 *
 * The simulation always models an electron wavefunction. The controls select
 * the barrier geometry and whether which-way detectors D1/D2 acquire a record:
 *
 * - barrier:  'single'  -> one slit; diffraction envelope sinc^2(beta)
 *             'double'  -> two slits separated by d
 * - detector: 'coherent'  -> D = 0, unobserved, coherent superposition
 *             'decoupled' -> D = 1, measured, orthogonal detector records
 *
 * A single slit has no which-way alternative, so it is always coherent.
 */
export type BarrierConfig = 'single' | 'double';
export type DetectorState = 'coherent' | 'decoupled';
export type DensityModel = 'single' | 'coherent' | 'decoupled';
export type PatternKind = 'diffraction' | 'interference' | 'incoherent';

export interface DoubleSlitRunState {
  barrier: BarrierConfig;
  detector: DetectorState;
}

export const BARRIER_CONFIGS: readonly BarrierConfig[] = ['single', 'double'];
export const DETECTOR_STATES: readonly DetectorState[] = [
  'coherent',
  'decoupled',
];

export const DEFAULT_RUN_STATE: Readonly<DoubleSlitRunState> = Object.freeze({
  barrier: 'double',
  detector: 'coherent',
});

export const DECOHERENCE_MESSAGE =
  'Which-way information acquired: ⟨D₁|D₂⟩ = 0, so the interference term vanishes.';

export function isBarrierConfig(value: unknown): value is BarrierConfig {
  return value === 'single' || value === 'double';
}

export function isDetectorState(value: unknown): value is DetectorState {
  return value === 'coherent' || value === 'decoupled';
}

/** Tolerant URL parser: unknown or missing values fall back to the default. */
export function parseBarrierConfig(value: unknown): BarrierConfig {
  if (isBarrierConfig(value)) return value;
  if (value === '1' || value === 'single-slit') return 'single';
  if (value === '2' || value === 'double-slit') return 'double';
  return DEFAULT_RUN_STATE.barrier;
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

/** A single slit is always coherent; only a double slit can be decoupled. */
export function normalizeRunState(state: DoubleSlitRunState): DoubleSlitRunState {
  if (state.barrier === 'single' && state.detector !== 'coherent') {
    return { barrier: 'single', detector: 'coherent' };
  }
  return state;
}

export function runStateEquals(
  a: DoubleSlitRunState,
  b: DoubleSlitRunState,
): boolean {
  return a.barrier === b.barrier && a.detector === b.detector;
}

export function selectBarrier(
  state: DoubleSlitRunState,
  barrier: BarrierConfig,
): DoubleSlitRunState {
  if (state.barrier === barrier) return state;
  if (barrier === 'single') {
    return { barrier: 'single', detector: 'coherent' };
  }
  return { barrier: 'double', detector: state.detector };
}

export function selectDetector(
  state: DoubleSlitRunState,
  detector: DetectorState,
): DoubleSlitRunState {
  if (state.detector === detector) return state;
  if (state.barrier === 'single' && detector === 'decoupled') return state;
  return { ...state, detector };
}

export function toggleDetector(state: DoubleSlitRunState): DoubleSlitRunState {
  if (state.barrier === 'single') return state;
  return {
    ...state,
    detector: state.detector === 'coherent' ? 'decoupled' : 'coherent',
  };
}

/** D = 0 (coherent / unobserved) or D = 1 (measured / decoupled). */
export function detectorValue(state: DoubleSlitRunState): 0 | 1 {
  return state.barrier === 'double' && state.detector === 'decoupled' ? 1 : 0;
}

/** Physical which-way detector hardware is active only for D = 1. */
export function detectorIsActive(state: DoubleSlitRunState): boolean {
  return detectorValue(state) === 1;
}

/** Probability density selected by the current barrier and detector state. */
export function densityModelFor(state: DoubleSlitRunState): DensityModel {
  if (state.barrier === 'single') return 'single';
  return state.detector === 'coherent' ? 'coherent' : 'decoupled';
}

export function patternFor(state: DoubleSlitRunState): PatternKind {
  const model = densityModelFor(state);
  if (model === 'single') return 'diffraction';
  return model === 'coherent' ? 'interference' : 'incoherent';
}

/**
 * The decoherence callout fires only when D changes from coherent to decoupled
 * on a double-slit geometry. Toggling back or changing the barrier is silent.
 */
export function decoherenceMessageFor(
  previous: DoubleSlitRunState,
  next: DoubleSlitRunState,
): string | null {
  if (
    previous.barrier === 'double' &&
    next.barrier === 'double' &&
    previous.detector === 'coherent' &&
    next.detector === 'decoupled'
  ) {
    return DECOHERENCE_MESSAGE;
  }
  return null;
}
