/**
 * Pure state model for the N-slit optical bench.
 *
 * The source regime selects how the beam is modeled:
 *
 * - source:   'wave'     -> classical continuous laser field; no quanta, no
 *                           which-way detector (locked), continuous I(theta)
 *             'particle' -> quantized single electrons/photons; localized
 *                           impacts and which-way detector D = 0/1
 * - slits:    1 -> control; one path, diffraction envelope only, detector inactive
 *             2 -> canonical two-path superposition
 *             3 -> three-path superposition
 * - detector: 'coherent'  -> D = 0, unobserved, coherent superposition
 *             'decoupled' -> D = 1, measured, orthogonal detector records
 *
 * A single slit or a continuous classical wave has no which-way alternative,
 * so its detector state is always coherent (BYPASS/locked).
 */
export type SlitCount = 1 | 2 | 3;
export type DetectorState = 'coherent' | 'decoupled';
export type SourceRegime = 'wave' | 'particle';
export type DensityModel = 'single' | 'coherent' | 'decoupled';
export type PatternKind = 'diffraction' | 'interference' | 'incoherent';

export interface DoubleSlitRunState {
  slits: SlitCount;
  detector: DetectorState;
  /** Optional for legacy state literals; defaults to 'particle'. */
  source?: SourceRegime;
}

export const SLIT_COUNTS: readonly SlitCount[] = [1, 2, 3];
export const DETECTOR_STATES: readonly DetectorState[] = [
  'coherent',
  'decoupled',
];
export const SOURCE_REGIMES: readonly SourceRegime[] = ['wave', 'particle'];
export const DEFAULT_SOURCE_REGIME: SourceRegime = 'particle';

export const DEFAULT_RUN_STATE: Readonly<DoubleSlitRunState> = Object.freeze({
  slits: 2,
  detector: 'coherent',
  source: DEFAULT_SOURCE_REGIME,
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

export function isSourceRegime(value: unknown): value is SourceRegime {
  return value === 'wave' || value === 'particle';
}

/** Resolve the effective source regime for legacy state objects. */
export function sourceRegimeOf(state: DoubleSlitRunState): SourceRegime {
  return state.source ?? DEFAULT_SOURCE_REGIME;
}

/** Tolerant URL parser for the source/beam regime. */
export function parseSourceRegime(value: unknown): SourceRegime {
  if (isSourceRegime(value)) return value;
  if (
    value === 'laser' ||
    value === 'cw' ||
    value === 'continuous' ||
    value === 'continuous-wave' ||
    value === 'classical'
  ) {
    return 'wave';
  }
  if (
    value === 'particles' ||
    value === 'quantized' ||
    value === 'quantum' ||
    value === 'single-particle'
  ) {
    return 'particle';
  }
  return DEFAULT_SOURCE_REGIME;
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

/**
 * A single slit or a continuous classical wave is always coherent; only
 * quantized multi-slit barriers can decouple.
 */
export function normalizeRunState(state: DoubleSlitRunState): DoubleSlitRunState {
  const source = state.source;
  const locked = state.slits === 1 || sourceRegimeOf(state) === 'wave';
  if (locked && state.detector !== 'coherent') {
    return {
      slits: state.slits,
      detector: 'coherent',
      ...(source !== undefined ? { source } : {}),
    };
  }
  return state;
}

export function runStateEquals(
  a: DoubleSlitRunState,
  b: DoubleSlitRunState,
): boolean {
  return (
    a.slits === b.slits &&
    a.detector === b.detector &&
    sourceRegimeOf(a) === sourceRegimeOf(b)
  );
}

export function selectSource(
  state: DoubleSlitRunState,
  source: SourceRegime,
): DoubleSlitRunState {
  const current = sourceRegimeOf(state);
  if (current === source) {
    return state.source === source ? state : { ...state, source };
  }
  const next: DoubleSlitRunState = { ...state, source };
  if (source === 'wave' || state.slits === 1) {
    next.detector = 'coherent';
  }
  return next;
}

export function selectSlits(
  state: DoubleSlitRunState,
  slits: SlitCount,
): DoubleSlitRunState {
  if (state.slits === slits) return state;
  if (slits === 1 || sourceRegimeOf(state) === 'wave') {
    return { ...state, slits, detector: 'coherent' };
  }
  return { ...state, slits };
}

export function selectDetector(
  state: DoubleSlitRunState,
  detector: DetectorState,
): DoubleSlitRunState {
  if (state.detector === detector) return state;
  if (detector === 'decoupled' && (state.slits === 1 || sourceRegimeOf(state) === 'wave')) {
    return state;
  }
  return { ...state, detector };
}

export function toggleDetector(state: DoubleSlitRunState): DoubleSlitRunState {
  if (state.slits === 1 || sourceRegimeOf(state) === 'wave') return state;
  return {
    ...state,
    detector: state.detector === 'coherent' ? 'decoupled' : 'coherent',
  };
}

/** D = 0 (coherent / unobserved) or D = 1 (measured / observed). */
export function detectorValue(state: DoubleSlitRunState): 0 | 1 {
  if (sourceRegimeOf(state) === 'wave') return 0;
  return state.slits > 1 && state.detector === 'decoupled' ? 1 : 0;
}

/** Physical which-way detector hardware is active only for D = 1. */
export function detectorIsActive(state: DoubleSlitRunState): boolean {
  return detectorValue(state) === 1;
}

/** Probability density selected by the current slit count and detector state. */
export function densityModelFor(state: DoubleSlitRunState): DensityModel {
  if (state.slits === 1) return 'single';
  if (sourceRegimeOf(state) === 'wave') return 'coherent';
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
    sourceRegimeOf(previous) === 'particle' &&
    sourceRegimeOf(next) === 'particle' &&
    previous.detector === 'coherent' &&
    next.detector === 'decoupled'
  ) {
    return next.slits === 3 ? THREE_SLIT_DECOHERENCE_MESSAGE : DECOHERENCE_MESSAGE;
  }
  return null;
}
