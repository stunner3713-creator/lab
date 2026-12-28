/**
 * Pure run state for the black hole information instrument.
 *
 * Canonical URL query parameters:
 * - progress: evaporation progress in percent, 0.1% grid 0..100
 * - model: 'hawking' (information lost) or 'unitary' (Page curve)
 * - tilt: camera inclination above the disk plane in degrees, 0..90
 *
 * Legacy aliases (tau, evap, fraction, mode, angle) normalize to this form.
 */
import type { InformationModel } from '../physics/black-hole-information';

export type { InformationModel };

export interface BlackHoleInformationRunState {
  /** Evaporation progress tau in percent on a 0.1% grid, 0..100. */
  progress: number;
  model: InformationModel;
  /** Camera tilt above the disk plane in degrees, integer 0..90. */
  tilt: number;
}

export const BLACK_HOLE_INFORMATION_LIMITS = Object.freeze({
  progress: Object.freeze({ min: 0, max: 100, step: 0.1, default: 0 }),
  tilt: Object.freeze({ min: 0, max: 90, step: 1, default: 18 }),
});

export const DEFAULT_RUN_STATE: Readonly<BlackHoleInformationRunState> =
  Object.freeze({
    progress: BLACK_HOLE_INFORMATION_LIMITS.progress.default,
    model: 'hawking',
    tilt: BLACK_HOLE_INFORMATION_LIMITS.tilt.default,
  });

function snap(value: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  const stepped = min + Math.round((clamped - min) / step) * step;
  const bounded = Math.min(max, Math.max(min, stepped));
  const decimals = Math.max(0, Math.ceil(-Math.log10(step)));
  return Number(bounded.toFixed(decimals));
}

/** Clamp and quantize evaporation progress onto the 0.1% 0..100 grid. */
export function normalizeProgress(
  value: unknown,
  fallback: number = DEFAULT_RUN_STATE.progress,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return snap(
    value,
    BLACK_HOLE_INFORMATION_LIMITS.progress.min,
    BLACK_HOLE_INFORMATION_LIMITS.progress.max,
    BLACK_HOLE_INFORMATION_LIMITS.progress.step,
  );
}

/** Clamp and round camera tilt onto the integer 0..90 degree grid. */
export function normalizeTilt(
  value: unknown,
  fallback: number = DEFAULT_RUN_STATE.tilt,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return snap(
    value,
    BLACK_HOLE_INFORMATION_LIMITS.tilt.min,
    BLACK_HOLE_INFORMATION_LIMITS.tilt.max,
    BLACK_HOLE_INFORMATION_LIMITS.tilt.step,
  );
}

export function normalizeModel(
  value: unknown,
  fallback: InformationModel = DEFAULT_RUN_STATE.model,
): InformationModel {
  return value === 'hawking' || value === 'unitary' ? value : fallback;
}

/** Parse a canonical progress value in percent (optional trailing "%"). */
export function parseProgress(
  raw: string | null | undefined,
  fallback: number = DEFAULT_RUN_STATE.progress,
): number {
  if (raw == null || raw.trim() === '') return fallback;
  const trimmed = raw.trim();
  const numeric = Number(trimmed.endsWith('%') ? trimmed.slice(0, -1) : trimmed);
  if (!Number.isFinite(numeric)) return fallback;
  return normalizeProgress(numeric, fallback);
}

/** Parse a legacy progress fraction in 0..1 and return percent. */
export function parseProgressFraction(
  raw: string | null | undefined,
  fallback: number = DEFAULT_RUN_STATE.progress,
): number {
  if (raw == null || raw.trim() === '') return fallback;
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) return parseProgress(trimmed, fallback);
  const numeric = Number(trimmed);
  if (!Number.isFinite(numeric)) return fallback;
  return normalizeProgress(numeric * 100, fallback);
}

/** Parse a tilt in degrees. */
export function parseTilt(
  raw: string | null | undefined,
  fallback: number = DEFAULT_RUN_STATE.tilt,
): number {
  if (raw == null || raw.trim() === '') return fallback;
  const trimmed = raw.trim();
  const numeric = Number(
    trimmed.endsWith('°') || trimmed.toLowerCase().endsWith('deg')
      ? trimmed.replace(/(°|deg)$/i, '')
      : trimmed,
  );
  if (!Number.isFinite(numeric)) return fallback;
  return normalizeTilt(numeric, fallback);
}

/** Tolerant parser for the model selector and its common aliases. */
export function parseModel(
  raw: string | null | undefined,
  fallback: InformationModel = DEFAULT_RUN_STATE.model,
): InformationModel {
  if (raw == null) return fallback;
  const value = raw.trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (
    value === 'unitary' ||
    value === 'page' ||
    value === 'page-curve' ||
    value === 'island' ||
    value === 'islands'
  ) {
    return 'unitary';
  }
  if (
    value === 'hawking' ||
    value === 'thermal' ||
    value === 'semiclassical' ||
    value === 'information-lost'
  ) {
    return 'hawking';
  }
  return fallback;
}

export function normalizeRunState(
  state: Partial<BlackHoleInformationRunState>,
): BlackHoleInformationRunState {
  return {
    progress: normalizeProgress(state.progress),
    model: normalizeModel(state.model),
    tilt: normalizeTilt(state.tilt),
  };
}

export function runStateEquals(
  a: BlackHoleInformationRunState,
  b: BlackHoleInformationRunState,
): boolean {
  return (
    a.progress === b.progress && a.model === b.model && a.tilt === b.tilt
  );
}

export function selectProgress(
  state: BlackHoleInformationRunState,
  progress: number,
): BlackHoleInformationRunState {
  const next = normalizeProgress(progress, state.progress);
  return next === state.progress ? state : { ...state, progress: next };
}

export function selectModel(
  state: BlackHoleInformationRunState,
  model: InformationModel,
): BlackHoleInformationRunState {
  const next = normalizeModel(model, state.model);
  return next === state.model ? state : { ...state, model: next };
}

export function toggleModel(
  state: BlackHoleInformationRunState,
): BlackHoleInformationRunState {
  return { ...state, model: state.model === 'hawking' ? 'unitary' : 'hawking' };
}

export function selectTilt(
  state: BlackHoleInformationRunState,
  tilt: number,
): BlackHoleInformationRunState {
  const next = normalizeTilt(tilt, state.tilt);
  return next === state.tilt ? state : { ...state, tilt: next };
}

/**
 * Reset the observable experiment state (progress and camera inclination)
 * while keeping the selected evaporation model. The renderer resets orbit
 * azimuth, zoom, and emitted quanta on the same reset token.
 */
export function resetRunState(
  state: BlackHoleInformationRunState,
): BlackHoleInformationRunState {
  return {
    progress: BLACK_HOLE_INFORMATION_LIMITS.progress.default,
    model: state.model,
    tilt: BLACK_HOLE_INFORMATION_LIMITS.tilt.default,
  };
}

export function runStateToQuery(state: BlackHoleInformationRunState): {
  progress: string;
  model: InformationModel;
  tilt: string;
} {
  const canonical = normalizeRunState(state);
  return {
    progress: String(canonical.progress),
    model: canonical.model,
    tilt: String(canonical.tilt),
  };
}

export interface SearchParamsLike {
  get(name: string): string | null;
}

/**
 * Parse URL search params. Accepts canonical progress/model/tilt plus legacy
 * aliases (tau, evap, fraction for progress; mode for model; angle for tilt).
 */
export function parseRunStateQuery(
  search: SearchParamsLike,
): BlackHoleInformationRunState {
  const canonicalProgress = search.get('progress');
  const legacyProgress = search.get('tau') ?? search.get('evap') ?? search.get('fraction');
  const progress =
    canonicalProgress != null && canonicalProgress.trim() !== ''
      ? parseProgress(canonicalProgress)
      : parseProgressFraction(legacyProgress);
  return normalizeRunState({
    progress,
    model: parseModel(search.get('model') ?? search.get('mode')),
    tilt: parseTilt(search.get('tilt') ?? search.get('angle')),
  });
}

/** Formula visibility keys shared with build-time KaTeX rendering. */
export function formulaStateFor(
  state: BlackHoleInformationRunState,
): Record<string, string> {
  return { model: state.model };
}

export const LEGACY_QUERY_PARAMS = [
  'tau',
  'evap',
  'fraction',
  'mode',
  'angle',
] as const;
