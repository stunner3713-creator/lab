import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  TWIN_PARADOX_BRIEF,
  TWIN_PARADOX_CONFIG,
  TWIN_PARADOX_PARAMETERS,
  TWIN_PARADOX_REFERENCE,
  twinParadoxBanner,
  twinParadoxHint,
  twinParadoxReadouts,
  twinParadoxResult,
} from './twin-paradox';
import { TWIN_PARADOX_LIMITS, formulaStateFor } from '../lib/twin-paradox-state';
import {
  dopplerFactorInbound,
  dopplerFactorOutbound,
  gamma,
} from '../physics/twin-paradox';

function activeLatex(state: { v: number; L: number; signals: boolean }): string[] {
  const values = formulaStateFor(state);
  return TWIN_PARADOX_REFERENCE.formulas
    .filter(
      (formula) =>
        !formula.when ||
        Object.entries(formula.when).every(([key, expected]) => {
          const actual = values[key] ?? '';
          return typeof expected === 'string'
            ? expected === actual
            : expected.includes(actual);
        }),
    )
    .map((formula) => formula.latex);
}

describe('twin paradox instrument configuration', () => {
  it('uses the shared state envelope for speed and distance sliders', () => {
    expect(TWIN_PARADOX_CONFIG.speed).toMatchObject({
      minC: TWIN_PARADOX_LIMITS.v.min,
      maxC: TWIN_PARADOX_LIMITS.v.max,
      stepC: TWIN_PARADOX_LIMITS.v.step,
      defaultC: 0.8,
    });
    expect(TWIN_PARADOX_CONFIG.distance).toMatchObject({
      minLy: 1,
      maxLy: 10,
      stepLy: 1,
      defaultLy: 6,
    });
    expect(TWIN_PARADOX_PARAMETERS.map((parameter) => parameter.key)).toEqual([
      'v',
      'L',
    ]);
    expect(TWIN_PARADOX_PARAMETERS[0]).toMatchObject({
      symbol: 'β',
      unit: 'c',
      value: 0.8,
      decimals: 2,
    });
    expect(TWIN_PARADOX_PARAMETERS[1]).toMatchObject({
      symbol: 'L',
      unit: 'ly',
      value: 6,
      decimals: 0,
    });
  });
});

describe('twin paradox result and readouts', () => {
  it('matches the analytic reunion clocks at the default state', () => {
    const result = twinParadoxResult(0.8, 6);
    expect(result.travelling).toBe(true);
    expect(result.gamma).toBeCloseTo(gamma(0.8), 14);
    expect(result.earthYears).toBeCloseTo(15, 12);
    expect(result.travellerYears).toBeCloseTo(9, 12);
    expect(result.differenceYears).toBeCloseTo(6, 12);
    expect(result.earthSeconds).toBeCloseTo(15 * 31_557_600, 6);
    expect(result.travellerSeconds).toBeCloseTo(9 * 31_557_600, 6);
    expect(result.dopplerOutbound).toBeCloseTo(dopplerFactorOutbound(0.8), 14);
    expect(result.dopplerInbound).toBeCloseTo(dopplerFactorInbound(0.8), 14);
    expect(result.dopplerOutbound).toBeCloseTo(3, 12);
    expect(result.dopplerInbound).toBeCloseTo(1 / 3, 12);
    expect(result.earthPulses).toBe(15);
    expect(result.travellerPulses).toBe(9);
  });

  it('shows a symmetric no-trip state at v = 0', () => {
    const result = twinParadoxResult(0, 6);
    expect(result.travelling).toBe(false);
    expect(result.gamma).toBe(1);
    expect(result.earthYears).toBe(Number.POSITIVE_INFINITY);
    expect(result.travellerYears).toBe(Number.POSITIVE_INFINITY);
    expect(result.differenceYears).toBe(0);
    expect(result.dopplerOutbound).toBe(1);
    expect(result.dopplerInbound).toBe(1);
    expect(result.earthPulses).toBe(0);
    expect(result.travellerPulses).toBe(0);

    const readouts = twinParadoxReadouts({ v: 0, L: 6, signals: true });
    expect(readouts.earth).toContain('∞');
    expect(readouts.traveller).toContain('∞');
    expect(readouts.difference).toBe('Δ = 0.00 yr');
    expect(readouts.differenceSi).toBe('equal ages');
    expect(readouts.doppler).toBe('out ×1.00 · in ×1.00');
    expect(readouts.trip).toContain('no round trip');
  });

  it('formats monospace live readouts from state', () => {
    const readouts = twinParadoxReadouts({ v: 0.8, L: 6, signals: true });
    expect(readouts.earth).toBe('T⊕ = 15.00 yr');
    expect(readouts.traveller).toBe('τ = 9.00 yr');
    expect(readouts.difference).toBe('Δ = 6.00 yr');
    expect(readouts.earthSi).toContain('s');
    expect(readouts.travellerSi).toContain('s');
    expect(readouts.doppler).toBe('out ×3.00 · in ×0.33');
    expect(readouts.dopplerNote).toContain('receding ×3.00');
    expect(readouts.dopplerNote).toContain('approaching ×0.33');
    expect(readouts.trip).toContain('Earth-frame trip 15.00 yr');
  });
});

describe('twin paradox live copy', () => {
  it('builds a cause-and-effect banner from the active state', () => {
    const trip = twinParadoxBanner({ v: 0.8, L: 6, signals: true });
    expect(trip.regime).toBe('trip');
    expect(trip.tag).toBe('[PROPER TIME]');
    expect(trip.text).toContain('v = 0.80 c');
    expect(trip.text).toContain('T⊕ = 15.00 yr');
    expect(trip.text).toContain('τ = 9.00 yr');
    expect(trip.text).toContain('6.00 yr younger');

    const zero = twinParadoxBanner({ v: 0, L: 6, signals: true });
    expect(zero.regime).toBe('no-trip');
    expect(zero.tag).toBe('[NO TRIP]');
    expect(zero.text).toContain('v = 0');
    expect(zero.text).toContain('Equal ages');
  });

  it('builds a state-aware hint for tooltips and checks', () => {
    const hint = twinParadoxHint({ v: 0.8, L: 6, signals: true });
    expect(hint).toContain('v = 0.80 c');
    expect(hint).toContain('T⊕ = 15.00 yr');
    expect(hint).toContain('τ = 9.00 yr');
    expect(hint).toContain('D₊ = 3.00');
    expect(hint).toContain('D₋ = 0.33');
    expect(twinParadoxHint({ v: 0, L: 6, signals: true })).toContain(
      'age equally',
    );
  });
});

describe('twin paradox brief and reference', () => {
  it('provides a one-sentence takeaway, three short single-line prompts, legend, and closed details', () => {
    expect(TWIN_PARADOX_BRIEF.takeaway.split(/[.!?](?:\s|$)/).filter(Boolean)).toHaveLength(1);
    expect(TWIN_PARADOX_BRIEF.prompts).toHaveLength(3);
    for (const prompt of TWIN_PARADOX_BRIEF.prompts) {
      expect(prompt.length).toBeLessThanOrEqual(88);
    }
    expect(TWIN_PARADOX_BRIEF.prompts.join(' ')).toMatch(/Speed v\/c/);
    expect(TWIN_PARADOX_BRIEF.prompts.join(' ')).toMatch(/Distance L/);
    expect(TWIN_PARADOX_BRIEF.prompts.join(' ')).toMatch(/Signal pulses/);
    expect(TWIN_PARADOX_BRIEF.legend.length).toBeGreaterThanOrEqual(3);
    expect(TWIN_PARADOX_BRIEF.details.length).toBeGreaterThanOrEqual(2);
    for (const detail of TWIN_PARADOX_BRIEF.details) {
      expect(detail.paragraphs.length).toBeGreaterThan(0);
    }
  });

  it('never uses banned or course-framing words', () => {
    const copy = JSON.stringify({
      brief: TWIN_PARADOX_BRIEF,
      reference: TWIN_PARADOX_REFERENCE,
    }).toLowerCase();
    for (const word of [
      'fascinating',
      'revolutionary',
      'unlock',
      'journey',
      'delve',
      'dive into',
      ' lesson',
      'min read',
      'read time',
      'step 1 of',
    ]) {
      expect(copy).not.toContain(word);
    }
  });

  it('hides signal-ray formulas when pulses are switched off and switches the trip formulas off at v = 0', () => {
    const on = activeLatex({ v: 0.8, L: 6, signals: true });
    const signalsOff = activeLatex({ v: 0.8, L: 6, signals: false });
    const atRest = activeLatex({ v: 0, L: 6, signals: true });
    const atRestSignalsOff = activeLatex({ v: 0, L: 6, signals: false });
    expect(on.length).toBe(TWIN_PARADOX_REFERENCE.formulas.length - 1);
    expect(signalsOff.length).toBe(on.length - 2);
    expect(on.join('\n')).toContain('t_r');
    expect(signalsOff.join('\n')).not.toContain('\\tau_{1/2}');
    expect(signalsOff.join('\n')).toContain('T_\\oplus = \\frac{2L}{v}');
    expect(atRest.join('\n')).not.toContain('T_\\oplus = \\frac{2L}{v}');
    expect(atRest.join('\n')).not.toContain('t_r');
    expect(atRest.join('\n')).toContain('\\Delta\\tau = 0');
    expect(atRest).toEqual(atRestSignalsOff);
    expect(atRest.length).toBeLessThan(on.length - 3);
    expect(formulaStateFor({ v: 0, L: 6, signals: true })).toEqual({
      signals: 'on',
      trip: 'no',
    });
  });

  it('states the model limits and separates observation from interpretation', () => {
    expect(TWIN_PARADOX_REFERENCE.approximations).toMatch(/1 \+ 1/);
    expect(TWIN_PARADOX_REFERENCE.approximations).toMatch(/instantaneous/i);
    expect(TWIN_PARADOX_REFERENCE.approximations).toMatch(/schematic/i);
    expect(TWIN_PARADOX_REFERENCE.paragraphs.map((p) => p.label)).toEqual([
      'Observed',
      'Doppler resolution',
      'Frame and interpretation',
      'Units',
    ]);
    expect(
      TWIN_PARADOX_REFERENCE.paragraphs.find((p) => p.label === 'Frame and interpretation')?.text,
    ).toMatch(/No preferred frame or conscious observer/);
  });

  it('ships a locally stored, credited, open-licensed reference figure', () => {
    const figure = TWIN_PARADOX_REFERENCE.figure;
    expect(figure).toBeDefined();
    expect(figure?.license).toBe('CC BY-SA 3.0');
    expect(figure?.licenseUrl).toBe('https://creativecommons.org/licenses/by-sa/3.0/');
    expect(figure?.author).toContain('Tgr');
    expect(figure?.author).toContain('Acdx');
    expect(figure?.sourceUrl).toContain('commons.wikimedia.org');
    expect(figure?.alt.length).toBeGreaterThan(20);
    const asset = resolve('public', figure!.src);
    expect(existsSync(asset)).toBe(true);
    expect(statSync(asset).size).toBeGreaterThan(1000);
    expect(readFileSync(asset, 'utf8')).toContain('<svg');
    expect(TWIN_PARADOX_REFERENCE.sources?.length).toBeGreaterThanOrEqual(3);
    for (const source of TWIN_PARADOX_REFERENCE.sources ?? []) {
      expect(source.url).toMatch(/^https:\/\//);
    }
  });
});
