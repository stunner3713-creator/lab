import { PLANCK_CONSTANT } from './constants';

/**
 * Idealized 1D far-field electron diffraction model.
 *
 * All lengths passed to these functions must use the same unit. The UI converts
 * micrometres/picometres to SI before calling the model, then converts derived
 * lengths back for display.
 *
 * Approximations:
 * - scalar monochromatic de Broglie wave, paraxial Fraunhofer (far-field) limit
 * - one transverse screen coordinate y at distance L; sin(theta) = y / hypot(y, L)
 * - ideal infinitely thin barrier with rectangular slits of width a < d
 * - coherent double slit: P(y) ∝ sinc^2(beta) cos^2(Delta phi / 2)
 * - decohered double slit: schematic localized Gaussian envelopes behind each
 *   geometric slit projection y = ±d/2 (no cross term); this is a visualization
 *   of the incoherent sum P = |psi_1|^2 + |psi_2|^2, not the Fraunhofer limit
 * - no detector back-action dynamics, multiple scattering, or finite coherence
 *   length are modeled
 */
export interface DoubleSlitParams {
  /** Slit separation d. */
  slitDistance: number;
  /** Rectangular slit width a, with a < d. */
  slitWidth: number;
  /** de Broglie wavelength lambda. */
  wavelength: number;
  /** Distance L from the barrier to the detection screen. */
  screenDistance: number;
}

export type Slit = -1 | 1;
export type DensityModel = 'single' | 'coherent' | 'decoupled';

/** Fractional Gaussian sigma / d of each schematic decohered envelope. */
export const DECOUPLED_ENVELOPE_SIGMA_RATIO = 0.16;

function requirePositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number.`);
  }
}

function validateParams(params: DoubleSlitParams): void {
  requirePositive('slitDistance', params.slitDistance);
  requirePositive('slitWidth', params.slitWidth);
  requirePositive('wavelength', params.wavelength);
  requirePositive('screenDistance', params.screenDistance);
  if (params.slitWidth >= params.slitDistance) {
    throw new RangeError('slitWidth must be smaller than slitDistance.');
  }
}

/** de Broglie wavelength lambda = h / p. SI units in, metres out. */
export function deBroglieWavelength(momentum: number): number {
  requirePositive('momentum', momentum);
  return PLANCK_CONSTANT / momentum;
}

/** Normalized sinc(x) = sin(x) / x, continuous at x = 0. */
export function sinc(x: number): number {
  if (!Number.isFinite(x)) return 0;
  if (Math.abs(x) < 1e-8) return 1;
  return Math.sin(x) / x;
}

/** sinc^2(x) = (sin(x) / x)^2, peak 1 at x = 0. */
export function sincSquared(x: number): number {
  const value = sinc(x);
  return value * value;
}

/** Signed far-field emission angle from the optical axis (small-angle exact). */
export function screenAngle(screenY: number, screenDistance: number): number {
  requirePositive('screenDistance', screenDistance);
  return Math.atan2(screenY, screenDistance);
}

function sinThetaAtScreen(screenY: number, screenDistance: number): number {
  return screenY / Math.hypot(screenY, screenDistance);
}

/**
 * Single-slit diffraction factor:
 * I(y) ∝ sinc^2(beta), beta = pi a sin(theta) / lambda, peak 1 at y = 0.
 */
export function singleSlitIntensity(
  screenY: number,
  params: DoubleSlitParams,
): number {
  validateParams(params);
  const sinTheta = sinThetaAtScreen(screenY, params.screenDistance);
  const beta = (Math.PI * params.slitWidth * sinTheta) / params.wavelength;
  return sincSquared(beta);
}

/** Ideal two-slit phase difference Delta phi = 2 pi (r_1 - r_2) / lambda. */
export function interferencePhase(
  screenY: number,
  params: DoubleSlitParams,
): number {
  validateParams(params);
  const halfSeparation = params.slitDistance / 2;
  // Slit at y = -d/2 is labelled upper; at positive screen y it has the longer path.
  const rUpper = Math.hypot(params.screenDistance, screenY + halfSeparation);
  const rLower = Math.hypot(params.screenDistance, screenY - halfSeparation);
  return (2 * Math.PI * (rUpper - rLower)) / params.wavelength;
}

/**
 * Coherent two-slit probability density with a finite-width envelope:
 * P(y) ∝ sinc^2(beta) cos^2(Delta phi / 2), normalized to peak 1 at y = 0.
 * This is (P_1 + P_2 + 2 sqrt(P_1 P_2) cos(Delta phi)) / 2 for P_1 = P_2 = envelope.
 */
export function coherentIntensity(
  screenY: number,
  params: DoubleSlitParams,
): number {
  const envelope = singleSlitIntensity(screenY, params);
  const halfPhase = interferencePhase(screenY, params) / 2;
  const amplitude = Math.cos(halfPhase);
  return envelope * amplitude * amplitude;
}

/**
 * Schematic localized branch envelope for one slit after which-way decoherence.
 * Peak 1 at the slit's geometric projection y = slit * d / 2; sigma = 0.16 d.
 * A Gaussian keeps each decohered accumulation confined behind its own slit.
 */
export function localizedSlitIntensity(
  screenY: number,
  slitDistance: number,
  slit: Slit,
): number {
  requirePositive('slitDistance', slitDistance);
  const sigma = DECOUPLED_ENVELOPE_SIGMA_RATIO * slitDistance;
  const center = (slit * slitDistance) / 2;
  const z = (screenY - center) / sigma;
  return Math.exp(-0.5 * z * z);
}

/** Peak of 0.5 * (envelope_1 + envelope_2); the second tail is ~e^-19.5. */
const DECOUPLED_PEAK_NORMALIZATION = 0.5;

/**
 * Decohered double-slit density: (|psi_1(y)|^2 + |psi_2(y)|^2) / 2
 * with the interference term removed, normalized to peak 1. Two independent
 * envelopes sit behind the two slits; P(0) is strongly suppressed.
 */
export function decoupledIntensity(
  screenY: number,
  params: DoubleSlitParams,
): number {
  validateParams(params);
  const sum =
    0.5 *
    (localizedSlitIntensity(screenY, params.slitDistance, -1) +
      localizedSlitIntensity(screenY, params.slitDistance, 1));
  return sum / DECOUPLED_PEAK_NORMALIZATION;
}

/** Dispatch a probability density normalized to peak 1 for the chosen model. */
export function densityAt(
  screenY: number,
  params: DoubleSlitParams,
  model: DensityModel,
): number {
  if (model === 'single') return singleSlitIntensity(screenY, params);
  if (model === 'coherent') return coherentIntensity(screenY, params);
  return decoupledIntensity(screenY, params);
}

/** Fringe spacing on the screen: Delta y = L lambda / d (small-angle limit). */
export function fringeSpacing(
  screenDistance: number,
  wavelength: number,
  slitDistance: number,
): number {
  requirePositive('screenDistance', screenDistance);
  requirePositive('wavelength', wavelength);
  requirePositive('slitDistance', slitDistance);
  return (screenDistance * wavelength) / slitDistance;
}

/** Screen position of a small-angle interference maximum of order m. */
export function fringePosition(
  order: number,
  screenDistance: number,
  wavelength: number,
  slitDistance: number,
): number {
  return order * fringeSpacing(screenDistance, wavelength, slitDistance);
}

/**
 * Number of interference maxima inside [-halfHeight, halfHeight], counting the
 * central m = 0 maximum. Uses the small-angle spacing L lambda / d.
 */
export function visibleFringeCount(
  halfHeight: number,
  screenDistance: number,
  wavelength: number,
  slitDistance: number,
): number {
  requirePositive('halfHeight', halfHeight);
  const spacing = fringeSpacing(screenDistance, wavelength, slitDistance);
  const order = Math.floor(halfHeight / spacing);
  return 2 * order + 1;
}

/** Normalized CDF-free integral of a density over [-halfHeight, halfHeight]. */
export function screenDensityIntegral(
  model: DensityModel,
  halfHeight: number,
  params: DoubleSlitParams,
  steps = 512,
): number {
  requirePositive('halfHeight', halfHeight);
  validateParams(params);
  const n = Math.max(2, Math.floor(steps));
  const h = (2 * halfHeight) / n;
  let sum = densityAt(-halfHeight, params, model);
  for (let i = 1; i < n; i += 1) {
    const y = -halfHeight + i * h;
    sum += densityAt(y, params, model) * (i % 2 === 0 ? 2 : 4);
  }
  sum += densityAt(halfHeight, params, model);
  return (sum * h) / 3;
}

function uniform(rng: () => number): number {
  const value = rng();
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(Math.max(value, 0), 1 - Number.EPSILON);
}

/**
 * Draw one localized detector impact from the supplied normalized density
 * restricted to [-halfWidth, halfWidth]. Because each density peaks at 1,
 * rejection has acceptance probability >= 1/2 on the truncated interval.
 */
export function sampleScreenPosition(
  rng: () => number,
  halfWidth: number,
  params: DoubleSlitParams,
  model: DensityModel,
): number {
  requirePositive('halfWidth', halfWidth);
  validateParams(params);
  for (let attempt = 0; attempt < 20_000; attempt += 1) {
    const y = (uniform(rng) * 2 - 1) * halfWidth;
    if (uniform(rng) * 1.05 <= densityAt(y, params, model)) return y;
  }
  return (uniform(rng) * 2 - 1) * halfWidth;
}

/** Sample a localized impact from one chosen slit's decohered envelope. */
export function sampleLocalizedSlitPosition(
  rng: () => number,
  halfWidth: number,
  slitDistance: number,
  slit: Slit,
): number {
  requirePositive('halfWidth', halfWidth);
  requirePositive('slitDistance', slitDistance);
  for (let attempt = 0; attempt < 20_000; attempt += 1) {
    const y = (uniform(rng) * 2 - 1) * halfWidth;
    if (uniform(rng) <= localizedSlitIntensity(y, slitDistance, slit)) return y;
  }
  return (slit * slitDistance) / 2;
}
