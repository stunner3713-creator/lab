import { describe, expect, it } from 'vitest';
import {
  interpolateWaveParams,
  routeWaveAroundText,
  WAVE_CATEGORY_PARAMS,
} from './hero-field';

describe('hero wave text routing', () => {
  const rect = { left: 100, right: 300, top: 80, bottom: 180 };

  it('routes a wave through the text box to its nearest padded edge', () => {
    expect(routeWaveAroundText(180, 120, rect, 14)).toBe(66);
    expect(routeWaveAroundText(180, 160, rect, 14)).toBe(194);
  });

  it('leaves lines outside the text box and transition area unchanged', () => {
    expect(routeWaveAroundText(180, 50, rect, 14)).toBe(50);
    expect(routeWaveAroundText(80, 120, rect, 14)).toBe(120);
  });
});

describe('category wave modes', () => {
  it('defines a distinct reactive profile for all five fields', () => {
    expect(Object.keys(WAVE_CATEGORY_PARAMS)).toEqual([
      'physics',
      'mathematics',
      'computer-science',
      'biology',
      'philosophy',
    ]);
    expect(WAVE_CATEGORY_PARAMS.physics.barrier).toBe(1);
    expect(WAVE_CATEGORY_PARAMS.mathematics.standing).toBe(1);
    expect(WAVE_CATEGORY_PARAMS['computer-science'].packet).toBe(1);
    expect(WAVE_CATEGORY_PARAMS.biology.pulse).toBe(1);
    expect(WAVE_CATEGORY_PARAMS.philosophy.phaseShift).toBeGreaterThan(0);
  });

  it('interpolates amplitude, frequency and damping without flattening', () => {
    const from = WAVE_CATEGORY_PARAMS.physics;
    const to = WAVE_CATEGORY_PARAMS.mathematics;
    const middle = interpolateWaveParams(from, to, 0.5);
    expect(middle.amplitude1).toBeCloseTo((from.amplitude1 + to.amplitude1) / 2);
    expect(middle.frequency1).toBeCloseTo((from.frequency1 + to.frequency1) / 2);
    expect(middle.damping).toBeCloseTo((from.damping + to.damping) / 2);
    expect(middle.amplitude1).toBeGreaterThan(0);
    expect(interpolateWaveParams(from, to, 0)).toEqual(from);
    expect(interpolateWaveParams(from, to, 1)).toEqual(to);
  });
});
