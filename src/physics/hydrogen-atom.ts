export type HydrogenOrbital = '1s' | '2pz';

export interface OrbitalPoint {
  x: number;
  y: number;
  z: number;
}

function exponential(random: () => number): number {
  return -Math.log(Math.max(Number.EPSILON, 1 - random()));
}

/** Normalized hydrogenic probability density in atomic units (a₀ = 1). */
export function hydrogenOrbitalDensity(orbital: HydrogenOrbital, point: OrbitalPoint): number {
  const radius = Math.hypot(point.x, point.y, point.z);
  if (orbital === '1s') return Math.exp(-2 * radius) / Math.PI;
  return point.z * point.z * Math.exp(-radius) / (32 * Math.PI);
}

/** Monte Carlo samples from |ψₙₗₘ|² using exact radial/angular distributions. */
export function sampleHydrogenOrbital(
  orbital: HydrogenOrbital,
  count = 1800,
  random: () => number = Math.random,
): OrbitalPoint[] {
  const points: OrbitalPoint[] = [];
  const sampleCount = Math.max(0, Math.floor(count));
  for (let index = 0; index < sampleCount; index += 1) {
    let radius = 0;
    if (orbital === '1s') {
      // p(r) ∝ r² exp(−2r): Gamma(k=3, scale=1/2).
      radius = (exponential(random) + exponential(random) + exponential(random)) / 2;
    } else {
      // p(r) ∝ r⁴ exp(−r): Gamma(k=5, scale=1).
      for (let term = 0; term < 5; term += 1) radius += exponential(random);
    }
    let cosTheta = 0;
    if (orbital === '1s') cosTheta = 2 * random() - 1;
    else {
      // |Y₁₀|² ∝ cos²(theta), sampled by rejection from a uniform cosine.
      do { cosTheta = 2 * random() - 1; } while (random() > cosTheta * cosTheta);
    }
    const azimuth = 2 * Math.PI * random();
    const transverse = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
    points.push({
      x: radius * transverse * Math.cos(azimuth),
      y: radius * transverse * Math.sin(azimuth),
      z: radius * cosTheta,
    });
  }
  return points;
}
