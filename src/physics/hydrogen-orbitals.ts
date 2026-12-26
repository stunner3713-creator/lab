export type HydrogenOrbital = '1s' | '2pz' | '3dz2';

/** Nonrelativistic hydrogenic orbital density in dimensionless Bohr-radius coordinates. */
export function hydrogenDensity(orbital: HydrogenOrbital, x: number, y: number, z: number): number {
  const r = Math.hypot(x, y, z);
  if (orbital === '1s') return Math.exp(-2 * r) / Math.PI;
  if (orbital === '2pz') return z * z * Math.exp(-r) / (32 * Math.PI);
  if (r === 0) return 0;
  const radial = (4 / (81 * Math.sqrt(30))) * r * r * Math.exp(-r / 3);
  const angular = Math.sqrt(5 / (16 * Math.PI)) * (3 * z * z / (r * r) - 1);
  return radial * radial * angular * angular;
}

/** Rotate a chosen orbital's symmetry axis in the x-z display plane. */
export function orientedHydrogenDensity(
  orbital: HydrogenOrbital,
  x: number,
  z: number,
  axisX: number,
  axisZ: number,
): number {
  const norm = Math.hypot(axisX, axisZ) || 1;
  const ux = axisX / norm;
  const uz = axisZ / norm;
  const along = x * ux + z * uz;
  const transverse = -x * uz + z * ux;
  return hydrogenDensity(orbital, transverse, 0, along);
}
