import { describe, expect, it } from 'vitest';
import {
  DECOUPLED_ENVELOPE_SIGMA_RATIO,
  coherentIntensity,
  deBroglieWavelength,
  decoupledIntensity,
  densityAt,
  fringePosition,
  fringeSpacing,
  interferencePhase,
  localizedSlitIntensity,
  sampleLocalizedSlitPosition,
  sampleScreenPosition,
  screenDensityIntegral,
  singleSlitIntensity,
  sinc,
  sincSquared,
  visibleFringeCount,
  type DoubleSlitParams,
} from './double-slit';
import { ELECTRON_MASS, ELEMENTARY_CHARGE } from './constants';

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEFAULT_PARAMS: DoubleSlitParams = {
  slitDistance: 18e-6,
  slitWidth: 5e-6,
  wavelength: 200e-12,
  screenDistance: 1,
};
const SCREEN_HALF_WIDTH = 30e-6;

describe('de Broglie wavelength', () => {
  it('matches the known 100 eV electron wavelength', () => {
    const energyJoules = 100 * ELEMENTARY_CHARGE;
    const momentum = Math.sqrt(2 * ELECTRON_MASS * energyJoules);
    // Known analytic value: about 1.226 A = 122.6 pm.
    expect(deBroglieWavelength(momentum)).toBeCloseTo(1.2264e-10, 13);
  });

  it('rejects non-positive momentum', () => {
    expect(() => deBroglieWavelength(0)).toThrow(RangeError);
    expect(() => deBroglieWavelength(-1)).toThrow(RangeError);
  });
});

describe('sinc helpers', () => {
  it('has unit peak at the origin and exact zeros at non-zero multiples of pi', () => {
    expect(sinc(0)).toBe(1);
    expect(sincSquared(0)).toBe(1);
    expect(sinc(Math.PI)).toBeCloseTo(0, 15);
    expect(sincSquared(2 * Math.PI)).toBeCloseTo(0, 15);
  });

  it('is even and bounded by 1', () => {
    expect(sinc(1.234)).toBeCloseTo(sinc(-1.234), 15);
    expect(sincSquared(1.234)).toBeLessThanOrEqual(1);
  });
});

describe('single-slit diffraction envelope', () => {
  it('has a unit central maximum and odd symmetry', () => {
    expect(singleSlitIntensity(0, DEFAULT_PARAMS)).toBeCloseTo(1, 12);
    expect(singleSlitIntensity(7e-6, DEFAULT_PARAMS)).toBeCloseTo(
      singleSlitIntensity(-7e-6, DEFAULT_PARAMS),
      12,
    );
  });

  it('vanishes at the analytic first minimum sin(theta) = lambda / a', () => {
    const sinTheta = DEFAULT_PARAMS.wavelength / DEFAULT_PARAMS.slitWidth;
    const yZero =
      (DEFAULT_PARAMS.screenDistance * sinTheta) /
      Math.sqrt(1 - sinTheta * sinTheta);
    expect(singleSlitIntensity(yZero, DEFAULT_PARAMS)).toBeCloseTo(0, 12);
  });

  it('rejects invalid geometry including a >= d', () => {
    expect(() =>
      singleSlitIntensity(0, { ...DEFAULT_PARAMS, slitWidth: 0 }),
    ).toThrow(RangeError);
    expect(() =>
      singleSlitIntensity(0, { ...DEFAULT_PARAMS, slitWidth: 18e-6 }),
    ).toThrow(RangeError);
  });
});

describe('coherent double-slit density', () => {
  it('has a central maximum directly opposite the barrier midpoint', () => {
    expect(coherentIntensity(0, DEFAULT_PARAMS)).toBeCloseTo(1, 12);
  });

  it('places the first-order maxima at the fringe spacing L lambda / d', () => {
    const spacing = fringeSpacing(1, DEFAULT_PARAMS.wavelength, DEFAULT_PARAMS.slitDistance);
    expect(spacing).toBeCloseTo(11.11111111111111e-6, 15);
    // At y = L lambda / d the phase difference is 2 pi, so the coherent
    // intensity equals the single-slit envelope at that angle.
    expect(coherentIntensity(spacing, DEFAULT_PARAMS)).toBeCloseTo(
      singleSlitIntensity(spacing, DEFAULT_PARAMS),
      3,
    );
    expect(coherentIntensity(spacing, DEFAULT_PARAMS)).toBeGreaterThan(0.7);
    expect(coherentIntensity(-spacing, DEFAULT_PARAMS)).toBeCloseTo(
      coherentIntensity(spacing, DEFAULT_PARAMS),
      12,
    );
  });

  it('vanishes at the first minimum close to y = fringe spacing / 2', () => {
    const spacing = fringeSpacing(1, DEFAULT_PARAMS.wavelength, DEFAULT_PARAMS.slitDistance);
    expect(coherentIntensity(spacing / 2, DEFAULT_PARAMS)).toBeLessThan(1e-3);
    expect(interferencePhase(spacing / 2, DEFAULT_PARAMS)).toBeCloseTo(
      Math.PI,
      1,
    );
  });

  it('scales fringe spacing linearly with lambda and inversely with d', () => {
    const base = fringeSpacing(1, 200e-12, 18e-6);
    expect(fringeSpacing(1, 400e-12, 18e-6)).toBeCloseTo(2 * base, 18);
    expect(fringeSpacing(1, 200e-12, 9e-6)).toBeCloseTo(2 * base, 18);
    expect(fringePosition(2, 1, 200e-12, 18e-6)).toBeCloseTo(2 * base, 18);
  });

  it('shows five bright fringes in the default ±30 µm screen', () => {
    expect(
      visibleFringeCount(SCREEN_HALF_WIDTH, 1, 200e-12, 18e-6),
    ).toBe(5);
  });

  it('rejects non-positive inputs', () => {
    expect(() => fringeSpacing(0, 200e-12, 18e-6)).toThrow(RangeError);
    expect(() => fringeSpacing(1, 0, 18e-6)).toThrow(RangeError);
    expect(() => fringeSpacing(1, 200e-12, 0)).toThrow(RangeError);
  });
});

describe('decohered two-path density', () => {
  it('is the sum of two independent localized envelopes with no cross term', () => {
    const y = 4e-6;
    const branchSum =
      0.5 *
      (localizedSlitIntensity(y, DEFAULT_PARAMS.slitDistance, -1) +
        localizedSlitIntensity(y, DEFAULT_PARAMS.slitDistance, 1));
    const ratio = decoupledIntensity(y, DEFAULT_PARAMS) / branchSum;
    const atCenter = decoupledIntensity(0, DEFAULT_PARAMS) / (0.5 * 2 * localizedSlitIntensity(0, DEFAULT_PARAMS.slitDistance, 1));
    expect(ratio).toBeCloseTo(atCenter, 12);
  });

  it('accumulates behind each slit projection ±d/2, not at the centre', () => {
    const d = DEFAULT_PARAMS.slitDistance;
    const rightPeak = decoupledIntensity(d / 2, DEFAULT_PARAMS);
    const leftPeak = decoupledIntensity(-d / 2, DEFAULT_PARAMS);
    const center = decoupledIntensity(0, DEFAULT_PARAMS);
    expect(rightPeak).toBeCloseTo(1, 2);
    expect(leftPeak).toBeCloseTo(rightPeak, 12);
    expect(center).toBeLessThan(0.05);
    expect(center).toBeLessThan(0.1 * rightPeak);
  });

  it('is symmetric and depends on d through the envelope width', () => {
    expect(decoupledIntensity(5e-6, DEFAULT_PARAMS)).toBeCloseTo(
      decoupledIntensity(-5e-6, DEFAULT_PARAMS),
      12,
    );
    expect(DECOUPLED_ENVELOPE_SIGMA_RATIO).toBeGreaterThan(0);
    expect(() =>
      decoupledIntensity(0, { ...DEFAULT_PARAMS, slitWidth: 20e-6 }),
    ).toThrow(RangeError);
  });

  it('removes the coherent cross-term enhancement at the centre', () => {
    expect(coherentIntensity(0, DEFAULT_PARAMS)).toBeGreaterThan(
      20 * decoupledIntensity(0, DEFAULT_PARAMS),
    );
    expect(densityAt(0, DEFAULT_PARAMS, 'coherent')).toBeCloseTo(1, 12);
    expect(densityAt(0, DEFAULT_PARAMS, 'decoupled')).toBeLessThan(0.05);
  });
});

describe('Born-rule sampling and normalization', () => {
  it('samples coherent impacts with the expected fringe harmonic', () => {
    const rng = mulberry32(12345);
    const spacing = fringeSpacing(1, DEFAULT_PARAMS.wavelength, DEFAULT_PARAMS.slitDistance);
    const samples = 5000;
    let sumCos = 0;
    let sumSin = 0;
    for (let i = 0; i < samples; i += 1) {
      const y = sampleScreenPosition(
        rng,
        SCREEN_HALF_WIDTH,
        DEFAULT_PARAMS,
        'coherent',
      );
      expect(Math.abs(y)).toBeLessThanOrEqual(SCREEN_HALF_WIDTH);
      sumCos += Math.cos((2 * Math.PI * y) / spacing);
      sumSin += Math.sin((2 * Math.PI * y) / spacing);
    }
    // p(y) ∝ cos^2(pi y / spacing) has E[cos(2 pi y / spacing)] ≈ 1/2.
    expect(sumCos / samples).toBeGreaterThan(0.3);
    expect(Math.abs(sumSin / samples)).toBeLessThan(0.08);
  });

  it('samples decohered impacts behind the two slits, suppressed at the centre', () => {
    const rng = mulberry32(99);
    const d = DEFAULT_PARAMS.slitDistance;
    let left = 0;
    let right = 0;
    let central = 0;
    const samples = 4000;
    for (let i = 0; i < samples; i += 1) {
      const y = sampleScreenPosition(
        rng,
        SCREEN_HALF_WIDTH,
        DEFAULT_PARAMS,
        'decoupled',
      );
      if (Math.abs(y) < 0.04 * d) central += 1;
      if (y > 0) right += 1;
      else left += 1;
    }
    expect(central / samples).toBeLessThan(0.02);
    expect(Math.abs(left - right) / samples).toBeLessThan(0.06);
  });

  it('samples definite-slit positions centered on each slit projection', () => {
    const rng = mulberry32(42);
    const d = DEFAULT_PARAMS.slitDistance;
    let sumRight = 0;
    let sumLeft = 0;
    let rightOnSide = 0;
    let leftOnSide = 0;
    const samples = 1500;
    for (let i = 0; i < samples; i += 1) {
      const right = sampleLocalizedSlitPosition(rng, SCREEN_HALF_WIDTH, d, 1);
      const left = sampleLocalizedSlitPosition(rng, SCREEN_HALF_WIDTH, d, -1);
      if (right > 0) rightOnSide += 1;
      if (left < 0) leftOnSide += 1;
      sumRight += right;
      sumLeft += left;
    }
    expect(rightOnSide / samples).toBeGreaterThan(0.99);
    expect(leftOnSide / samples).toBeGreaterThan(0.99);
    expect(sumRight / samples).toBeGreaterThan(d / 2 - 1.5e-6);
    expect(sumRight / samples).toBeLessThan(d / 2 + 1.5e-6);
    expect(sumLeft / samples).toBeGreaterThan(-d / 2 - 1.5e-6);
    expect(sumLeft / samples).toBeLessThan(-d / 2 + 1.5e-6);
  });

  it('rejects invalid sampling inputs', () => {
    const rng = mulberry32(1);
    expect(() =>
      sampleScreenPosition(rng, 0, DEFAULT_PARAMS, 'coherent'),
    ).toThrow(RangeError);
    expect(() =>
      sampleScreenPosition(rng, 1, { ...DEFAULT_PARAMS, wavelength: 0 }, 'single'),
    ).toThrow(RangeError);
  });

  it('numerically integrates the normalized densities over the screen', () => {
    const single = screenDensityIntegral('single', SCREEN_HALF_WIDTH, DEFAULT_PARAMS);
    const coherent = screenDensityIntegral('coherent', SCREEN_HALF_WIDTH, DEFAULT_PARAMS);
    const decoupled = screenDensityIntegral('decoupled', SCREEN_HALF_WIDTH, DEFAULT_PARAMS);
    expect(single).toBeGreaterThan(0);
    expect(coherent).toBeGreaterThan(0);
    expect(decoupled).toBeGreaterThan(0);
    // A wider screen captures more of every positive density.
    expect(
      screenDensityIntegral('coherent', 2 * SCREEN_HALF_WIDTH, DEFAULT_PARAMS),
    ).toBeGreaterThan(coherent);
    expect(
      screenDensityIntegral('decoupled', 2 * SCREEN_HALF_WIDTH, DEFAULT_PARAMS),
    ).toBeGreaterThan(decoupled);
  });
});
