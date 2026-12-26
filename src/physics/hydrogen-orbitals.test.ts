import { describe, expect, it } from 'vitest';
import { hydrogenDensity, orientedHydrogenDensity } from './hydrogen-orbitals';

describe('hydrogen orbital densities in Bohr-radius coordinates', () => {
  it('matches the normalized 1s ground-state density at the nucleus and one a0', () => {
    expect(hydrogenDensity('1s', 0, 0, 0)).toBeCloseTo(1 / Math.PI, 12);
    expect(hydrogenDensity('1s', 1, 0, 0)).toBeCloseTo(Math.exp(-2) / Math.PI, 12);
  });

  it('has the 2pz nodal plane and axial density', () => {
    expect(hydrogenDensity('2pz', 1, 0, 0)).toBe(0);
    expect(hydrogenDensity('2pz', 0, 0, 1)).toBeCloseTo(Math.exp(-1) / (32 * Math.PI), 12);
  });

  it('has the 3dz2 angular nodal cones and rotates its symmetry axis', () => {
    const r = 3;
    const zNode = r / Math.sqrt(3);
    const xNode = Math.sqrt(2 / 3) * r;
    expect(hydrogenDensity('3dz2', xNode, 0, zNode)).toBeCloseTo(0, 12);
    expect(orientedHydrogenDensity('2pz', 1, 0, 1, 0)).toBeCloseTo(hydrogenDensity('2pz', 0, 0, 1), 12);
    expect(orientedHydrogenDensity('2pz', 0, 1, 1, 0)).toBeCloseTo(0, 12);
  });
});
