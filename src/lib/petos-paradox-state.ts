/**
 * Pure run state for the Peto's paradox instrument.
 *
 * Canonical URL query parameters:
 * - species: mouse | human | elephant | whale
 * - tp53: TP53 copy number, integer 1..20
 * - rate: mutation-rate multiplier relative to the species baseline,
 *   0.25..4.00 (step 0.05)
 *
 * Selecting a species preset resets TP53 copies to that species' biological
 * preset (1 for mouse, human and blue whale; 20 for elephant) and the mutation
 * multiplier to 1.00. Invalid or legacy values normalize to canonical form.
 */
import {
  SPECIES_ORDER,
  isSpeciesId,
  speciesPreset,
  type SpeciesId,
} from '../physics/petos-paradox';

export type { SpeciesId };

export interface PetosParadoxRunState {
  species: SpeciesId;
  /** TP53 copies in the haploid genome (1..20). */
  copies: number;
  /** Multiplier on the species' baseline per-stage mutation rate. */
  rate: number;
}

export const PETOS_PARADOX_LIMITS = Object.freeze({
  copies: Object.freeze({ min: 1, max: 20, step: 1 }),
  rate: Object.freeze({ min: 0.25, max: 4, step: 0.05, default: 1 }),
});

export const DEFAULT_SPECIES: SpeciesId = 'elephant';

export const DEFAULT_RUN_STATE: Readonly<PetosParadoxRunState> = Object.freeze({
  species: DEFAULT_SPECIES,
  copies: speciesPreset(DEFAULT_SPECIES).tp53Copies,
  rate: PETOS_PARADOX_LIMITS.rate.default,
});

function roundToStep(value: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  const stepped = min + Math.round((clamped - min) / step) * step;
  const bounded = Math.min(max, Math.max(min, stepped));
  const decimals = Math.max(0, Math.ceil(-Math.log10(step)));
  return Number(bounded.toFixed(decimals));
}

export function normalizeSpecies(
  value: unknown,
  fallback: SpeciesId = DEFAULT_SPECIES,
): SpeciesId {
  return isSpeciesId(value) ? value : fallback;
}

/** Clamp and round TP53 copies onto the integer 1..20 grid. */
export function normalizeCopies(
  value: unknown,
  fallback: number = DEFAULT_RUN_STATE.copies,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.round(
    roundToStep(
      value,
      PETOS_PARADOX_LIMITS.copies.min,
      PETOS_PARADOX_LIMITS.copies.max,
      PETOS_PARADOX_LIMITS.copies.step,
    ),
  );
}

/** Clamp and quantize the mutation-rate multiplier onto 0.25..4.00 step 0.05. */
export function normalizeRate(
  value: unknown,
  fallback: number = PETOS_PARADOX_LIMITS.rate.default,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return roundToStep(
    value,
    PETOS_PARADOX_LIMITS.rate.min,
    PETOS_PARADOX_LIMITS.rate.max,
    PETOS_PARADOX_LIMITS.rate.step,
  );
}

/** Tolerant URL parser for the species preset. */
export function parseSpecies(
  raw: string | null | undefined,
  fallback: SpeciesId = DEFAULT_SPECIES,
): SpeciesId {
  if (raw == null) return fallback;
  const value = raw.trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (value === 'blue-whale' || value === 'bluewhale' || value === 'great-whale') {
    return 'whale';
  }
  if (value === 'mus' || value === 'mouse') return 'mouse';
  if (value === 'homo-sapiens') return 'human';
  if (value === 'loxodonta' || value === 'african-elephant') return 'elephant';
  return isSpeciesId(value) ? value : fallback;
}

/** Tolerant URL parser for TP53 copies (accepts an optional "x" suffix). */
export function parseCopies(
  raw: string | null | undefined,
  fallback: number = DEFAULT_RUN_STATE.copies,
): number {
  if (raw == null || raw.trim() === '') return fallback;
  const trimmed = raw
    .trim()
    .toLowerCase()
    .replace(/\s*cop(?:y|ies)$/, '')
    .replace(/\s*x$/, '')
    .trim();
  if (trimmed === '') return fallback;
  const numeric = Number(trimmed);
  if (!Number.isFinite(numeric)) return fallback;
  return normalizeCopies(numeric, fallback);
}

/** Tolerant URL parser for the mutation-rate multiplier. */
export function parseRate(
  raw: string | null | undefined,
  fallback: number = PETOS_PARADOX_LIMITS.rate.default,
): number {
  if (raw == null || raw.trim() === '') return fallback;
  let trimmed = raw.trim().toLowerCase();
  if (trimmed.endsWith('%')) {
    const percent = Number(trimmed.slice(0, -1));
    return Number.isFinite(percent) ? normalizeRate(percent / 100, fallback) : fallback;
  }
  trimmed = trimmed.replace(/[x×]$/, '');
  const numeric = Number(trimmed);
  if (!Number.isFinite(numeric)) return fallback;
  return normalizeRate(numeric, fallback);
}

/**
 * Normalize a partial state. Missing copies fall back to the selected species'
 * preset copy number; missing rate falls back to 1.00.
 */
export function normalizeRunState(
  state: Partial<PetosParadoxRunState>,
): PetosParadoxRunState {
  const species = normalizeSpecies(state.species);
  const preset = speciesPreset(species);
  return {
    species,
    copies: normalizeCopies(state.copies, preset.tp53Copies),
    rate: normalizeRate(state.rate),
  };
}

export function runStateEquals(
  a: PetosParadoxRunState,
  b: PetosParadoxRunState,
): boolean {
  return a.species === b.species && a.copies === b.copies && a.rate === b.rate;
}

/**
 * Select a species preset: resets copies to the species preset and the
 * mutation multiplier to 1.00. Re-selecting the active species is a no-op.
 */
export function selectSpecies(
  state: PetosParadoxRunState,
  species: SpeciesId,
): PetosParadoxRunState {
  if (species === state.species || !isSpeciesId(species)) return state;
  const preset = speciesPreset(species);
  return {
    species,
    copies: preset.tp53Copies,
    rate: PETOS_PARADOX_LIMITS.rate.default,
  };
}

export function selectCopies(
  state: PetosParadoxRunState,
  copies: number,
): PetosParadoxRunState {
  const next = normalizeCopies(copies, state.copies);
  return next === state.copies ? state : { ...state, copies: next };
}

export function selectRate(
  state: PetosParadoxRunState,
  rate: number,
): PetosParadoxRunState {
  const next = normalizeRate(rate, state.rate);
  return next === state.rate ? state : { ...state, rate: next };
}

export function runStateToQuery(state: PetosParadoxRunState): {
  species: SpeciesId;
  tp53: string;
  rate: string;
} {
  const canonical = normalizeRunState(state);
  return {
    species: canonical.species,
    tp53: String(canonical.copies),
    rate: canonical.rate.toFixed(2),
  };
}

export interface SearchParamsLike {
  get(name: string): string | null;
}

/**
 * Parse URL search params. Accepts canonical species/tp53/rate plus legacy
 * aliases (animal, copies/p53, mutation/mu/m).
 */
export function parseRunStateQuery(
  search: SearchParamsLike,
): PetosParadoxRunState {
  const species = parseSpecies(
    search.get('species') ?? search.get('animal'),
  );
  const preset = speciesPreset(species);
  return normalizeRunState({
    species,
    copies: parseCopies(
      search.get('tp53') ?? search.get('copies') ?? search.get('p53'),
      preset.tp53Copies,
    ),
    rate: parseRate(
      search.get('rate') ?? search.get('mutation') ?? search.get('mu') ?? search.get('m'),
    ),
  });
}

/** Formula visibility keys shared with build-time KaTeX rendering. */
export function formulaStateFor(
  state: PetosParadoxRunState,
): Record<string, string> {
  return {
    copies: state.copies === 1 ? 'single' : 'multi',
  };
}

export const LEGACY_QUERY_PARAMS = [
  'animal',
  'copies',
  'p53',
  'mutation',
  'mu',
  'm',
] as const;

export { SPECIES_ORDER };
