import { describe, expect, it } from 'vitest';
import {
  DOUBLE_SLIT_BARRIERS,
  DOUBLE_SLIT_BRIEF,
  DOUBLE_SLIT_CONFIG,
  DOUBLE_SLIT_DETECTORS,
  DOUBLE_SLIT_PARAMETERS,
  DOUBLE_SLIT_REFERENCE,
  doubleSlitHint,
} from './double-slit';
import { DEFAULT_RUN_STATE } from '../lib/explorable-state';
import { fringeSpacing, visibleFringeCount } from '../physics/double-slit';

describe('double-slit research controls data', () => {
  it('exposes the single/double barrier and D = 0/D = 1 detector choices', () => {
    expect(DOUBLE_SLIT_BARRIERS.map((item) => item.id)).toEqual([
      'single',
      'double',
    ]);
    expect(DOUBLE_SLIT_BARRIERS.map((item) => item.label)).toEqual([
      'Single Slit',
      'Double Slit',
    ]);
    expect(DOUBLE_SLIT_DETECTORS.map((item) => item.id)).toEqual([
      'coherent',
      'decoupled',
    ]);
    expect(DOUBLE_SLIT_DETECTORS.map((item) => item.notation)).toEqual([
      'D = 0',
      'D = 1',
    ]);
    expect(DOUBLE_SLIT_DETECTORS[0]!.label).toBe('Coherent / Unobserved');
    expect(DOUBLE_SLIT_DETECTORS[1]!.label).toBe('Measured / Decoupled');
  });

  it('offers lambda, d, and emission flux sliders', () => {
    expect(DOUBLE_SLIT_PARAMETERS.map((parameter) => parameter.key)).toEqual([
      'lambda',
      'd',
      'flux',
    ]);
    expect(DOUBLE_SLIT_PARAMETERS[0]!.symbol).toBe('λ');
    expect(DOUBLE_SLIT_PARAMETERS[0]!.value).toBe(200);
    expect(DOUBLE_SLIT_PARAMETERS[1]!.value).toBe(18);
    expect(DOUBLE_SLIT_PARAMETERS[2]!.value).toBe(60);
    expect(DOUBLE_SLIT_CONFIG.slitWidthUm).toBeLessThan(
      DOUBLE_SLIT_CONFIG.slitDistance.minUm,
    );
  });

  it('defaults to a five-fringe coherent pattern over the ±30 µm screen', () => {
    const spacing = fringeSpacing(
      DOUBLE_SLIT_CONFIG.screenDistanceM,
      DOUBLE_SLIT_CONFIG.wavelength.defaultPm * 1e-12,
      DOUBLE_SLIT_CONFIG.slitDistance.defaultUm * 1e-6,
    );
    expect(spacing).toBeCloseTo(11.111111e-6, 12);
    expect(
      visibleFringeCount(
        DOUBLE_SLIT_CONFIG.screenHalfHeightUm * 1e-6,
        DOUBLE_SLIT_CONFIG.screenDistanceM,
        DOUBLE_SLIT_CONFIG.wavelength.defaultPm * 1e-12,
        DOUBLE_SLIT_CONFIG.slitDistance.defaultUm * 1e-6,
      ),
    ).toBe(5);
  });

  it('explains each rigorous regime without toy language', () => {
    const single = doubleSlitHint({ barrier: 'single', detector: 'coherent' });
    const coherent = doubleSlitHint({ barrier: 'double', detector: 'coherent' });
    const decoupled = doubleSlitHint({
      barrier: 'double',
      detector: 'decoupled',
    });
    expect(single).toMatch(/sinc²/);
    expect(coherent).toMatch(/cross term/);
    expect(decoupled).toMatch(/⟨D₁\|D₂⟩ = 0/);
    for (const text of [single, coherent, decoupled]) {
      expect(text).not.toMatch(/marble|billiard|classical particle|toy/i);
    }
  });

  it('starts in the coherent double-slit state', () => {
    expect(DEFAULT_RUN_STATE).toEqual({
      barrier: 'double',
      detector: 'coherent',
    });
  });
});

describe('scientific card', () => {
  it('includes the requested superposition, Born rule, and decoherence equations', () => {
    const latex = DOUBLE_SLIT_REFERENCE.formulas.map((formula) => formula.latex);
    expect(latex).toContain('|\\psi(y)\\rangle = \\psi_1(y) + \\psi_2(y)');
    expect(
      latex.some((line) =>
        line.includes(
          'P(y) = |\\psi_1(y)|^2 + |\\psi_2(y)|^2 + 2\\sqrt{P_1 P_2}\\cos(\\Delta\\phi)',
        ),
      ),
    ).toBe(true);
    expect(
      latex.some(
        (line) =>
          line.includes('Tr') && line.includes('Interference Term') && line.includes('to 0'),
      ),
    ).toBe(true);
    expect(latex.some((line) => line.includes('sinc'))).toBe(true);
    expect(latex.some((line) => line.includes('\\Delta y = \\frac{L\\lambda}{d}'))).toBe(true);
    expect(latex.some((line) => line.includes('\\lambda = \\frac{h}{p}'))).toBe(true);
  });

  it('frames measurement as distinguishable which-way information, not disturbance', () => {
    expect(DOUBLE_SLIT_BRIEF.lead).toMatch(
      /not a physical disturbance by a clumsy probe/,
    );
    expect(DOUBLE_SLIT_BRIEF.lead).toMatch(
      /distinguishable which-way information creating entanglement with the environment/,
    );
    expect(DOUBLE_SLIT_BRIEF.points).toHaveLength(3);
    const measurement = DOUBLE_SLIT_REFERENCE.paragraphs.find(
      (paragraph) => paragraph.label === 'Measurement',
    );
    expect(measurement?.text).toMatch(/not by a conscious observer or a mechanical bump/);
    expect(DOUBLE_SLIT_REFERENCE.paragraphs.map((p) => p.label)).toContain(
      'Observed',
    );
    expect(DOUBLE_SLIT_REFERENCE.paragraphs.map((p) => p.label)).toContain(
      'Interpretation',
    );
  });

  it('states every model approximation on the page', () => {
    expect(DOUBLE_SLIT_REFERENCE.approximations).toMatch(/Fraunhofer/);
    expect(DOUBLE_SLIT_REFERENCE.approximations).toMatch(/schematic/i);
    expect(DOUBLE_SLIT_REFERENCE.approximations).toMatch(/fixed visual speed/);
    expect(DOUBLE_SLIT_REFERENCE.approximations).toMatch(/not drawn to scale/);
  });
});
