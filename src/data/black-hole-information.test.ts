import { describe, expect, it } from 'vitest';
import {
  BLACK_HOLE_INFORMATION_BRIEF,
  BLACK_HOLE_INFORMATION_CONFIG,
  BLACK_HOLE_INFORMATION_PARAMETERS,
  BLACK_HOLE_INFORMATION_REFERENCE,
  blackHoleInformationBanner,
  blackHoleInformationHint,
  blackHoleInformationReadouts,
} from './black-hole-information';
import {
  BLACK_HOLE_INFORMATION_LIMITS,
  DEFAULT_RUN_STATE,
  formulaStateFor,
  type BlackHoleInformationRunState,
} from '../lib/black-hole-information-state';
import {
  PAGE_TIME,
  bhEntropyRelative,
  evaporationState,
  hawkingRadiationEntropyRelative,
} from '../physics/black-hole-information';

function activeLatex(state: BlackHoleInformationRunState): string[] {
  const values = formulaStateFor(state);
  return BLACK_HOLE_INFORMATION_REFERENCE.formulas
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

describe('black hole information instrument configuration', () => {
  it('uses the shared state envelope for the progress and tilt sliders', () => {
    expect(BLACK_HOLE_INFORMATION_CONFIG.progress).toMatchObject({
      min: BLACK_HOLE_INFORMATION_LIMITS.progress.min,
      max: BLACK_HOLE_INFORMATION_LIMITS.progress.max,
      step: BLACK_HOLE_INFORMATION_LIMITS.progress.step,
      default: 0,
    });
    expect(BLACK_HOLE_INFORMATION_CONFIG.progress.step).toBe(0.1);
    expect(BLACK_HOLE_INFORMATION_CONFIG.tilt).toMatchObject({
      min: BLACK_HOLE_INFORMATION_LIMITS.tilt.min,
      max: BLACK_HOLE_INFORMATION_LIMITS.tilt.max,
      step: BLACK_HOLE_INFORMATION_LIMITS.tilt.step,
      default: 18,
    });
    expect(BLACK_HOLE_INFORMATION_PARAMETERS.map((p) => p.key)).toEqual([
      'progress',
      'tilt',
    ]);
    expect(BLACK_HOLE_INFORMATION_PARAMETERS[0]).toMatchObject({
      label: 'Evaporation progress',
      unit: '%',
      min: 0,
      max: 100,
      value: 0,
    });
    expect(BLACK_HOLE_INFORMATION_PARAMETERS[1]).toMatchObject({
      label: 'Disk tilt',
      unit: '°',
      value: 18,
    });
  });
});

describe('black hole information readouts and live copy', () => {
  it('formats the normalized horizon, temperature, and entropy readouts', () => {
    const initial = blackHoleInformationReadouts(DEFAULT_RUN_STATE);
    expect(initial.horizon).toBe('r/r₀ = 1.000');
    expect(initial.temperature).toBe('T/T₀ = 1.000');
    expect(initial.bhEntropy).toBe('S_BH/S₀ = 1.000');
    expect(initial.radiation).toBe('S_rad/S₀ = 0.000');
    expect(initial.radiationLabel).toContain('Hawking');
    expect(initial.radiationSub).toContain('monotonically');
    expect(initial.pageTime).toContain('τ_P = 57.0%');

    const mid = blackHoleInformationReadouts({
      progress: 50,
      model: 'unitary',
      tilt: 18,
    });
    const profile = evaporationState(0.5, 'unitary');
    expect(mid.horizon).toBe(
      `r/r₀ = ${profile.horizonRadiusRelative.toFixed(3)}`,
    );
    expect(mid.temperature).toBe(
      `T/T₀ = ${profile.temperatureRelative.toFixed(3)}`,
    );
    expect(mid.bhEntropy).toBe(`S_BH/S₀ = ${profile.bhEntropyRelative.toFixed(3)}`);
    expect(mid.radiation).toBe(
      `S_rad/S₀ = ${profile.radiationEntropyRelative.toFixed(3)}`,
    );
    expect(mid.radiationLabel).toContain('Unitary');
    expect(mid.radiationSub).toContain('min(S_BH, S_Hawking)');

    const end = blackHoleInformationReadouts({
      progress: 100,
      model: 'hawking',
      tilt: 18,
    });
    expect(end.horizon).toBe('r/r₀ = 0.000');
    expect(end.temperature).toBe('T/T₀ = ∞');
    expect(end.bhEntropy).toBe('S_BH/S₀ = 0.000');
    expect(end.radiation).toBe('S_rad/S₀ = 1.000');
  });

  it('builds a cause-and-effect banner for both models around the Page time', () => {
    const initial = blackHoleInformationBanner(DEFAULT_RUN_STATE);
    expect(initial.regime).toBe('measured');
    expect(initial.tag).toContain('INITIAL');
    expect(initial.text).toContain('τ = 0%');

    const hawking = blackHoleInformationBanner({
      progress: 35,
      model: 'hawking',
      tilt: 18,
    });
    expect(hawking.regime).toBe('hawking');
    expect(hawking.tag).toContain('HAWKING');
    expect(hawking.text).toContain('τ = 35%');
    expect(hawking.text).toContain('rising monotonically');

    const prePage = blackHoleInformationBanner({
      progress: 30,
      model: 'unitary',
      tilt: 18,
    });
    expect(prePage.regime).toBe('eigenstate');
    expect(prePage.tag).toContain('PRE-PAGE');
    expect(prePage.text).toContain('follows Hawking');

    const postPage = blackHoleInformationBanner({
      progress: 80,
      model: 'unitary',
      tilt: 18,
    });
    expect(postPage.regime).toBe('eigenstate');
    expect(postPage.tag).toContain('POST-PAGE');
    expect(postPage.text).toContain('falling to 0');

    const endUnitary = blackHoleInformationBanner({
      progress: 100,
      model: 'unitary',
      tilt: 18,
    });
    expect(endUnitary.tag).toContain('EVAPORATED');
    expect(endUnitary.text).toContain('S_rad/S₀ = 0.000');

    const endHawking = blackHoleInformationBanner({
      progress: 100,
      model: 'hawking',
      tilt: 18,
    });
    expect(endHawking.text).toContain('S_rad/S₀ = 1.000');
    expect(endHawking.text).toContain('information lost');
  });

  it('builds a state-aware hint containing the active model and Page time', () => {
    const hint = blackHoleInformationHint({
      progress: 40,
      model: 'hawking',
      tilt: 18,
    });
    expect(hint).toContain('τ = 40%');
    expect(hint).toContain('Hawking');
    expect(hint).toContain('Page time');
    expect(hint).toContain('57.0%');
    expect(
      blackHoleInformationHint({ progress: 80, model: 'unitary', tilt: 18 }),
    ).toContain('unitary Page curve');
  });
});

describe('black hole information brief and reference', () => {
  it('provides a takeaway, prompts, legend, and closed details', () => {
    expect(
      BLACK_HOLE_INFORMATION_BRIEF.takeaway
        .split(/[.!?](?:\s|$)/)
        .filter(Boolean),
    ).toHaveLength(1);
    expect(BLACK_HOLE_INFORMATION_BRIEF.prompts.length).toBeGreaterThanOrEqual(3);
    for (const prompt of BLACK_HOLE_INFORMATION_BRIEF.prompts) {
      expect(prompt.length).toBeGreaterThan(10);
    }
    expect(BLACK_HOLE_INFORMATION_BRIEF.legend.length).toBeGreaterThanOrEqual(4);
    for (const item of BLACK_HOLE_INFORMATION_BRIEF.legend) {
      expect(item.label.trim().length).toBeGreaterThan(0);
      expect(item.text.trim().length).toBeGreaterThan(0);
    }
    expect(BLACK_HOLE_INFORMATION_BRIEF.details.length).toBeGreaterThanOrEqual(3);
    for (const detail of BLACK_HOLE_INFORMATION_BRIEF.details) {
      expect(detail.summary.trim().length).toBeGreaterThan(0);
      expect(detail.paragraphs.length).toBeGreaterThan(0);
    }
  });

  it('never uses banned or course-framing words', () => {
    const copy = JSON.stringify({
      brief: BLACK_HOLE_INFORMATION_BRIEF,
      reference: BLACK_HOLE_INFORMATION_REFERENCE,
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

  it('switches the active radiation-entropy formula with the model', () => {
    const hawking = activeLatex({ ...DEFAULT_RUN_STATE, model: 'hawking' });
    const unitary = activeLatex({ ...DEFAULT_RUN_STATE, model: 'unitary' });
    expect(hawking.join('\n')).toContain('S_{\\mathrm{rad}}^{\\mathrm{Hawking}}');
    expect(hawking.join('\n')).not.toContain('S_{\\mathrm{rad}}^{\\mathrm{Page}}');
    expect(unitary.join('\n')).toContain('S_{\\mathrm{rad}}^{\\mathrm{Page}}');
    expect(unitary.join('\n')).not.toContain('S_{\\mathrm{rad}}^{\\mathrm{Hawking}}');
    expect(hawking.length).toBe(unitary.length);
    expect(hawking.join('\n')).toContain('M(\\tau) = M_0 (1-\\tau)^{1/3}');
    expect(hawking.join('\n')).toContain('T_H');
    expect(hawking.join('\n')).toContain('S_{\\mathrm{BH}}');
  });

  it('states the schematic Page curve, model limits, and sources', () => {
    const reference = BLACK_HOLE_INFORMATION_REFERENCE;
    expect(reference.kicker).toBe('Scientific card');
    expect(reference.approximations).toMatch(/schematic piecewise curve/i);
    expect(reference.approximations).toMatch(/not a quantum-gravity calculation/i);
    expect(reference.approximations).toMatch(/devicePixelRatio/i);
    expect(reference.approximations).toMatch(/2D ring/i);
    expect(reference.paragraphs.map((p) => p.label)).toEqual([
      'Observed',
      'Mechanisms',
      'Interpretation',
      'Scope',
    ]);
    expect(reference.sources.length).toBeGreaterThanOrEqual(5);
    for (const source of reference.sources) {
      expect(source.label.length).toBeGreaterThan(10);
      expect(source.url).toMatch(/^https:\/\//);
    }
    expect(reference.sources.map((s) => s.url).join(' ')).toContain(
      '10.1007/BF02345020',
    );
    expect(reference.sources.map((s) => s.url).join(' ')).toContain(
      '10.1103/PhysRevLett.71.3743',
    );
    expect(reference.sources.map((s) => s.url).join(' ')).toContain(
      'hep-th/9209058',
    );
    expect(reference.sources.map((s) => s.url).join(' ')).toContain(
      '1905.08255',
    );
    expect(reference.sources.map((s) => s.url).join(' ')).toContain(
      '1905.08762',
    );
  });

  it('matches the physics core at the Page crossing', () => {
    expect(BLACK_HOLE_INFORMATION_CONFIG.pageTimePercent).toBeCloseTo(
      PAGE_TIME * 100,
      10,
    );
    expect(PAGE_TIME).toBeGreaterThan(0);
    expect(bhEntropyRelative(PAGE_TIME)).toBeCloseTo(
      hawkingRadiationEntropyRelative(PAGE_TIME),
      10,
    );
  });
});
