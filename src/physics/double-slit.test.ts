import { describe, expect, it } from 'vitest';
import {
  CLASSICAL_BAND_SIGMA_RATIO,
  classicalBandWidth,
  classicalIntensity,
  deBroglieWavelength,
  fringePosition,
  fringeSpacing,
  interferenceIntensity,
  sampleInterferencePosition,
  sampleWhichWayPosition,
  screenInterferenceIntensity,
  whichWayIntensity,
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
  wavelength: 60e-12,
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

describe('interferenceIntensity', () => {
  const d = 10;
  const lambda = 2;

  it('has a central maximum of 1', () => {
    expect(interferenceIntensity(0, d, lambda)).toBeCloseTo(1, 12);
  });

  it('vanishes at the first minimum sin(theta) = lambda / (2d)', () => {
    const theta = Math.asin(lambda / (2 * d));
    expect(interferenceIntensity(theta, d, lambda)).toBeCloseTo(0, 12);
  });

  it('returns to 1 at the first-order maximum sin(theta) = lambda / d', () => {
    const theta = Math.asin(lambda / d);
    expect(interferenceIntensity(theta, d, lambda)).toBeCloseTo(1, 12);
  });

  it('equals 1/2 when the phase is pi/4', () => {
    const theta = Math.asin(lambda / (4 * d));
    expect(interferenceIntensity(theta, d, lambda)).toBeCloseTo(0.5, 12);
  });

  it('is symmetric in theta', () => {
    const theta = 0.03;
    expect(interferenceIntensity(theta, d, lambda)).toBeCloseTo(
      interferenceIntensity(-theta, d, lambda),
      12,
    );
  });

  it('rejects invalid geometry', () => {
    expect(() => interferenceIntensity(0, 0, lambda)).toThrow(RangeError);
    expect(() => interferenceIntensity(0, d, -1)).toThrow(RangeError);
  });
});

describe('fringeSpacing and fringePosition', () => {
  it('matches the analytic fringe spacing L lambda / d', () => {
    expect(fringeSpacing(1, 500e-9, 1e-3)).toBeCloseTo(5e-4, 15);
    expect(fringeSpacing(2, 500e-9, 1e-3)).toBeCloseTo(1e-3, 15);
  });

  it('scales linearly with L and lambda and inversely with d', () => {
    const base = fringeSpacing(1, 60e-12, 18e-6);
    expect(fringeSpacing(2, 60e-12, 18e-6)).toBeCloseTo(2 * base, 18);
    expect(fringeSpacing(1, 120e-12, 18e-6)).toBeCloseTo(2 * base, 18);
    expect(fringeSpacing(1, 60e-12, 9e-6)).toBeCloseTo(2 * base, 18);
    expect(base).toBeCloseTo(3.3333333333333335e-6, 18);
  });

  it('places order m maxima at m times the fringe spacing', () => {
    const spacing = fringeSpacing(1, 60e-12, 18e-6);
    expect(fringePosition(0, 1, 60e-12, 18e-6)).toBe(0);
    expect(fringePosition(1, 1, 60e-12, 18e-6)).toBeCloseTo(spacing, 18);
    expect(
      fringePosition(3, 1, 60e-12, 18e-6) -
        fringePosition(2, 1, 60e-12, 18e-6),
    ).toBeCloseTo(spacing, 18);
  });

  it('rejects non-positive inputs', () => {
    expect(() => fringeSpacing(0, 60e-12, 18e-6)).toThrow(RangeError);
    expect(() => fringeSpacing(1, 0, 18e-6)).toThrow(RangeError);
    expect(() => fringeSpacing(1, 60e-12, 0)).toThrow(RangeError);
  });
});

describe('screen intensity and sampling', () => {
  it('has a central maximum and first minimum at the analytic screen position', () => {
    expect(screenInterferenceIntensity(0, DEFAULT_PARAMS)).toBeCloseTo(1, 12);

    const thetaZero = Math.asin(
      DEFAULT_PARAMS.wavelength / (2 * DEFAULT_PARAMS.slitDistance),
    );
    const yZero = DEFAULT_PARAMS.screenDistance * Math.tan(thetaZero);
    expect(screenInterferenceIntensity(yZero, DEFAULT_PARAMS)).toBeCloseTo(0, 10);

    const thetaMax = Math.asin(
      DEFAULT_PARAMS.wavelength / DEFAULT_PARAMS.slitDistance,
    );
    const yMax = DEFAULT_PARAMS.screenDistance * Math.tan(thetaMax);
    expect(screenInterferenceIntensity(yMax, DEFAULT_PARAMS)).toBeCloseTo(1, 8);
  });

  it('samples interference positions with the expected cos^2 harmonic content', () => {
    const rng = mulberry32(12345);
    const spacing = fringeSpacing(
      DEFAULT_PARAMS.screenDistance,
      DEFAULT_PARAMS.wavelength,
      DEFAULT_PARAMS.slitDistance,
    );
    const samples = 6000;
    let sumCos = 0;
    let sumSin = 0;

    for (let i = 0; i < samples; i += 1) {
      const y = sampleInterferencePosition(
        rng,
        SCREEN_HALF_WIDTH,
        DEFAULT_PARAMS,
      );
      expect(Math.abs(y)).toBeLessThanOrEqual(SCREEN_HALF_WIDTH);
      sumCos += Math.cos((2 * Math.PI * y) / spacing);
      sumSin += Math.sin((2 * Math.PI * y) / spacing);
    }

    // p(y) proportional to cos^2(pi y / spacing) = (1 + cos(2 pi y / spacing)) / 2.
    // Over an integer number of fringes, E[cos(2 pi y / spacing)] = 1/2.
    expect(sumCos / samples).toBeCloseTo(0.5, 1);
    expect(Math.abs(sumSin / samples)).toBeLessThan(0.03);
  });

  it('rejects invalid sampling inputs', () => {
    const rng = mulberry32(1);
    expect(() => sampleInterferencePosition(rng, 0, DEFAULT_PARAMS)).toThrow(
      RangeError,
    );
    expect(() =>
      sampleInterferencePosition(rng, 1, { ...DEFAULT_PARAMS, wavelength: 0 }),
    ).toThrow(RangeError);
  });
});

describe('classical and which-way distributions', () => {
  const d = 18e-6;

  it('centers each band on its slit projection with width 0.14 d', () => {
    expect(classicalBandWidth(d)).toBeCloseTo(CLASSICAL_BAND_SIGMA_RATIO * d, 18);
    expect(classicalIntensity(d / 2, d, 1)).toBeCloseTo(1, 12);
    expect(classicalIntensity(-d / 2, d, -1)).toBeCloseTo(1, 12);
    expect(classicalIntensity(0, d, 1)).toBeLessThan(0.01);
  });

  it('mixes two equal bands without an interference term', () => {
    expect(whichWayIntensity(d / 2, d)).toBeCloseTo(0.5, 10);
    expect(whichWayIntensity(-d / 2, d)).toBeCloseTo(0.5, 10);
    expect(whichWayIntensity(0, d)).toBeLessThan(0.01);
    expect(whichWayIntensity(3e-6, d)).toBeCloseTo(
      whichWayIntensity(-3e-6, d),
      12,
    );
  });

  it('samples definite-slit impacts near the correct band', () => {
    const rng = mulberry32(42);
    const samples = 2000;
    let sumRight = 0;
    let sumLeft = 0;

    for (let i = 0; i < samples; i += 1) {
      const right = sampleWhichWayPosition(rng, SCREEN_HALF_WIDTH, d, 1);
      const left = sampleWhichWayPosition(rng, SCREEN_HALF_WIDTH, d, -1);
      expect(right).toBeGreaterThan(0);
      expect(left).toBeLessThan(0);
      sumRight += right;
      sumLeft += left;
    }

    expect(sumRight / samples).toBeCloseTo(d / 2, 6);
    expect(sumLeft / samples).toBeCloseTo(-d / 2, 6);
  });

  it('samples the equal mixture symmetrically', () => {
    const rng = mulberry32(7);
    const samples = 2000;
    let sum = 0;
    let positive = 0;

    for (let i = 0; i < samples; i += 1) {
      const y = sampleWhichWayPosition(rng, SCREEN_HALF_WIDTH, d);
      sum += y;
      if (y > 0) positive += 1;
    }

    expect(Math.abs(sum / samples)).toBeLessThan(0.25e-6);
    expect(Math.abs(positive / samples - 0.5)).toBeLessThan(0.04);
  });
});
