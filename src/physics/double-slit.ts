import { PLANCK_CONSTANT } from './constants';

/**
 * Idealized 1D far-field electron diffraction model for N equally spaced slits.
 *
 * All lengths passed to these functions must use the same unit. The UI converts
 * micrometres/picometres to SI before calling the model, then converts derived
 * lengths back for display.
 *
 * Approximations:
 * - scalar monochromatic de Broglie wave, paraxial Fraunhofer (far-field) limit
 * - one transverse screen coordinate y at distance L; sin(theta) = y / hypot(y, L)
 * - ideal infinitely thin barrier with N identical rectangular slits of width
 *   a < d, equally spaced by d and centred on the optical axis
 * - coherent N-slit density: P(y) ∝ sinc^2(beta) |(1/N) Σ exp(i φ_n)|^2,
 *   with φ_n = 2π x_n sin(theta) / λ
 * - incoherent N-slit density (N >= 2): schematic localized Gaussian envelopes
 *   behind each geometric slit projection y = x_n with no cross terms; this
 *   visualizes P = Σ |psi_n|^2 in the detection plane and is not the far-field
 *   Fraunhofer pattern
 * - no detector back-action dynamics, multiple scattering, or finite coherence
 *   length are modeled
 */
export interface DoubleSlitParams {
  /** Number of identical equally spaced slits N >= 1. */
  slitCount: number;
  /** Centre-to-centre slit separation d. */
  slitDistance: number;
  /** Rectangular slit width a, with a < d when N > 1. */
  slitWidth: number;
  /** de Broglie wavelength lambda. */
  wavelength: number;
  /** Distance L from the barrier to the detection screen. */
  screenDistance: number;
}

export type DensityModel = 'single' | 'coherent' | 'decoupled';

export interface IncoherentSample {
  screenY: number;
  slitIndex: number;
}

/** Fractional Gaussian sigma / d of each schematic decohered envelope. */
export const DECOUPLED_ENVELOPE_SIGMA_RATIO = 0.16;

function requirePositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number.`);
  }
}

function requireSlitCount(slitCount: number): void {
  if (!Number.isInteger(slitCount) || slitCount < 1) {
    throw new RangeError('slitCount must be a positive integer.');
  }
}

function validateParams(params: DoubleSlitParams): void {
  requireSlitCount(params.slitCount);
  requirePositive('slitDistance', params.slitDistance);
  requirePositive('slitWidth', params.slitWidth);
  requirePositive('wavelength', params.wavelength);
  requirePositive('screenDistance', params.screenDistance);
  if (params.slitCount > 1 && params.slitWidth >= params.slitDistance) {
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

/** Slit centre positions on the barrier, symmetric about y = 0. */
export function slitCenters(slitCount: number, slitDistance: number): number[] {
  requireSlitCount(slitCount);
  requirePositive('slitDistance', slitDistance);
  const offset = ((slitCount - 1) / 2) * slitDistance;
  return Array.from(
    { length: slitCount },
    (_, index) => index * slitDistance - offset,
  );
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

/**
 * Two-slit principal phase difference Delta phi = 2 pi d sin(theta) / lambda.
 * Defined for the N = 2 geometry; the sign is omitted because only cos(Delta phi)
 * enters the intensity.
 */
export function interferencePhase(
  screenY: number,
  params: DoubleSlitParams,
): number {
  validateParams(params);
  const sinTheta = sinThetaAtScreen(screenY, params.screenDistance);
  return (2 * Math.PI * params.slitDistance * sinTheta) / params.wavelength;
}

/**
 * Coherent N-slit probability density, peak normalized to 1 at y = 0:
 *
 *   P(y) ∝ sinc^2(beta) * |(1/N) Σ_n exp(i 2π x_n sin(theta) / λ)|^2
 *
 * For N = 2 this reduces to sinc^2(beta) cos^2(Delta phi / 2). For N = 3 it
 * produces principal maxima separated by Lλ/d with one secondary maximum
 * between adjacent principal maxima.
 */
export function coherentIntensity(
  screenY: number,
  params: DoubleSlitParams,
): number {
  validateParams(params);
  const envelope = singleSlitIntensity(screenY, params);
  const sinTheta = sinThetaAtScreen(screenY, params.screenDistance);
  const centers = slitCenters(params.slitCount, params.slitDistance);
  let re = 0;
  let im = 0;
  for (const center of centers) {
    const phase = (2 * Math.PI * center * sinTheta) / params.wavelength;
    re += Math.cos(phase);
    im += Math.sin(phase);
  }
  const amplitudeSquared =
    (re * re + im * im) / (params.slitCount * params.slitCount);
  return envelope * amplitudeSquared;
}

/**
 * Schematic localized branch envelope for one slit after which-way decoherence.
 * Peak 1 at the slit's geometric projection y = center; sigma = 0.16 d.
 */
export function localizedSlitIntensity(
  screenY: number,
  slitDistance: number,
  center: number,
): number {
  requirePositive('slitDistance', slitDistance);
  if (!Number.isFinite(center)) {
    throw new RangeError('center must be a finite number.');
  }
  const sigma = DECOUPLED_ENVELOPE_SIGMA_RATIO * slitDistance;
  const z = (screenY - center) / sigma;
  return Math.exp(-0.5 * z * z);
}

/**
 * Decohered N-slit density: no interference cross terms, P(y) = Σ |psi_n(y)|^2.
 * Each branch is drawn as a localized Gaussian envelope behind its slit
 * projection. For N = 1 this returns the ordinary single-slit envelope.
 */
export function incoherentIntensity(
  screenY: number,
  params: DoubleSlitParams,
): number {
  validateParams(params);
  if (params.slitCount === 1) return singleSlitIntensity(screenY, params);
  const centers = slitCenters(params.slitCount, params.slitDistance);
  let sum = 0;
  for (const center of centers) {
    sum += localizedSlitIntensity(screenY, params.slitDistance, center);
  }
  return sum;
}

/** Dispatch a probability density normalized to peak 1 for the chosen model. */
export function densityAt(
  screenY: number,
  params: DoubleSlitParams,
  model: DensityModel,
): number {
  if (model === 'single') return singleSlitIntensity(screenY, params);
  if (model === 'coherent') return coherentIntensity(screenY, params);
  return incoherentIntensity(screenY, params);
}

/** Principal fringe spacing on the screen: Delta y = L lambda / d. */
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

/** Screen position of a small-angle principal maximum of order m. */
export function fringePosition(
  order: number,
  screenDistance: number,
  wavelength: number,
  slitDistance: number,
): number {
  return order * fringeSpacing(screenDistance, wavelength, slitDistance);
}

/**
 * Number of principal interference maxima inside [-halfHeight, halfHeight],
 * counting the central m = 0 maximum. Uses the small-angle spacing L lambda / d.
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

/**
 * Draw one localized impact for a measured multi-slit configuration, together
 * with the slit branch that produced it. The screen coordinate follows the
 * incoherent density Σ |psi_n|^2; the branch is then selected in proportion
 * to its Gaussian contribution at that coordinate.
 */
export function sampleIncoherentPosition(
  rng: () => number,
  halfWidth: number,
  params: DoubleSlitParams,
): IncoherentSample {
  requirePositive('halfWidth', halfWidth);
  validateParams(params);
  if (params.slitCount === 1) {
    return {
      screenY: sampleScreenPosition(rng, halfWidth, params, 'single'),
      slitIndex: 0,
    };
  }
  const centers = slitCenters(params.slitCount, params.slitDistance);
  for (let attempt = 0; attempt < 20_000; attempt += 1) {
    const y = (uniform(rng) * 2 - 1) * halfWidth;
    if (uniform(rng) * 1.05 > incoherentIntensity(y, params)) continue;
    const weights = centers.map((center) =>
      localizedSlitIntensity(y, params.slitDistance, center),
    );
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let slitIndex = 0;
    if (total > 0) {
      const threshold = uniform(rng) * total;
      let running = 0;
      for (let index = 0; index < weights.length; index += 1) {
        running += weights[index]!;
        if (threshold <= running) {
          slitIndex = index;
          break;
        }
      }
    }
    return { screenY: y, slitIndex };
  }
  return { screenY: (uniform(rng) * 2 - 1) * halfWidth, slitIndex: 0 };
}

/** Sample a localized impact from one chosen slit's schematic envelope. */
export function sampleLocalizedSlitPosition(
  rng: () => number,
  halfWidth: number,
  slitDistance: number,
  center: number,
): number {
  requirePositive('halfWidth', halfWidth);
  requirePositive('slitDistance', slitDistance);
  if (!Number.isFinite(center)) {
    throw new RangeError('center must be a finite number.');
  }
  for (let attempt = 0; attempt < 20_000; attempt += 1) {
    const y = (uniform(rng) * 2 - 1) * halfWidth;
    if (uniform(rng) <= localizedSlitIntensity(y, slitDistance, center)) {
      return y;
    }
  }
  return center;
}
