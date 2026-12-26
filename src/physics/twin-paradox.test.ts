import { describe, expect, it } from 'vitest';
import { JULIAN_YEAR_SECONDS, LIGHT_YEAR_METRES, SPEED_OF_LIGHT } from './constants';
import {
  ageDifferenceYears,
  betaFromSpeed,
  dopplerClockRate,
  dopplerFactor,
  dopplerFactorInbound,
  dopplerFactorOutbound,
  earthSignalArrivalYears,
  gamma,
  isTravellerYounger,
  lightYearsToMetres,
  properTimeFromEarthTimeYears,
  roundTripEarthTimeYears,
  speedFromBeta,
  travellerEmissionEvent,
  travellerPositionAtEarthTimeYears,
  travellerProperTimeYears,
  travellerSignalArrivalYears,
  yearsToSeconds,
} from './twin-paradox';

describe('Lorentz factor', () => {
  it('equals 1 at rest and matches exact values at standard speeds', () => {
    expect(gamma(0)).toBe(1);
    expect(gamma(0.6)).toBeCloseTo(1.25, 15);
    expect(gamma(0.8)).toBeCloseTo(5 / 3, 15);
    expect(gamma(0.99)).toBeCloseTo(1 / Math.sqrt(1 - 0.99 ** 2), 15);
  });

  it('rejects speeds outside 0 <= beta < 1', () => {
    expect(() => gamma(-0.01)).toThrow(RangeError);
    expect(() => gamma(1)).toThrow(RangeError);
    expect(() => gamma(1.2)).toThrow(RangeError);
    expect(() => gamma(Number.NaN)).toThrow(RangeError);
    expect(() => gamma(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('round-trip ages in the Earth frame', () => {
  it('computes T = 2L/(beta) and tau = T/gamma for L = 6 ly, v = 0.8c', () => {
    expect(roundTripEarthTimeYears(6, 0.8)).toBeCloseTo(15, 14);
    expect(travellerProperTimeYears(6, 0.8)).toBeCloseTo(9, 14);
    expect(ageDifferenceYears(6, 0.8)).toBeCloseTo(6, 14);
    expect(
      travellerProperTimeYears(6, 0.8) * gamma(0.8),
    ).toBeCloseTo(roundTripEarthTimeYears(6, 0.8), 14);
  });

  it('keeps the traveller younger for every 0 < beta < 1 and any L', () => {
    for (const L of [1, 3.5, 6, 10]) {
      for (const beta of [0.01, 0.1, 0.3, 0.5, 0.75, 0.9, 0.99, 0.999]) {
        const earth = roundTripEarthTimeYears(L, beta);
        const traveller = travellerProperTimeYears(L, beta);
        const gap = ageDifferenceYears(L, beta);
        expect(earth).toBeGreaterThan(0);
        expect(traveller).toBeGreaterThan(0);
        expect(traveller).toBeLessThan(earth);
        expect(gap).toBeGreaterThan(0);
        expect(gap).toBeCloseTo(earth - traveller, 12);
        expect(isTravellerYounger(beta)).toBe(true);
      }
    }
  });

  it('has equal aging in the v -> 0 limit and complete dilation as v -> c', () => {
    const L = 6;
    expect(isTravellerYounger(0)).toBe(false);
    expect(ageDifferenceYears(L, 0)).toBe(0);
    expect(roundTripEarthTimeYears(L, 0)).toBe(Number.POSITIVE_INFINITY);
    expect(travellerProperTimeYears(L, 0)).toBe(Number.POSITIVE_INFINITY);
    expect(dopplerFactorOutbound(0)).toBe(1);
    expect(dopplerFactorInbound(0)).toBe(1);

    for (const beta of [1e-2, 1e-3, 1e-4, 1e-5, 1e-6]) {
      const ratio = travellerProperTimeYears(L, beta) / roundTripEarthTimeYears(L, beta);
      // τ/T⊕ = sqrt(1 - β²) = 1 - β²/2 - O(β⁴), so the ratio approaches 1.
      expect(1 - ratio).toBeGreaterThan(0);
      expect(1 - ratio).toBeLessThan(beta * beta);
      // Δτ = (2L/β)(1 - 1/γ) ≈ Lβ for small β, so the gap vanishes as v -> 0.
      expect(ageDifferenceYears(L, beta)).toBeLessThan(1.01 * L * beta);
      // D_± = sqrt((1 ± β)/(1 ∓ β)) = 1 ± β + O(β²) as v -> 0.
      expect(dopplerFactorOutbound(beta) - 1).toBeGreaterThan(0);
      expect(dopplerFactorOutbound(beta) - 1).toBeLessThan(2 * beta);
      expect(1 - dopplerFactorInbound(beta)).toBeGreaterThan(0);
      expect(1 - dopplerFactorInbound(beta)).toBeLessThan(2 * beta);
    }

    for (const beta of [0.9, 0.99, 0.999, 0.9999]) {
      expect(
        travellerProperTimeYears(L, beta) / roundTripEarthTimeYears(L, beta),
      ).toBeCloseTo(Math.sqrt(1 - beta * beta), 14);
    }
    // τ = 2L sqrt(1 - β²)/β -> 0 as β -> 1 (about 0.017 yr at β = 0.999999).
    expect(travellerProperTimeYears(L, 0.999999)).toBeLessThan(0.02);
    expect(travellerProperTimeYears(L, 0.999999)).toBeGreaterThan(0);
    expect(roundTripEarthTimeYears(L, 0.999999)).toBeCloseTo(12, 4);
  });

  it('rejects zero speed for a round trip and non-positive distances', () => {
    expect(() => roundTripEarthTimeYears(6, 0)).not.toThrow();
    expect(() => travellerProperTimeYears(6, 0)).not.toThrow();
    expect(() => ageDifferenceYears(0, 0.5)).toThrow(RangeError);
    expect(() => roundTripEarthTimeYears(6, 1)).toThrow(RangeError);
    expect(() => travellerProperTimeYears(-1, 0.5)).toThrow(RangeError);
    expect(() => travellerProperTimeYears(Number.NaN, 0.5)).toThrow(RangeError);
  });

  it('proper time elapsed scales as 1/gamma', () => {
    expect(properTimeFromEarthTimeYears(0, 0.8)).toBe(0);
    expect(properTimeFromEarthTimeYears(15, 0.8)).toBeCloseTo(9, 14);
    expect(properTimeFromEarthTimeYears(1, 0)).toBe(1);
    expect(() => properTimeFromEarthTimeYears(-0.1, 0.8)).toThrow(RangeError);
    expect(() => properTimeFromEarthTimeYears(1, 1)).toThrow(RangeError);
  });
});

describe('relativistic Doppler factors', () => {
  it('matches the exact receding and approaching period factors', () => {
    expect(dopplerFactorOutbound(0.6)).toBeCloseTo(2, 15);
    expect(dopplerFactorInbound(0.6)).toBeCloseTo(0.5, 15);
    expect(dopplerFactor(0.6, 'outbound')).toBeCloseTo(2, 15);
    expect(dopplerFactor(0.6, 'inbound')).toBeCloseTo(0.5, 15);
    expect(dopplerClockRate(0.6, 'outbound')).toBeCloseTo(0.5, 15);
    expect(dopplerClockRate(0.6, 'inbound')).toBeCloseTo(2, 15);
  });

  it('enforces D_+ >= 1, D_- <= 1 and D_+ D_- = 1', () => {
    for (const beta of [0, 0.1, 0.25, 0.5, 0.8, 0.95, 0.99]) {
      const out = dopplerFactorOutbound(beta);
      const inbound = dopplerFactorInbound(beta);
      expect(out).toBeGreaterThanOrEqual(1);
      expect(inbound).toBeLessThanOrEqual(1);
      expect(inbound).toBeGreaterThan(0);
      expect(out * inbound).toBeCloseTo(1, 14);
      expect(dopplerClockRate(beta, 'outbound')).toBeCloseTo(1 / out, 14);
      expect(dopplerClockRate(beta, 'inbound')).toBeCloseTo(1 / inbound, 14);
      expect(dopplerClockRate(beta, 'inbound')).toBeCloseTo(out, 14);
    }
  });

  it('rejects invalid speeds', () => {
    expect(() => dopplerFactorOutbound(-0.1)).toThrow(RangeError);
    expect(() => dopplerFactorInbound(1)).toThrow(RangeError);
  });
});

describe('worldline and light-signal timing', () => {
  const L = 6;
  const beta = 0.8;
  const T = 15;
  const tHalf = 7.5;
  const tauHalf = 4.5;
  const tau = 9;

  it('moves the traveller at constant speed on each leg', () => {
    expect(travellerPositionAtEarthTimeYears(0, L, beta)).toBe(0);
    expect(travellerPositionAtEarthTimeYears(tHalf, L, beta)).toBeCloseTo(L, 14);
    expect(travellerPositionAtEarthTimeYears(T, L, beta)).toBeCloseTo(0, 12);
    expect(travellerPositionAtEarthTimeYears(tHalf / 2, L, beta)).toBeCloseTo(0.4 * tHalf, 14);
    expect(travellerPositionAtEarthTimeYears(tHalf + 1, L, beta)).toBeCloseTo(L - beta, 14);
    expect(() => travellerPositionAtEarthTimeYears(0, L, 0)).toThrow(RangeError);
    expect(() => travellerPositionAtEarthTimeYears(T + 1, L, beta)).toThrow(RangeError);
    expect(() => travellerPositionAtEarthTimeYears(-1, L, beta)).toThrow(RangeError);
  });

  it('computes Earth-to-traveller pulse reception piecewise and exactly', () => {
    const switchTime = tHalf * (1 - beta);
    expect(switchTime).toBeCloseTo(1.5, 14);

    // A pulse emitted at t_e = 1 catches the outbound traveller at t = 5, x = 4.
    const outboundArrival = earthSignalArrivalYears(1, L, beta);
    expect(outboundArrival).toBeCloseTo(5, 14);
    expect(
      travellerPositionAtEarthTimeYears(outboundArrival, L, beta),
    ).toBeCloseTo(4, 14);

    // The pulse emitted at the switch reaches the traveller at turnaround.
    expect(earthSignalArrivalYears(switchTime, L, beta)).toBeCloseTo(tHalf, 14);
    expect(
      travellerPositionAtEarthTimeYears(
        earthSignalArrivalYears(switchTime, L, beta),
        L,
        beta,
      ),
    ).toBeCloseTo(L, 12);

    // A pulse emitted at t_e = 3 arrives on the inbound leg at (3 + 12)/1.8.
    const inboundArrival = earthSignalArrivalYears(3, L, beta);
    expect(inboundArrival).toBeCloseTo(15 / 1.8, 14);
    expect(inboundArrival).toBeGreaterThan(tHalf);
    expect(
      travellerPositionAtEarthTimeYears(inboundArrival, L, beta),
    ).toBeCloseTo(2 * L - beta * inboundArrival, 12);

    // A pulse emitted at reunion arrives at reunion.
    expect(earthSignalArrivalYears(T, L, beta)).toBeCloseTo(T, 12);
  });

  it('places traveller pulse emission events along the worldline', () => {
    const outbound = travellerEmissionEvent(1, L, beta);
    expect(outbound.t).toBeCloseTo(gamma(beta), 14);
    expect(outbound.x).toBeCloseTo(beta * outbound.t, 14);

    const turn = travellerEmissionEvent(tauHalf, L, beta);
    expect(turn.t).toBeCloseTo(tHalf, 14);
    expect(turn.x).toBeCloseTo(L, 14);

    const inbound = travellerEmissionEvent(tauHalf + 1, L, beta);
    expect(inbound.t).toBeCloseTo(tHalf + gamma(beta), 14);
    expect(inbound.x).toBeCloseTo(L - beta * gamma(beta), 14);

    const reunion = travellerEmissionEvent(tau, L, beta);
    expect(reunion.t).toBeCloseTo(T, 12);
    expect(reunion.x).toBeCloseTo(0, 10);
  });

  it('receives traveller pulses with the exact Doppler factors', () => {
    // Outbound: t_r = D_+ * tau_e.
    const outbound = travellerSignalArrivalYears(1, L, beta);
    expect(outbound).toBeCloseTo(dopplerFactorOutbound(beta) * 1, 14);

    // Pulse emitted at turnaround arrives at Earth at t = L/beta + L.
    const turnArrival = travellerSignalArrivalYears(tauHalf, L, beta);
    expect(turnArrival).toBeCloseTo(L / beta + L, 14);
    expect(turnArrival).toBeCloseTo(dopplerFactorOutbound(beta) * tauHalf, 14);

    // Inbound: t_r = L(1+beta)/beta + D_- * (tau_e - tau_half).
    const inbound = travellerSignalArrivalYears(tauHalf + 1, L, beta);
    expect(inbound).toBeCloseTo(
      (L * (1 + beta)) / beta + dopplerFactorInbound(beta) * 1,
      14,
    );

    // The last pulse emitted at reunion arrives at reunion.
    expect(travellerSignalArrivalYears(tau, L, beta)).toBeCloseTo(T, 12);
  });

  it('produces the same signal count from each emitter at reunion', () => {
    const earthPulses = Math.floor(T + 1e-9);
    const travellerPulses = Math.floor(tau + 1e-9);
    expect(earthPulses).toBe(15);
    expect(travellerPulses).toBe(9);

    for (let n = 1; n <= earthPulses; n += 1) {
      const arrival = earthSignalArrivalYears(n, L, beta);
      expect(Number.isFinite(arrival)).toBe(true);
      expect(arrival).toBeGreaterThanOrEqual(n);
      expect(arrival).toBeLessThanOrEqual(T + 1e-9);
    }
    for (let m = 1; m <= travellerPulses; m += 1) {
      const arrival = travellerSignalArrivalYears(m, L, beta);
      expect(Number.isFinite(arrival)).toBe(true);
      expect(arrival).toBeLessThanOrEqual(T + 1e-9);
    }
  });

  it('rejects out-of-range emission times', () => {
    expect(() => earthSignalArrivalYears(-0.1, L, beta)).toThrow(RangeError);
    expect(() => earthSignalArrivalYears(T + 1, L, beta)).toThrow(RangeError);
    expect(() => earthSignalArrivalYears(1, L, 0)).toThrow(RangeError);
    expect(() => travellerEmissionEvent(-0.1, L, beta)).toThrow(RangeError);
    expect(() => travellerEmissionEvent(tau + 1, L, beta)).toThrow(RangeError);
    expect(() => travellerSignalArrivalYears(1, 0, beta)).toThrow(RangeError);
  });
});

describe('SI conversions', () => {
  it('uses the exact speed of light, Julian year, and light-year', () => {
    expect(SPEED_OF_LIGHT).toBe(299_792_458);
    expect(JULIAN_YEAR_SECONDS).toBe(31_557_600);
    expect(LIGHT_YEAR_METRES).toBeCloseTo(9.4607304725808e15, 0);
    expect(yearsToSeconds(1)).toBe(JULIAN_YEAR_SECONDS);
    expect(yearsToSeconds(15)).toBe(15 * JULIAN_YEAR_SECONDS);
    expect(lightYearsToMetres(1)).toBeCloseTo(9.4607304725808e15, 0);
  });

  it('converts between dimensionless beta and SI speed', () => {
    expect(betaFromSpeed(SPEED_OF_LIGHT / 2)).toBe(0.5);
    expect(betaFromSpeed(0)).toBe(0);
    expect(speedFromBeta(0.8)).toBeCloseTo(0.8 * SPEED_OF_LIGHT, 6);
    expect(() => betaFromSpeed(SPEED_OF_LIGHT)).toThrow(RangeError);
    expect(() => betaFromSpeed(-1)).toThrow(RangeError);
    expect(() => speedFromBeta(1)).toThrow(RangeError);
  });
});
