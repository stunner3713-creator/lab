import { describe, expect, it } from 'vitest';
import { hydrogenOrbitalDensity, sampleHydrogenOrbital } from './hydrogen-atom';

describe('hydrogenic spatial probability density', () => {
  it('uses normalized 1s and 2p_z densities in Bohr-radius units', () => {
    expect(hydrogenOrbitalDensity('1s', { x: 0, y: 0, z: 0 })).toBeCloseTo(1 / Math.PI, 12);
    expect(hydrogenOrbitalDensity('2pz', { x: 1, y: 0, z: 0 })).toBe(0);
    expect(hydrogenOrbitalDensity('2pz', { x: 0, y: 0, z: 1 })).toBeCloseTo(Math.exp(-1) / (32 * Math.PI), 12);
  });

  it('samples a spherical 1s cloud and z-aligned 2p_z lobes', () => {
    let seed = 0x12345678;
    const random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 2 ** 32; };
    const spherical = sampleHydrogenOrbital('1s', 1800, random);
    const dipole = sampleHydrogenOrbital('2pz', 1800, random);
    expect(spherical).toHaveLength(1800);
    expect(dipole).toHaveLength(1800);
    expect(Math.abs(spherical.reduce((sum, point) => sum + point.z, 0) / spherical.length)).toBeLessThan(0.15);
    expect(dipole.filter((point) => point.z > 0).length).toBeGreaterThan(800);
    expect(dipole.filter((point) => point.z < 0).length).toBeGreaterThan(800);
    expect(dipole.reduce((sum, point) => sum + Math.abs(point.z), 0)).toBeGreaterThan(
      dipole.reduce((sum, point) => sum + Math.hypot(point.x, point.y), 0),
    );
  });
});
