/**
 * Peto's paradox: multistage carcinogenesis across body size and lifespan.
 *
 * Core law (Armitage-Doll multistage model):
 *
 *   P(cancer) = 1 - exp(-k * N * t^d)
 *
 * where N is the number of cells at risk, t is the lifespan in years, d is the
 * number of rate-limiting stages, and k is the effective per-cell hazard
 * constant. We fix d = 5 (five rate-limiting events) and write
 *
 *   k(c, mu) = k0 * s(c) * mu^d,
 *   s(c) = exp(-alpha * (c - 1)),
 *
 * where c is the TP53 copy number (1..20), s(c) is the TP53 mitigation factor
 * on the hazard, and mu is the effective per-stage mutation-rate multiplier
 * relative to the human reference (mu = 1 for humans). Because d stages are
 * required, changing the per-stage rate by mu scales the hazard by mu^d.
 *
 * The human reference is calibrated to a 20% lifetime cancer risk at
 * N = 3.7e13 cells, t = 70 years, c = 1, mu = 1 (within the 11-25% human
 * lifetime cancer mortality range reported by Abegglen et al. 2015).
 *
 * All functions here are pure TypeScript with no DOM or UI dependencies.
 */

export type SpeciesId = 'mouse' | 'human' | 'elephant' | 'whale';

export interface SpeciesPreset {
  id: SpeciesId;
  /** Full display label. */
  label: string;
  /** Short single-line label for compact controls. */
  shortLabel: string;
  /** Uppercase label drawn on the log-log benchmark. */
  plotLabel: string;
  /** Approximate adult body mass in kilograms. */
  massKg: number;
  /** Approximate total cells in the body (mass scaled at ~5.3e8 cells/g). */
  cells: number;
  /** Representative lifespan in years used in the scaling law. */
  lifespanYears: number;
  /** TP53 copies in the haploid genome (1 in humans, 20 in elephants). */
  tp53Copies: number;
  /**
   * Effective per-stage mutation-rate multiplier relative to the human
   * reference (mu = 1). Mouse = fitted effective value (rapid turnover and
   * short lifespan), elephant = 1 (protection is carried by TP53 copies),
   * blue whale = 0.10 (fitted low effective rate representing enhanced DNA
   * repair; whales show no canonical TP53 copy expansion).
   */
  mutationRate: number;
}

/** Number of rate-limiting stages in the Armitage-Doll model. */
export const ARMITAGE_DOLL_STAGES = 5;

/** Per-extra-copy hazard attenuation alpha in s(c) = exp(-alpha * (c - 1)). */
export const TP53_MITIGATION_ALPHA = 0.25;

/** Human calibration anchor: 20% lifetime risk at 3.7e13 cells over 70 years. */
export const HUMAN_REFERENCE = Object.freeze({
  cells: 3.7e13,
  lifespanYears: 70,
  risk: 0.2,
});

/**
 * Baseline hazard constant k0 calibrated so that the human reference state
 * (c = 1, mu = 1) has lifetime risk 0.20.
 */
export const BASELINE_K =
  -Math.log(1 - HUMAN_REFERENCE.risk) /
  (HUMAN_REFERENCE.cells * HUMAN_REFERENCE.lifespanYears ** ARMITAGE_DOLL_STAGES);

export const PETOS_SPECIES: readonly SpeciesPreset[] = Object.freeze([
  Object.freeze({
    id: 'mouse',
    label: 'Mouse',
    shortLabel: 'Mouse',
    plotLabel: 'MOUSE',
    massKg: 0.02,
    cells: 1.1e10,
    lifespanYears: 2.5,
    tp53Copies: 1,
    mutationRate: 180,
  }),
  Object.freeze({
    id: 'human',
    label: 'Human',
    shortLabel: 'Human',
    plotLabel: 'HUMAN',
    massKg: 70,
    cells: 3.7e13,
    lifespanYears: 70,
    tp53Copies: 1,
    mutationRate: 1,
  }),
  Object.freeze({
    id: 'elephant',
    label: 'Elephant',
    shortLabel: 'Elephant',
    plotLabel: 'ELEPHANT',
    massKg: 4000,
    cells: 2.1e15,
    lifespanYears: 60,
    tp53Copies: 20,
    mutationRate: 1,
  }),
  Object.freeze({
    id: 'whale',
    label: 'Blue whale',
    shortLabel: 'Whale',
    plotLabel: 'WHALE',
    massKg: 150000,
    cells: 7.9e16,
    lifespanYears: 80,
    tp53Copies: 1,
    mutationRate: 0.1,
  }),
]);

export const SPECIES_ORDER: readonly SpeciesId[] = Object.freeze(
  PETOS_SPECIES.map((species) => species.id),
);

const SPECIES_BY_ID: Record<SpeciesId, SpeciesPreset> = Object.freeze(
  Object.fromEntries(
    PETOS_SPECIES.map((species) => [species.id, species]),
  ) as Record<SpeciesId, SpeciesPreset>,
);

export function isSpeciesId(value: unknown): value is SpeciesId {
  return typeof value === 'string' && value in SPECIES_BY_ID;
}

export function speciesPreset(id: SpeciesId): SpeciesPreset {
  return SPECIES_BY_ID[id];
}

function requireCopies(copies: number): void {
  if (!Number.isFinite(copies) || copies < 1) {
    throw new RangeError('TP53 copy number must be finite and >= 1.');
  }
}

function requireStages(stages: number): void {
  if (!Number.isInteger(stages) || stages < 1) {
    throw new RangeError('The number of stages must be a positive integer.');
  }
}

function requirePositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number.`);
  }
}

function requireMutationMultiplier(multiplier: number): void {
  if (!Number.isFinite(multiplier) || multiplier < 0) {
    throw new RangeError(
      'The mutation-rate multiplier must be finite and >= 0.',
    );
  }
}

/**
 * TP53 mitigation factor s(c) = exp(-alpha * (c - 1)).
 * s(1) = 1 (single copy, no extra protection); each additional copy scales
 * the effective multistage hazard by exp(-0.25) ~= 0.7788, so 20 copies give
 * s(20) = exp(-4.75) ~= 0.00865 (~116x lower hazard).
 */
export function tp53MitigationFactor(copies: number): number {
  requireCopies(copies);
  return Math.exp(-TP53_MITIGATION_ALPHA * (copies - 1));
}

/**
 * Effective hazard constant k = k0 * s(c) * mu^d for a tissue with the given
 * TP53 copy number and per-stage mutation-rate multiplier mu.
 */
export function effectiveHazardK(
  copies: number,
  mutationMultiplier: number,
): number {
  requireCopies(copies);
  requireMutationMultiplier(mutationMultiplier);
  return (
    BASELINE_K *
    tp53MitigationFactor(copies) *
    mutationMultiplier ** ARMITAGE_DOLL_STAGES
  );
}

/**
 * Armitage-Doll lifetime probability:
 *   P = 1 - exp(-k * N * t^d)
 * for k >= 0, cells N > 0, lifespan t > 0, and a positive integer stage count.
 */
export function armitageDollProbability(
  k: number,
  cells: number,
  lifespanYears: number,
  stages: number = ARMITAGE_DOLL_STAGES,
): number {
  if (!Number.isFinite(k) || k < 0) {
    throw new RangeError('k must be finite and >= 0.');
  }
  requirePositive(cells, 'cells');
  requirePositive(lifespanYears, 'lifespanYears');
  requireStages(stages);
  const hazard = k * cells * lifespanYears ** stages;
  if (hazard === 0) return 0;
  // Avoid exp underflow noise for very large hazards: the limit is 1.
  if (hazard > 700) return 1;
  // -expm1(-hazard) keeps full relative precision for tiny probabilities.
  return -Math.expm1(-hazard);
}

/** Lifetime cancer probability for an explicit species-like parameter set. */
export function cancerRisk(
  cells: number,
  lifespanYears: number,
  copies: number,
  mutationMultiplier: number,
): number {
  return armitageDollProbability(
    effectiveHazardK(copies, mutationMultiplier),
    cells,
    lifespanYears,
  );
}

/** Naive benchmark: one TP53 copy and human-reference mutation rate (mu = 1). */
export function naiveRisk(species: SpeciesPreset): number {
  return cancerRisk(species.cells, species.lifespanYears, 1, 1);
}

/** Modeled lifetime risk at a species preset (its TP53 copies and rate). */
export function presetObservedRisk(species: SpeciesPreset): number {
  return cancerRisk(
    species.cells,
    species.lifespanYears,
    species.tp53Copies,
    species.mutationRate,
  );
}

/**
 * Modeled lifetime risk for a species under live controls:
 * TP53 copies `copies` and the species baseline rate scaled by `rateSlider`.
 */
export function observedRisk(
  species: SpeciesPreset,
  copies: number,
  rateSlider: number,
): number {
  requirePositive(rateSlider, 'rateSlider');
  return cancerRisk(
    species.cells,
    species.lifespanYears,
    copies,
    species.mutationRate * rateSlider,
  );
}

/**
 * Hazard of the live configuration relative to the naive benchmark
 * (1 copy, mu = 1): s(c) * (mu_species * rateSlider)^d.
 */
export function hazardRatioVsNaive(
  species: SpeciesPreset,
  copies: number,
  rateSlider: number,
): number {
  requirePositive(rateSlider, 'rateSlider');
  return (
    tp53MitigationFactor(copies) *
    (species.mutationRate * rateSlider) ** ARMITAGE_DOLL_STAGES
  );
}

/**
 * Probability that a damaged cell is cleared by p53-dependent apoptosis in one
 * surveillance cycle in the schematic tissue grid:
 *
 *   p_clear(c) = c / (c + 4)
 *
 * p_clear(1) = 0.20 and p_clear(20) = 0.833; monotone in copy number.
 */
export function apoptosisProbability(copies: number): number {
  requireCopies(copies);
  return copies / (copies + 4);
}

/**
 * Per-cell probability of a spontaneous DNA hit per grid cycle. This is a
 * deliberately compressed visual rate: p = 1 - exp(-0.012 * sqrt(mu)) so all
 * four species remain visible in one lattice. Quantitative risk readouts use
 * the uncompressed Armitage-Doll law.
 */
export function visualHitProbability(mutationMultiplier: number): number {
  requireMutationMultiplier(mutationMultiplier);
  return 1 - Math.exp(-0.012 * Math.sqrt(mutationMultiplier));
}
