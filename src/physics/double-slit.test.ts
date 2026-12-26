import { describe, expect, it } from 'vitest';
import {
  DECOUPLED_ENVELOPE_SIGMA_RATIO,
  coherentIntensity,
  deBroglieWavelength,
  densityAt,
  fringePosition,
  fringeSpacing,
  incoherentIntensity,
  interferencePhase,
  localizedSlitIntensity,
  sampleIncoherentPosition,
  sampleLocalizedSlitPosition,
  sampleScreenPosition,
  screenDensityIntegral,
  singleSlitIntensity,
  sinc,
  sincSquared,
  slitCenters,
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

const BASE_GEOMETRY = {
  slitDistance: 18e-6,
  slitWidth: 5e-6,
  wavelength: 200e-12,
  screenDistance: 1,
};

const ONE_SLIT: DoubleSlitParams = { ...BASE_GEOMETRY, slitCount: 1 };
const TWO_SLITS: DoubleSlitParams = { ...BASE_GEOMETRY, slitCount: 2 };
const THREE_SLITS: DoubleSlitParams = { ...BASE_GEOMETRY, slitCount: 3 };
const SCREEN_HALF_WIDTH = 30e-6;
const SPACING = fringeSpacing(
  BASE_GEOMETRY.screenDistance,
  BASE_GEOMETRY.wavelength,
  BASE_GEOMETRY.slitDistance,
);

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

describe('slit geometry', () => {
  it('places N equally spaced slits symmetrically about the axis', () => {
    expect(slitCenters(1, 18e-6)).toEqual([0]);
    expect(slitCenters(2, 18e-6)).toEqual([-9e-6, 9e-6]);
    expect(slitCenters(3, 18e-6)).toEqual([-18e-6, 0, 18e-6]);
  });

  it('rejects invalid slit counts and spacing', () => {
    expect(() => slitCenters(0, 18e-6)).toThrow(RangeError);
    expect(() => slitCenters(1.5, 18e-6)).toThrow(RangeError);
    expect(() => slitCenters(2, 0)).toThrow(RangeError);
  });
});

describe('single-slit diffraction envelope (N = 1)', () => {
  it('has a unit central maximum and even symmetry', () => {
    expect(singleSlitIntensity(0, ONE_SLIT)).toBeCloseTo(1, 12);
    expect(singleSlitIntensity(7e-6, ONE_SLIT)).toBeCloseTo(
      singleSlitIntensity(-7e-6, ONE_SLIT),
      12,
    );
  });

  it('vanishes at the analytic first minimum sin(theta) = lambda / a', () => {
    const sinTheta = ONE_SLIT.wavelength / ONE_SLIT.slitWidth;
    const yZero =
      (ONE_SLIT.screenDistance * sinTheta) /
      Math.sqrt(1 - sinTheta * sinTheta);
    expect(singleSlitIntensity(yZero, ONE_SLIT)).toBeCloseTo(0, 12);
  });

  it('is the full one-path distribution for a single slit', () => {
    const y = 4e-6;
    expect(coherentIntensity(y, ONE_SLIT)).toBeCloseTo(
      singleSlitIntensity(y, ONE_SLIT),
      12,
    );
    expect(densityAt(y, ONE_SLIT, 'single')).toBeCloseTo(
      singleSlitIntensity(y, ONE_SLIT),
      12,
    );
    expect(incoherentIntensity(y, ONE_SLIT)).toBeCloseTo(
      singleSlitIntensity(y, ONE_SLIT),
      12,
    );
  });

  it('rejects invalid geometry including a >= d for multi-slit barriers', () => {
    expect(() =>
      singleSlitIntensity(0, { ...TWO_SLITS, slitWidth: 0 }),
    ).toThrow(RangeError);
    expect(() =>
      singleSlitIntensity(0, { ...TWO_SLITS, slitWidth: 18e-6 }),
    ).toThrow(RangeError);
    expect(() =>
      singleSlitIntensity(0, { ...TWO_SLITS, slitCount: 0 }),
    ).toThrow(RangeError);
  });
});

describe('coherent N-slit interference', () => {
  it('has a unit central maximum directly opposite the barrier midpoint', () => {
    expect(coherentIntensity(0, TWO_SLITS)).toBeCloseTo(1, 12);
    expect(coherentIntensity(0, THREE_SLITS)).toBeCloseTo(1, 12);
  });

  it('matches the exact two-slit Fraunhofer formula I(theta)', () => {
    for (const y of [-24e-6, -9e-6, -2e-6, 0, 3e-6, 11e-6, 27e-6]) {
      const sinTheta =
        y / Math.hypot(y, TWO_SLITS.screenDistance);
      const envelope = sincSquared(
        (Math.PI * TWO_SLITS.slitWidth * sinTheta) / TWO_SLITS.wavelength,
      );
      const interference = Math.cos(
        (Math.PI * TWO_SLITS.slitDistance * sinTheta) / TWO_SLITS.wavelength,
      );
      const expected = envelope * interference * interference;
      expect(coherentIntensity(y, TWO_SLITS)).toBeCloseTo(expected, 12);
    }
  });

  it('places principal maxima at the fringe spacing L lambda / d', () => {
    expect(SPACING).toBeCloseTo(11.11111111111111e-6, 15);
    for (const params of [TWO_SLITS, THREE_SLITS]) {
      expect(coherentIntensity(SPACING, params)).toBeCloseTo(
        singleSlitIntensity(SPACING, params),
        3,
      );
      expect(coherentIntensity(SPACING, params)).toBeGreaterThan(0.7);
      expect(coherentIntensity(-SPACING, params)).toBeCloseTo(
        coherentIntensity(SPACING, params),
        12,
      );
    }
  });

  it('has a dark fringe at half the spacing for two slits', () => {
    expect(coherentIntensity(SPACING / 2, TWO_SLITS)).toBeLessThan(1e-3);
    expect(interferencePhase(SPACING / 2, TWO_SLITS)).toBeCloseTo(Math.PI, 1);
  });

  it('produces a nonzero secondary maximum between principal maxima for three slits', () => {
    const between = coherentIntensity(SPACING / 2, THREE_SLITS);
    expect(between).toBeGreaterThan(0.05);
    expect(between).toBeLessThan(
      coherentIntensity(SPACING, THREE_SLITS),
    );
    // Two slits cancel at the midpoint; three slits do not.
    expect(between).toBeGreaterThan(
      20 * coherentIntensity(SPACING / 2, TWO_SLITS),
    );
  });

  it('narrows the principal maxima as the path count grows', () => {
    const shoulder = coherentIntensity(SPACING / 4, TWO_SLITS);
    expect(coherentIntensity(SPACING / 4, THREE_SLITS)).toBeLessThan(
      0.5 * shoulder,
    );
  });

  it('works for the three-slit general amplitude sum', () => {
    // At the second-order principal maximum δ = 4π all three paths add in phase.
    expect(coherentIntensity(2 * SPACING, THREE_SLITS)).toBeCloseTo(
      singleSlitIntensity(2 * SPACING, THREE_SLITS),
      2,
    );
    expect(fringePosition(2, 1, 200e-12, 18e-6)).toBeCloseTo(2 * SPACING, 18);
  });

  it('scales fringe spacing linearly with lambda and inversely with d', () => {
    const base = fringeSpacing(1, 200e-12, 18e-6);
    expect(fringeSpacing(1, 400e-12, 18e-6)).toBeCloseTo(2 * base, 18);
    expect(fringeSpacing(1, 200e-12, 9e-6)).toBeCloseTo(2 * base, 18);
  });

  it('shows five principal maxima in the default ±30 µm screen', () => {
    expect(visibleFringeCount(SCREEN_HALF_WIDTH, 1, 200e-12, 18e-6)).toBe(5);
  });

  it('rejects non-positive inputs', () => {
    expect(() => fringeSpacing(0, 200e-12, 18e-6)).toThrow(RangeError);
    expect(() => fringeSpacing(1, 0, 18e-6)).toThrow(RangeError);
    expect(() => fringeSpacing(1, 200e-12, 0)).toThrow(RangeError);
  });
});

describe('incoherent measured multi-slit density', () => {
  it('equals the sum of independent localized envelopes with no cross term', () => {
    const y = 4e-6;
    const d = TWO_SLITS.slitDistance;
    const expectedTwo =
      localizedSlitIntensity(y, d, -d / 2) +
      localizedSlitIntensity(y, d, d / 2);
    expect(incoherentIntensity(y, TWO_SLITS)).toBeCloseTo(expectedTwo, 12);

    const expectedThree =
      localizedSlitIntensity(y, d, -d) +
      localizedSlitIntensity(y, d, 0) +
      localizedSlitIntensity(y, d, d);
    expect(incoherentIntensity(y, THREE_SLITS)).toBeCloseTo(expectedThree, 12);
  });

  it('accumulates two independent clumps behind the two slits, not at the centre', () => {
    const d = TWO_SLITS.slitDistance;
    const rightPeak = incoherentIntensity(d / 2, TWO_SLITS);
    const leftPeak = incoherentIntensity(-d / 2, TWO_SLITS);
    const center = incoherentIntensity(0, TWO_SLITS);
    expect(rightPeak).toBeCloseTo(1, 2);
    expect(leftPeak).toBeCloseTo(rightPeak, 12);
    expect(center).toBeLessThan(0.05);
    expect(center).toBeLessThan(0.1 * rightPeak);
  });

  it('accumulates three independent clumps behind the three slits', () => {
    const d = THREE_SLITS.slitDistance;
    expect(incoherentIntensity(-d, THREE_SLITS)).toBeCloseTo(1, 2);
    expect(incoherentIntensity(0, THREE_SLITS)).toBeCloseTo(1, 2);
    expect(incoherentIntensity(d, THREE_SLITS)).toBeCloseTo(1, 2);
    // Midway between adjacent slit projections the clumps are well separated.
    expect(incoherentIntensity(d / 2, THREE_SLITS)).toBeLessThan(0.05);
    expect(incoherentIntensity(-d / 2, THREE_SLITS)).toBeLessThan(0.05);
  });

  it('is symmetric and depends on d through the envelope width', () => {
    expect(incoherentIntensity(5e-6, THREE_SLITS)).toBeCloseTo(
      incoherentIntensity(-5e-6, THREE_SLITS),
      12,
    );
    expect(DECOUPLED_ENVELOPE_SIGMA_RATIO).toBeGreaterThan(0);
    expect(() =>
      incoherentIntensity(0, { ...TWO_SLITS, slitWidth: 20e-6 }),
    ).toThrow(RangeError);
  });

  it('removes the coherent cross-term enhancement for two slits', () => {
    expect(coherentIntensity(0, TWO_SLITS)).toBeGreaterThan(
      20 * incoherentIntensity(0, TWO_SLITS),
    );
    expect(densityAt(0, TWO_SLITS, 'coherent')).toBeCloseTo(1, 12);
    expect(densityAt(0, TWO_SLITS, 'decoupled')).toBeLessThan(0.05);
  });

  it('differs from the three-slit coherent pattern between clumps', () => {
    const d = THREE_SLITS.slitDistance;
    expect(densityAt(d / 2, THREE_SLITS, 'decoupled')).toBeLessThan(0.05);
    expect(densityAt(d / 2, THREE_SLITS, 'coherent')).toBeGreaterThan(
      2 * densityAt(d / 2, THREE_SLITS, 'decoupled'),
    );
  });
});

describe('Born-rule sampling and normalization', () => {
  it('samples two-slit coherent impacts with the expected fringe harmonic', () => {
    const rng = mulberry32(12345);
    const samples = 5000;
    let sumCos = 0;
    let sumSin = 0;
    for (let i = 0; i < samples; i += 1) {
      const y = sampleScreenPosition(
        rng,
        SCREEN_HALF_WIDTH,
        TWO_SLITS,
        'coherent',
      );
      expect(Math.abs(y)).toBeLessThanOrEqual(SCREEN_HALF_WIDTH);
      sumCos += Math.cos((2 * Math.PI * y) / SPACING);
      sumSin += Math.sin((2 * Math.PI * y) / SPACING);
    }
    // p(y) ∝ cos^2(pi y / spacing) has E[cos(2 pi y / spacing)] ≈ 1/2.
    expect(sumCos / samples).toBeGreaterThan(0.3);
    expect(Math.abs(sumSin / samples)).toBeLessThan(0.08);
  });

  it('samples three-slit coherent impacts with principal-peak enhancement', () => {
    const rng = mulberry32(2026);
    const samples = 6000;
    let nearPrincipal = 0;
    let nearBetween = 0;
    for (let i = 0; i < samples; i += 1) {
      const y = sampleScreenPosition(
        rng,
        SCREEN_HALF_WIDTH,
        THREE_SLITS,
        'coherent',
      );
      expect(Math.abs(y)).toBeLessThanOrEqual(SCREEN_HALF_WIDTH);
      const phase = Math.abs(y) / SPACING;
      if (phase < 0.15) nearPrincipal += 1;
      else if (Math.abs(phase - 0.5) < 0.15) nearBetween += 1;
    }
    expect(nearPrincipal).toBeGreaterThan(nearBetween);
  });

  it('samples incoherent impacts into distinct clumps and labels each branch', () => {
    const rng = mulberry32(99);
    const d = THREE_SLITS.slitDistance;
    const centers = slitCenters(3, d);
    const counts = [0, 0, 0];
    const sigma = 0.16 * d;
    const branchSums = [0, 0, 0];
    const samples = 3000;
    let farFromCenter = 0;
    for (let i = 0; i < samples; i += 1) {
      const { screenY, slitIndex } = sampleIncoherentPosition(
        rng,
        SCREEN_HALF_WIDTH,
        THREE_SLITS,
      );
      counts[slitIndex]! += 1;
      branchSums[slitIndex]! += screenY;
      if (Math.abs(screenY - centers[slitIndex]!) > 4 * sigma) {
        farFromCenter += 1;
      }
    }
    expect(farFromCenter / samples).toBeLessThan(0.005);
    for (let index = 0; index < centers.length; index += 1) {
      expect(counts[index]! / samples).toBeGreaterThan(0.27);
      expect(counts[index]! / samples).toBeLessThan(0.39);
      expect(branchSums[index]! / counts[index]!).toBeCloseTo(
        centers[index]!,
        5,
      );
    }
  });

  it('samples two-slit decohered impacts behind the slits, suppressed at centre', () => {
    const rng = mulberry32(7);
    const d = TWO_SLITS.slitDistance;
    let left = 0;
    let right = 0;
    let central = 0;
    let branchSumLeft = 0;
    let branchSumRight = 0;
    const samples = 4000;
    for (let i = 0; i < samples; i += 1) {
      const { screenY, slitIndex } = sampleIncoherentPosition(
        rng,
        SCREEN_HALF_WIDTH,
        TWO_SLITS,
      );
      if (Math.abs(screenY) < 0.04 * d) central += 1;
      if (screenY > 0) right += 1;
      else left += 1;
      if (slitIndex === 0) branchSumLeft += screenY;
      else branchSumRight += screenY;
    }
    expect(central / samples).toBeLessThan(0.02);
    expect(Math.abs(left - right) / samples).toBeLessThan(0.06);
    expect(branchSumLeft / left).toBeLessThan(-0.4 * d);
    expect(branchSumRight / right).toBeGreaterThan(0.4 * d);
  });

  it('samples definite-slit positions centered on each slit projection', () => {
    const rng = mulberry32(42);
    const d = TWO_SLITS.slitDistance;
    let sumRight = 0;
    let sumLeft = 0;
    const samples = 1500;
    for (let i = 0; i < samples; i += 1) {
      sumRight += sampleLocalizedSlitPosition(rng, SCREEN_HALF_WIDTH, d, d / 2);
      sumLeft += sampleLocalizedSlitPosition(rng, SCREEN_HALF_WIDTH, d, -d / 2);
    }
    expect(sumRight / samples).toBeGreaterThan(d / 2 - 1.5e-6);
    expect(sumRight / samples).toBeLessThan(d / 2 + 1.5e-6);
    expect(sumLeft / samples).toBeGreaterThan(-d / 2 - 1.5e-6);
    expect(sumLeft / samples).toBeLessThan(-d / 2 + 1.5e-6);
  });

  it('rejects invalid sampling inputs', () => {
    const rng = mulberry32(1);
    expect(() =>
      sampleScreenPosition(rng, 0, TWO_SLITS, 'coherent'),
    ).toThrow(RangeError);
    expect(() =>
      sampleScreenPosition(rng, 1, { ...TWO_SLITS, wavelength: 0 }, 'single'),
    ).toThrow(RangeError);
    expect(() => sampleLocalizedSlitPosition(rng, 1, 18e-6, NaN)).toThrow(
      RangeError,
    );
  });

  it('numerically integrates the normalized densities over the screen', () => {
    const single = screenDensityIntegral(
      'single',
      SCREEN_HALF_WIDTH,
      ONE_SLIT,
    );
    const two = screenDensityIntegral(
      'coherent',
      SCREEN_HALF_WIDTH,
      TWO_SLITS,
    );
    const three = screenDensityIntegral(
      'coherent',
      SCREEN_HALF_WIDTH,
      THREE_SLITS,
    );
    const decoupled = screenDensityIntegral(
      'decoupled',
      SCREEN_HALF_WIDTH,
      TWO_SLITS,
    );
    for (const integral of [single, two, three, decoupled]) {
      expect(integral).toBeGreaterThan(0);
    }
    // A wider screen captures more of every positive density.
    expect(
      screenDensityIntegral('coherent', 2 * SCREEN_HALF_WIDTH, THREE_SLITS),
    ).toBeGreaterThan(three);
    expect(
      screenDensityIntegral('decoupled', 2 * SCREEN_HALF_WIDTH, TWO_SLITS),
    ).toBeGreaterThan(decoupled);
  });
});
