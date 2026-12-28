/**
 * Schematic Schwarzschild black-hole evaporation and Page-curve model.
 *
 * Units are normalized to the initial mass M0:
 *   tau = evaporation progress in [0, 1]
 *   M(tau) / M0 = (1 - tau)^(1/3)        (mass-loss law)
 *   r_s(tau) / r_s0 = M / M0             (Schwarzschild radius 2GM/c^2)
 *   T_H(tau) / T_H0 = M0 / M             (Hawking temperature ~ 1/M)
 *   S_BH(tau) / S0 = (M / M0)^2          (Bekenstein-Hawking entropy ~ M^2)
 *
 * Radiation entropy is intentionally schematic:
 *   S_Hawking(tau) / S0 = tau            (monotonic rise, information lost)
 *   S_Page(tau) / S0 = min(S_Hawking / S0, S_BH / S0)
 *
 * The Page curve is the minimum of the two curves. The Page time is the
 * crossing point where the Hawking radiation entropy equals the black-hole
 * entropy. This is a schematic piecewise curve, not a quantum-gravity
 * calculation.
 */

export type InformationModel = 'hawking' | 'unitary';

function requireProgress(progress: number): void {
  if (!Number.isFinite(progress) || progress < 0 || progress > 1) {
    throw new RangeError('progress must satisfy 0 <= progress <= 1.');
  }
}

/** Remaining mass fraction M(tau) / M0 = (1 - tau)^(1/3). */
export function massFraction(progress: number): number {
  requireProgress(progress);
  return Math.cbrt(1 - progress);
}

/** Schwarzschild horizon radius relative to its initial value, r_s / r_s0. */
export function horizonRadiusRelative(progress: number): number {
  return massFraction(progress);
}

/** Hawking temperature relative to its initial value, T / T0 = M0 / M. */
export function temperatureRelative(progress: number): number {
  const mass = massFraction(progress);
  return mass === 0 ? Number.POSITIVE_INFINITY : 1 / mass;
}

/** Bekenstein-Hawking entropy relative to its initial value, S_BH / S0. */
export function bhEntropyRelative(progress: number): number {
  const mass = massFraction(progress);
  return mass * mass;
}

/** Schematic Hawking radiation entropy, monotonic in evaporation progress. */
export function hawkingRadiationEntropyRelative(progress: number): number {
  requireProgress(progress);
  return progress;
}

/**
 * Schematic unitary Page curve: radiation entropy is the minimum of the
 * monotonically rising Hawking entropy and the shrinking black-hole entropy.
 */
export function pageCurveRelative(progress: number): number {
  requireProgress(progress);
  return Math.min(hawkingRadiationEntropyRelative(progress), bhEntropyRelative(progress));
}

export function radiationEntropyRelative(
  progress: number,
  model: InformationModel,
): number {
  requireProgress(progress);
  return model === 'unitary'
    ? pageCurveRelative(progress)
    : hawkingRadiationEntropyRelative(progress);
}

/**
 * Crossing fraction where S_Hawking(tau) = S_BH(tau):
 *   tau = (1 - tau)^(2/3)
 * The left side is strictly increasing and the right side strictly decreasing
 * on [0, 1], so the root is unique and bisection converges reliably.
 */
export function computePageTime(): number {
  const f = (tau: number) =>
    hawkingRadiationEntropyRelative(tau) - bhEntropyRelative(tau);
  let low = 0;
  let high = 1;
  for (let iteration = 0; iteration < 80; iteration += 1) {
    const mid = (low + high) / 2;
    if (f(mid) < 0) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** Page time as a fraction of the evaporation lifetime (~0.56984). */
export const PAGE_TIME: number = computePageTime();

/** Peak normalized radiation entropy on the schematic Page curve. */
export const PAGE_TIME_ENTROPY: number = pageCurveRelative(PAGE_TIME);

/** Schematic Hawking luminosity L / L0 = (M0 / M)^2 (area × T^4). */
export function hawkingLuminosityRelative(progress: number): number {
  const mass = massFraction(progress);
  return mass === 0
    ? Number.POSITIVE_INFINITY
    : 1 / (mass * mass);
}

export interface BlackHoleEvaporationState {
  progress: number;
  massFraction: number;
  horizonRadiusRelative: number;
  temperatureRelative: number;
  bhEntropyRelative: number;
  hawkingEntropyRelative: number;
  radiationEntropyRelative: number;
  luminosityRelative: number;
}

/** Bundle all normalized observables for a progress value and model. */
export function evaporationState(
  progress: number,
  model: InformationModel,
): BlackHoleEvaporationState {
  requireProgress(progress);
  return {
    progress,
    massFraction: massFraction(progress),
    horizonRadiusRelative: horizonRadiusRelative(progress),
    temperatureRelative: temperatureRelative(progress),
    bhEntropyRelative: bhEntropyRelative(progress),
    hawkingEntropyRelative: hawkingRadiationEntropyRelative(progress),
    radiationEntropyRelative: radiationEntropyRelative(progress, model),
    luminosityRelative: hawkingLuminosityRelative(progress),
  };
}
