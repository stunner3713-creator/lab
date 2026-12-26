/**
 * Pure run state for the twin paradox spacetime instrument.
 *
 * Canonical URL query parameters:
 * - v: speed as a fraction of c, 0.00 to 0.99 (step 0.01)
 * - L: one-way distance in light-years, 1 to 10 (step 1)
 * - signals: 1 (show one-year light-signal pulses) or 0 (hide)
 *
 * Invalid or legacy values are normalized to the canonical range.
 */
export interface TwinParadoxRunState {
  /** Speed beta = v/c in [0, 0.99]. */
  v: number;
  /** One-way distance L in light-years. */
  L: number;
  /** Draw one-pulse-per-proper-year light signals. */
  signals: boolean;
}

export const TWIN_PARADOX_LIMITS = Object.freeze({
  v: Object.freeze({ min: 0, max: 0.99, step: 0.01, default: 0.8 }),
  L: Object.freeze({ min: 1, max: 10, step: 1, default: 6 }),
});

export const DEFAULT_RUN_STATE: Readonly<TwinParadoxRunState> = Object.freeze({
  v: TWIN_PARADOX_LIMITS.v.default,
  L: TWIN_PARADOX_LIMITS.L.default,
  signals: true,
});

function roundToStep(value: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  const stepped = min + Math.round((clamped - min) / step) * step;
  const bounded = Math.min(max, Math.max(min, stepped));
  const decimals = Math.max(0, Math.ceil(-Math.log10(step)));
  return Number(bounded.toFixed(decimals));
}

/** Clamp and quantize speed to the canonical 0..0.99 step 0.01 grid. */
export function normalizeSpeed(
  value: unknown,
  fallback: number = TWIN_PARADOX_LIMITS.v.default,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return roundToStep(
    value,
    TWIN_PARADOX_LIMITS.v.min,
    TWIN_PARADOX_LIMITS.v.max,
    TWIN_PARADOX_LIMITS.v.step,
  );
}

/** Clamp and quantize distance to the canonical 1..10 integer ly grid. */
export function normalizeDistance(
  value: unknown,
  fallback: number = TWIN_PARADOX_LIMITS.L.default,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return roundToStep(
    value,
    TWIN_PARADOX_LIMITS.L.min,
    TWIN_PARADOX_LIMITS.L.max,
    TWIN_PARADOX_LIMITS.L.step,
  );
}

/** Tolerant URL parser for v/c; accepts an optional trailing percent sign. */
export function parseSpeed(raw: string | null | undefined): number {
  if (raw == null || raw.trim() === '') return TWIN_PARADOX_LIMITS.v.default;
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) {
    const percent = Number(trimmed.slice(0, -1));
    if (Number.isFinite(percent)) return normalizeSpeed(percent / 100);
    return TWIN_PARADOX_LIMITS.v.default;
  }
  const numeric = Number(trimmed);
  if (!Number.isFinite(numeric)) return TWIN_PARADOX_LIMITS.v.default;
  return normalizeSpeed(numeric);
}

/** Tolerant URL parser for L in light-years. */
export function parseDistance(raw: string | null | undefined): number {
  if (raw == null || raw.trim() === '') return TWIN_PARADOX_LIMITS.L.default;
  const numeric = Number(raw.trim());
  if (!Number.isFinite(numeric)) return TWIN_PARADOX_LIMITS.L.default;
  return normalizeDistance(numeric);
}

/** Tolerant URL parser for the signal-pulse toggle. */
export function parseSignals(raw: string | null | undefined): boolean {
  if (raw == null || raw.trim() === '') return DEFAULT_RUN_STATE.signals;
  const value = raw.trim().toLowerCase();
  if (value === '1' || value === 'true' || value === 'on' || value === 'show') {
    return true;
  }
  if (value === '0' || value === 'false' || value === 'off' || value === 'hide') {
    return false;
  }
  return DEFAULT_RUN_STATE.signals;
}

export function normalizeRunState(
  state: Partial<TwinParadoxRunState>,
): TwinParadoxRunState {
  return {
    v: normalizeSpeed(state.v),
    L: normalizeDistance(state.L),
    signals:
      typeof state.signals === 'boolean'
        ? state.signals
        : DEFAULT_RUN_STATE.signals,
  };
}

export function runStateEquals(
  a: TwinParadoxRunState,
  b: TwinParadoxRunState,
): boolean {
  return a.v === b.v && a.L === b.L && a.signals === b.signals;
}

export function selectSpeed(
  state: TwinParadoxRunState,
  v: number,
): TwinParadoxRunState {
  const next = normalizeSpeed(v, state.v);
  return next === state.v ? state : { ...state, v: next };
}

export function selectDistance(
  state: TwinParadoxRunState,
  L: number,
): TwinParadoxRunState {
  const next = normalizeDistance(L, state.L);
  return next === state.L ? state : { ...state, L: next };
}

export function selectSignals(
  state: TwinParadoxRunState,
  signals: boolean,
): TwinParadoxRunState {
  return signals === state.signals ? state : { ...state, signals };
}

export function toggleSignals(state: TwinParadoxRunState): TwinParadoxRunState {
  return { ...state, signals: !state.signals };
}

export function runStateToQuery(state: TwinParadoxRunState): {
  v: string;
  L: string;
  signals: '1' | '0';
} {
  const canonical = normalizeRunState(state);
  return {
    v: String(canonical.v),
    L: String(canonical.L),
    signals: canonical.signals ? '1' : '0',
  };
}

export interface SearchParamsLike {
  get(name: string): string | null;
}

/**
 * Parse URL search params. Accepts canonical v/L/signals plus common legacy
 * aliases (speed/beta, distance/d, pulses/show-signals).
 */
export function parseRunStateQuery(
  search: SearchParamsLike,
): TwinParadoxRunState {
  return normalizeRunState({
    v: parseSpeed(
      search.get('v') ?? search.get('speed') ?? search.get('beta'),
    ),
    L: parseDistance(search.get('L') ?? search.get('distance') ?? search.get('d')),
    signals: parseSignals(
      search.get('signals') ?? search.get('pulses') ?? search.get('show-signals'),
    ),
  });
}

/** Formula visibility keys shared with build-time KaTeX rendering. */
export function formulaStateFor(
  state: TwinParadoxRunState,
): Record<string, string> {
  return {
    signals: state.signals ? 'on' : 'off',
    trip: state.v > 0 ? 'yes' : 'no',
  };
}

export const LEGACY_QUERY_PARAMS = [
  'speed',
  'beta',
  'distance',
  'd',
  'pulses',
  'show-signals',
] as const;
