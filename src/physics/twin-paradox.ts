import {
  JULIAN_YEAR_SECONDS,
  LIGHT_YEAR_METRES,
  SPEED_OF_LIGHT,
} from './constants';

/**
 * Special-relativistic twin paradox in flat Minkowski spacetime.
 *
 * Natural units: c = 1, distance L in light-years, time in years. In these
 * units a light ray travels at 45 degrees in the (x, t) plane. SI conversions
 * live at the bottom of this module and are used for display only.
 *
 * Model:
 * - Earth twin is inertial at x = 0.
 * - Traveller moves out at constant speed beta = v/c for one-way distance L,
 *   reverses instantaneously at the turnaround event (L, L/beta), and returns
 *   at the same speed beta. The acceleration phase is idealized as zero
 *   duration, so both legs have the same gamma factor.
 * - Earth-frame round-trip time T = 2L/beta.
 * - Traveller proper time tau = T/gamma = 2L/(beta gamma).
 */

export type DopplerLeg = 'outbound' | 'inbound';

export interface TravellerEvent {
  /** Earth-frame time in years. */
  t: number;
  /** Earth-frame position in light-years. */
  x: number;
}

function requireBeta(beta: number): void {
  if (!Number.isFinite(beta) || beta < 0 || beta >= 1) {
    throw new RangeError('beta = v/c must satisfy 0 <= beta < 1.');
  }
}

function requireReturnBeta(beta: number): void {
  requireBeta(beta);
  if (beta === 0) {
    throw new RangeError('A round trip requires beta > 0.');
  }
}

function requireDistance(distanceLy: number): void {
  if (!Number.isFinite(distanceLy) || distanceLy <= 0) {
    throw new RangeError('distanceLy must be a positive finite number.');
  }
}

/** Lorentz factor gamma = 1 / sqrt(1 - beta^2) for 0 <= beta < 1. */
export function gamma(beta: number): number {
  requireBeta(beta);
  return 1 / Math.sqrt(1 - beta * beta);
}

/** Earth-frame round-trip time T = 2L / v. Infinite at v = 0 (no return). */
export function roundTripEarthTimeYears(
  distanceLy: number,
  beta: number,
): number {
  requireDistance(distanceLy);
  requireBeta(beta);
  if (beta === 0) return Number.POSITIVE_INFINITY;
  return (2 * distanceLy) / beta;
}

/** Traveller proper time tau = T / gamma = 2L / (beta gamma). */
export function travellerProperTimeYears(
  distanceLy: number,
  beta: number,
): number {
  requireDistance(distanceLy);
  requireBeta(beta);
  if (beta === 0) return Number.POSITIVE_INFINITY;
  return (2 * distanceLy) / (beta * gamma(beta));
}

/** Proper time elapsed along an inertial worldline of coordinate duration t. */
export function properTimeFromEarthTimeYears(
  earthYears: number,
  beta: number,
): number {
  requireBeta(beta);
  if (Number.isNaN(earthYears) || earthYears < 0) {
    throw new RangeError('earthYears must be non-negative.');
  }
  return earthYears / gamma(beta);
}

/**
 * Reunion age gap T - tau = T (1 - 1/gamma). Defined by continuity at beta = 0
 * (where both elapsed times diverge but the gap tends to zero).
 */
export function ageDifferenceYears(
  distanceLy: number,
  beta: number,
): number {
  requireDistance(distanceLy);
  requireBeta(beta);
  if (beta === 0) return 0;
  const earth = (2 * distanceLy) / beta;
  return earth - earth / gamma(beta);
}

/** True whenever the traveller takes a nonzero-speed round trip. */
export function isTravellerYounger(beta: number): boolean {
  requireBeta(beta);
  return beta > 0;
}

/**
 * Outbound (receding) relativistic Doppler factor for pulse period:
 *
 *   D_+ = sqrt((1 + beta) / (1 - beta)) >= 1
 *
 * The received period is stretched by D_+ relative to the emitted period,
 * so the received frequency is f_emit / D_+ (redshift).
 */
export function dopplerFactorOutbound(beta: number): number {
  requireBeta(beta);
  return Math.sqrt((1 + beta) / (1 - beta));
}

/**
 * Inbound (approaching) relativistic Doppler factor for pulse period:
 *
 *   D_- = sqrt((1 - beta) / (1 + beta)) <= 1
 *
 * The received period is compressed by D_-, so the received frequency is
 * f_emit / D_- (blueshift). D_+ * D_- = 1.
 */
export function dopplerFactorInbound(beta: number): number {
  requireBeta(beta);
  return Math.sqrt((1 - beta) / (1 + beta));
}

/** Period Doppler factor for the chosen leg: received period / emitted period. */
export function dopplerFactor(beta: number, leg: DopplerLeg): number {
  return leg === 'outbound'
    ? dopplerFactorOutbound(beta)
    : dopplerFactorInbound(beta);
}

/** Received clock rate relative to emitted rate: 1 / D. */
export function dopplerClockRate(beta: number, leg: DopplerLeg): number {
  return 1 / dopplerFactor(beta, leg);
}

/** Traveller position x(t) in the Earth frame for 0 <= t <= T. */
export function travellerPositionAtEarthTimeYears(
  earthYears: number,
  distanceLy: number,
  beta: number,
): number {
  requireDistance(distanceLy);
  requireReturnBeta(beta);
  const tHalf = distanceLy / beta;
  const total = 2 * tHalf;
  if (
    !Number.isFinite(earthYears) ||
    earthYears < -1e-12 ||
    earthYears > total + 1e-9
  ) {
    throw new RangeError('earthYears must lie inside the round trip.');
  }
  if (earthYears <= tHalf) return beta * earthYears;
  return 2 * distanceLy - beta * earthYears;
}

/**
 * Earth-frame reception time of a light signal emitted from Earth at
 * t_e = emittedEarthYears. Light travels at c = 1 along x = t - t_e.
 * Piecewise exact: outbound catch-up and inbound interception.
 */
export function earthSignalArrivalYears(
  emittedEarthYears: number,
  distanceLy: number,
  beta: number,
): number {
  requireDistance(distanceLy);
  requireReturnBeta(beta);
  const tHalf = distanceLy / beta;
  const total = 2 * tHalf;
  if (
    !Number.isFinite(emittedEarthYears) ||
    emittedEarthYears < -1e-12 ||
    emittedEarthYears > total + 1e-9
  ) {
    throw new RangeError('emittedEarthYears must lie inside the round trip.');
  }
  const switchTime = tHalf * (1 - beta);
  if (emittedEarthYears <= switchTime) {
    return emittedEarthYears / (1 - beta);
  }
  return (emittedEarthYears + 2 * distanceLy) / (1 + beta);
}

/**
 * Traveller emission event in Earth-frame coordinates for a given proper time
 * tau_e along the traveller's worldline (0 <= tau_e <= 2L/(beta gamma)).
 */
export function travellerEmissionEvent(
  emittedProperYears: number,
  distanceLy: number,
  beta: number,
): TravellerEvent {
  requireDistance(distanceLy);
  requireReturnBeta(beta);
  const tHalf = distanceLy / beta;
  const g = gamma(beta);
  const tauHalf = tHalf / g;
  const tauTotal = 2 * tauHalf;
  if (
    !Number.isFinite(emittedProperYears) ||
    emittedProperYears < -1e-12 ||
    emittedProperYears > tauTotal + 1e-9
  ) {
    throw new RangeError('emittedProperYears must lie inside the round trip.');
  }
  if (emittedProperYears <= tauHalf) {
    const t = g * emittedProperYears;
    return { t, x: beta * t };
  }
  const sinceTurn = emittedProperYears - tauHalf;
  const t = tHalf + g * sinceTurn;
  return { t, x: distanceLy - beta * g * sinceTurn };
}

/**
 * Earth-frame reception time at x = 0 of a light signal emitted by the
 * traveller at proper time tau_e. Since the traveller is at x_e >= 0, light
 * takes x_e years (c = 1) to reach Earth: t_r = t_e + x_e.
 */
export function travellerSignalArrivalYears(
  emittedProperYears: number,
  distanceLy: number,
  beta: number,
): number {
  const event = travellerEmissionEvent(
    emittedProperYears,
    distanceLy,
    beta,
  );
  return event.t + event.x;
}

/** Convert a proper/coordinate duration in Julian years to SI seconds. */
export function yearsToSeconds(years: number): number {
  return years * JULIAN_YEAR_SECONDS;
}

/** Convert a distance in light-years to SI metres. */
export function lightYearsToMetres(lightYears: number): number {
  return lightYears * LIGHT_YEAR_METRES;
}

/** Dimensionless beta from an SI speed in m/s. */
export function betaFromSpeed(speedMetresPerSecond: number): number {
  if (
    !Number.isFinite(speedMetresPerSecond) ||
    speedMetresPerSecond < 0 ||
    speedMetresPerSecond >= SPEED_OF_LIGHT
  ) {
    throw new RangeError(
      'speedMetresPerSecond must satisfy 0 <= v < c (c finite).',
    );
  }
  return speedMetresPerSecond / SPEED_OF_LIGHT;
}

/** SI speed in m/s from dimensionless beta. */
export function speedFromBeta(beta: number): number {
  requireBeta(beta);
  return beta * SPEED_OF_LIGHT;
}
