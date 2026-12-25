import { PLANCK_CONSTANT } from './constants';

/**
 * Idealized two-slit physics in one transverse dimension.
 *
 * All lengths passed to these functions must use the same length unit. The
 * physics is dimensionless in the ratios d/lambda, y/L, and the UI converts
 * micrometres/picometres to metres only to feed the model, then converts the
 * derived fringe spacing back to micrometres for display. The canvas converts
 * screen positions to pixels separately.
 *
 * Approximations:
 * - monochromatic plane wave, ideal infinitely thin slits
 * - single-slit diffraction envelope omitted: I(theta) proportional to cos^2(...)
 * - far-field intensity formula and small-angle fringe spacing L * lambda / d
 * - classical / which-way beams are schematic Gaussian bands
 */
export interface DoubleSlitParams {
  /** Slit separation d. */
  slitDistance: number;
  /** De Broglie wavelength lambda. */
  wavelength: number;
  /** Distance L from slits to the detector screen. */
  screenDistance: number;
}

export type Slit = -1 | 1;

/** Relative width (sigma / d) of the schematic classical band for each slit. */
export const CLASSICAL_BAND_SIGMA_RATIO = 0.14;

function requirePositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number.`);
  }
}

function validateParams(params: DoubleSlitParams): void {
  requirePositive('slitDistance', params.slitDistance);
  requirePositive('wavelength', params.wavelength);
  requirePositive('screenDistance', params.screenDistance);
}

/** de Broglie wavelength lambda = h / p. SI units in, metres out. */
export function deBroglieWavelength(momentum: number): number {
  requirePositive('momentum', momentum);
  return PLANCK_CONSTANT / momentum;
}

/**
 * Two-slit interference term:
 * I(theta) proportional to cos^2(pi d sin(theta) / lambda).
 * Returns the normalized term in [0, 1]; theta is in radians.
 */
export function interferenceIntensity(
  thetaRadians: number,
  slitDistance: number,
  wavelength: number,
): number {
  requirePositive('slitDistance', slitDistance);
  requirePositive('wavelength', wavelength);
  const phase = (Math.PI * slitDistance * Math.sin(thetaRadians)) / wavelength;
  const amplitude = Math.cos(phase);
  return amplitude * amplitude;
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
 * Ideal two-slit intensity at a screen coordinate y, evaluated with the exact
 * far-field angle sin(theta) = y / sqrt(y^2 + L^2). Returns [0, 1].
 */
export function screenInterferenceIntensity(
  screenY: number,
  params: DoubleSlitParams,
): number {
  validateParams(params);
  const sinTheta = screenY / Math.hypot(screenY, params.screenDistance);
  return interferenceIntensity(
    Math.asin(sinTheta),
    params.slitDistance,
    params.wavelength,
  );
}

/** Schematic Gaussian width of one classical band. */
export function classicalBandWidth(slitDistance: number): number {
  requirePositive('slitDistance', slitDistance);
  return CLASSICAL_BAND_SIGMA_RATIO * slitDistance;
}

/**
 * Unnormalized Gaussian profile of the band associated with one definite slit.
 * The band center is at y = slit * d / 2 and its peak is 1.
 */
export function classicalIntensity(
  screenY: number,
  slitDistance: number,
  slit: Slit,
): number {
  requirePositive('slitDistance', slitDistance);
  const sigma = classicalBandWidth(slitDistance);
  const center = (slit * slitDistance) / 2;
  const z = (screenY - center) / sigma;
  return Math.exp(-0.5 * z * z);
}

/**
 * Classical / which-way mixture: equal probability of either slit, no
 * interference term. Peak is 0.5 (or 1 after multiplying by 2 for display).
 */
export function whichWayIntensity(
  screenY: number,
  slitDistance: number,
): number {
  return (
    0.5 *
    (classicalIntensity(screenY, slitDistance, -1) +
      classicalIntensity(screenY, slitDistance, 1))
  );
}

function uniform(rng: () => number): number {
  const value = rng();
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(Math.max(value, 0), 1 - Number.EPSILON);
}

/**
 * Draw one detector position from the interference distribution restricted to
 * [-halfWidth, halfWidth] using rejection sampling. Exact for the supplied
 * truncated density, with acceptance probability >= 1/2.
 */
export function sampleInterferencePosition(
  rng: () => number,
  halfWidth: number,
  params: DoubleSlitParams,
): number {
  requirePositive('halfWidth', halfWidth);
  validateParams(params);
  for (let attempt = 0; attempt < 10_000; attempt += 1) {
    const y = (uniform(rng) * 2 - 1) * halfWidth;
    if (uniform(rng) <= screenInterferenceIntensity(y, params)) return y;
  }
  // Practically unreachable; return a valid sample in range.
  return (uniform(rng) * 2 - 1) * halfWidth;
}

/**
 * Draw one localized impact from the classical / which-way mixture. The slit
 * may be supplied to keep a simulated trajectory consistent; otherwise it is
 * chosen with equal probability.
 */
export function sampleWhichWayPosition(
  rng: () => number,
  halfWidth: number,
  slitDistance: number,
  slit?: Slit,
): number {
  requirePositive('halfWidth', halfWidth);
  requirePositive('slitDistance', slitDistance);
  const chosenSlit: Slit = slit ?? (uniform(rng) < 0.5 ? -1 : 1);
  const sigma = classicalBandWidth(slitDistance);
  const center = (chosenSlit * slitDistance) / 2;

  for (let attempt = 0; attempt < 10_000; attempt += 1) {
    const u1 = Math.max(uniform(rng), Number.EPSILON);
    const u2 = uniform(rng);
    const standardNormal =
      Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const y = center + standardNormal * sigma;
    if (Math.abs(y) <= halfWidth) return y;
  }
  return Math.max(-halfWidth, Math.min(halfWidth, center));
}
