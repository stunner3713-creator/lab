import { describe, expect, it } from 'vitest';
import {
  PAGE_TIME,
  PAGE_TIME_ENTROPY,
  bhEntropyRelative,
  computePageTime,
  evaporationState,
  hawkingLuminosityRelative,
  hawkingRadiationEntropyRelative,
  horizonRadiusRelative,
  massFraction,
  pageCurveRelative,
  radiationEntropyRelative,
  temperatureRelative,
} from './black-hole-information';

const close = (a: number, b: number, digits = 12) =>
  expect(a).toBeCloseTo(b, digits);

describe('Schwarzschild evaporation profile', () => {
  it('follows M(tau) = M0 (1 - tau)^(1/3) with normalized M0 = 1', () => {
    close(massFraction(0), 1);
    close(massFraction(1), 0);
    close(massFraction(0.5), Math.cbrt(0.5));
    close(massFraction(0.875), 0.5);
    // M^3 = 1 - tau exactly.
    for (let i = 0; i <= 20; i += 1) {
      const tau = i / 20;
      const mass = massFraction(tau);
      close(mass * mass * mass, 1 - tau);
    }
  });

  it('shrinks the horizon radius proportionally to mass', () => {
    for (let i = 0; i <= 10; i += 1) {
      const tau = i / 10;
      close(horizonRadiusRelative(tau), massFraction(tau));
    }
  });

  it('has temperature T proportional to 1/M and diverges at complete evaporation', () => {
    close(temperatureRelative(0), 1);
    close(temperatureRelative(0.875), 2);
    close(temperatureRelative(0.5), 1 / Math.cbrt(0.5));
    expect(temperatureRelative(1)).toBe(Number.POSITIVE_INFINITY);
    for (let i = 0; i < 10; i += 1) {
      const tau = i / 10;
      close(temperatureRelative(tau) * massFraction(tau), 1);
      expect(temperatureRelative(tau)).toBeGreaterThanOrEqual(1);
    }
  });

  it('has Bekenstein-Hawking entropy S proportional to M^2', () => {
    close(bhEntropyRelative(0), 1);
    close(bhEntropyRelative(1), 0);
    close(bhEntropyRelative(0.5), Math.cbrt(0.25));
    close(bhEntropyRelative(0.875), 0.25);
    for (let i = 0; i <= 20; i += 1) {
      const tau = i / 20;
      close(bhEntropyRelative(tau), massFraction(tau) ** 2);
      close(bhEntropyRelative(tau), (1 - tau) ** (2 / 3));
    }
  });

  it('has luminosity proportional to 1/M^2 and diverges at the end', () => {
    close(hawkingLuminosityRelative(0), 1);
    close(hawkingLuminosityRelative(0.875), 4);
    expect(hawkingLuminosityRelative(1)).toBe(Number.POSITIVE_INFINITY);
  });

  it('rejects progress outside [0, 1]', () => {
    expect(() => massFraction(-0.01)).toThrow(RangeError);
    expect(() => massFraction(1.01)).toThrow(RangeError);
    expect(() => massFraction(Number.NaN)).toThrow(RangeError);
    expect(() => pageCurveRelative(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('radiation entropy and the schematic Page curve', () => {
  it('rises monotonically on the Hawking branch from 0 to 1', () => {
    expect(hawkingRadiationEntropyRelative(0)).toBe(0);
    expect(hawkingRadiationEntropyRelative(1)).toBe(1);
    let previous = -1;
    for (let i = 0; i <= 100; i += 1) {
      const value = hawkingRadiationEntropyRelative(i / 100);
      expect(value).toBeGreaterThan(previous);
      previous = value;
    }
  });

  it('defines the Page curve as the minimum of Hawking and BH entropies', () => {
    for (let i = 0; i <= 100; i += 1) {
      const tau = i / 100;
      expect(pageCurveRelative(tau)).toBe(
        Math.min(hawkingRadiationEntropyRelative(tau), bhEntropyRelative(tau)),
      );
      expect(radiationEntropyRelative(tau, 'unitary')).toBe(pageCurveRelative(tau));
      expect(radiationEntropyRelative(tau, 'hawking')).toBe(
        hawkingRadiationEntropyRelative(tau),
      );
    }
  });

  it('rises before the Page time and falls to zero after it', () => {
    expect(PAGE_TIME).toBeGreaterThan(0.5);
    expect(PAGE_TIME).toBeLessThan(0.65);
    let previous = -1;
    for (let i = 0; i <= 50; i += 1) {
      const value = pageCurveRelative((i / 50) * PAGE_TIME);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
    expect(pageCurveRelative(PAGE_TIME)).toBeGreaterThan(0.5);
    for (let i = 0; i <= 50; i += 1) {
      if (i === 0 || i === 50) continue;
      const tau = PAGE_TIME + ((1 - PAGE_TIME) * i) / 50;
      expect(pageCurveRelative(tau)).toBeLessThanOrEqual(PAGE_TIME_ENTROPY + 1e-12);
    }
    expect(pageCurveRelative(1)).toBe(0);
  });

  it('computes the Page time from the exact crossing of the two entropies', () => {
    const crossing = computePageTime();
    close(crossing, PAGE_TIME);
    close(hawkingRadiationEntropyRelative(crossing), bhEntropyRelative(crossing), 10);
    close(hawkingRadiationEntropyRelative(crossing) - bhEntropyRelative(crossing), 0, 10);
    expect(crossing).toBeGreaterThan(0);
    expect(crossing).toBeLessThan(1);
    // Root of tau = (1 - tau)^(2/3), equivalently u^3 + u^2 - 1 = 0 with
    // u = (1 - tau)^(1/3). Independent Newton check.
    const u = massFraction(crossing);
    close(u ** 3 + u ** 2, 1, 10);
    close(crossing, 0.5698402909980533, 9);
    close(PAGE_TIME_ENTROPY, 0.5698402909980533, 9);
  });

  it('reports the active model and all normalized observables together', () => {
    const hawking = evaporationState(0.4, 'hawking');
    const unitary = evaporationState(0.8, 'unitary');
    close(hawking.massFraction, Math.cbrt(0.6));
    close(hawking.radiationEntropyRelative, 0.4);
    close(unitary.massFraction, Math.cbrt(0.2));
    close(unitary.radiationEntropyRelative, bhEntropyRelative(0.8));
    expect(unitary.radiationEntropyRelative).toBeLessThan(
      hawkingRadiationEntropyRelative(0.8),
    );
    expect(hawking.luminosityRelative).toBeGreaterThan(1);
  });
});
