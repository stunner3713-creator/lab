import { describe, expect, it } from 'vitest';
import {
  CLASSICAL_WAVE_HARDWARE_STATUS,
  DOUBLE_SLIT_BRIEF,
  DOUBLE_SLIT_CONFIG,
  DOUBLE_SLIT_CONFIGURATIONS,
  DOUBLE_SLIT_DETECTORS,
  DOUBLE_SLIT_PARAMETERS,
  DOUBLE_SLIT_REFERENCE,
  DOUBLE_SLIT_SOURCES,
  SINGLE_SLIT_DETECTOR_NOTE,
  SINGLE_SLIT_HARDWARE_STATUS,
  detectorHardwareStatus,
  detectorStatusText,
  doubleSlitBanner,
  doubleSlitHint,
} from './double-slit';
import {
  DEFAULT_RUN_STATE,
  type DoubleSlitRunState,
} from '../lib/explorable-state';
import { fringeSpacing, visibleFringeCount } from '../physics/double-slit';

function activeLatex(state: DoubleSlitRunState): string[] {
  const values: Record<string, string> = {
    slits: String(state.slits),
    detector: state.detector,
  };
  return DOUBLE_SLIT_REFERENCE.formulas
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

describe('double-slit research controls data', () => {
  it('exposes 1/2/3 slit choices and D = 0/D = 1 detector choices', () => {
    expect(DOUBLE_SLIT_CONFIGURATIONS.map((item) => item.id)).toEqual([1, 2, 3]);
    expect(DOUBLE_SLIT_CONFIGURATIONS.map((item) => item.label)).toEqual([
      '1 Slit',
      '2 Slits',
      '3 Slits',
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

  it('disables the which-way detector for one slit with the exact status', () => {
    expect(SINGLE_SLIT_DETECTOR_NOTE).toBe(
      'Path already determined (no spatial superposition)',
    );
    expect(
      detectorStatusText({ slits: 1, detector: 'coherent' }),
    ).toBe(SINGLE_SLIT_DETECTOR_NOTE);
    // Even a non-canonical decoupled value stays on the single-slit control message.
    expect(
      detectorStatusText({ slits: 1, detector: 'decoupled' }),
    ).toBe(SINGLE_SLIT_DETECTOR_NOTE);
    expect(detectorStatusText({ slits: 2, detector: 'coherent' })).toMatch(
      /Which-way OFF \(D = 0\)/,
    );
    expect(detectorStatusText({ slits: 2, detector: 'decoupled' })).toMatch(
      /Which-way ON \(D = 1\)/,
    );
    expect(detectorStatusText({ slits: 3, detector: 'decoupled' })).toMatch(
      /orthogonal records remove all cross terms/,
    );
  });

  it('explains each rigorous regime without toy language', () => {
    const single = doubleSlitHint({ slits: 1, detector: 'coherent' });
    const twoCoherent = doubleSlitHint({ slits: 2, detector: 'coherent' });
    const twoObserved = doubleSlitHint({ slits: 2, detector: 'decoupled' });
    const threeCoherent = doubleSlitHint({ slits: 3, detector: 'coherent' });
    const threeObserved = doubleSlitHint({ slits: 3, detector: 'decoupled' });

    expect(single).toMatch(/sinc²/);
    expect(single).toMatch(/no which-way alternative/);
    expect(twoCoherent).toMatch(/cross term/);
    expect(twoCoherent).toContain('P(y) = |ψ₁ + ψ₂|²');
    expect(twoObserved).toContain('P(y) = |ψ₁|² + |ψ₂|²');
    expect(threeCoherent).toMatch(/secondary maximum/);
    expect(threeObserved).toContain('P(y) = |ψ₁|² + |ψ₂|² + |ψ₃|²');
    for (const text of [
      single,
      twoCoherent,
      twoObserved,
      threeCoherent,
      threeObserved,
    ]) {
      expect(text).not.toMatch(/marble|billiard|classical particle|toy/i);
    }
  });

  it('starts in the coherent double-slit quantized state', () => {
    expect(DEFAULT_RUN_STATE).toEqual({
      slits: 2,
      detector: 'coherent',
      source: 'particle',
    });
  });

  it('offers laser/continuous-wave and quantized-particle source regimes', () => {
    expect(DOUBLE_SLIT_SOURCES.map((item) => item.id)).toEqual([
      'wave',
      'particle',
    ]);
    expect(DOUBLE_SLIT_SOURCES.map((item) => item.label)).toEqual([
      'Laser / Continuous Wave',
      'Quantized Particles (Single Electrons/Photons)',
    ]);
  });
});

describe('hardware instrument readouts', () => {
  it('locks the single-slit detector as PATH UNAMBIGUOUS', () => {
    expect(SINGLE_SLIT_HARDWARE_STATUS).toBe('PATH UNAMBIGUOUS');
    expect(detectorHardwareStatus({ slits: 1, detector: 'coherent' })).toBe(
      'PATH UNAMBIGUOUS',
    );
    expect(CLASSICAL_WAVE_HARDWARE_STATUS).toBe(
      'CLASSICAL WAVE (CONTINUOUS FIELD)',
    );
    expect(
      detectorHardwareStatus({
        slits: 2,
        detector: 'decoupled',
        source: 'wave',
      }),
    ).toBe('CLASSICAL WAVE (CONTINUOUS FIELD)');
    expect(
      detectorStatusText({ slits: 2, detector: 'decoupled', source: 'wave' }),
    ).toMatch(/Classical continuous wave/);
    expect(detectorHardwareStatus({ slits: 2, detector: 'coherent' })).toMatch(
      /SENSOR BYPASS/,
    );
    expect(detectorHardwareStatus({ slits: 2, detector: 'decoupled' })).toMatch(
      /SENSOR ACTIVE/,
    );
  });

  it('builds a live cause-and-effect banner from state and geometry', () => {
    expect(doubleSlitBanner({ slits: 2, detector: 'coherent' })).toEqual({
      regime: 'coherent',
      tag: '[COHERENT]',
      text: '2 Slits -> Pure Superposition -> 5 Fringes (Wave Interference)',
    });
    expect(
      doubleSlitBanner(
        { slits: 2, detector: 'coherent' },
        { wavelengthPm: 200, slitDistanceUm: 24 },
      ).text,
    ).toBe('2 Slits -> Pure Superposition -> 7 Fringes (Wave Interference)');
    expect(
      doubleSlitBanner(
        { slits: 2, detector: 'coherent' },
        { wavelengthPm: 300, slitDistanceUm: 18 },
      ).text,
    ).toBe('2 Slits -> Pure Superposition -> 3 Fringes (Wave Interference)');
    expect(doubleSlitBanner({ slits: 2, detector: 'decoupled' })).toEqual({
      regime: 'measured',
      tag: '[MEASURED]',
      text: 'Which-Way Active -> Phase Coherence Lost -> 2 Classical Envelopes',
    });
    expect(doubleSlitBanner({ slits: 3, detector: 'decoupled' }).text).toBe(
      'Which-Way Active -> Phase Coherence Lost -> 3 Classical Envelopes',
    );
    expect(doubleSlitBanner({ slits: 1, detector: 'coherent' }).tag).toBe(
      '[COHERENT]',
    );
    expect(doubleSlitBanner({ slits: 1, detector: 'coherent' }).text).toMatch(
      /Single-Slit Diffraction Envelope/,
    );
  });

  it('reports the classical continuous-wave regime and locked detector', () => {
    expect(
      doubleSlitBanner({
        slits: 2,
        detector: 'coherent',
        source: 'wave',
      }),
    ).toEqual({
      regime: 'wave',
      tag: '[CLASSICAL WAVE]',
      text: '2 Slits -> Continuous Field -> 5 Fringes (I(θ) Intensity Gradient)',
    });
    expect(
      doubleSlitBanner({
        slits: 1,
        detector: 'coherent',
        source: 'wave',
      }).text,
    ).toMatch(/Diffraction Intensity Gradient I\(θ\)/);
    const waveHint = doubleSlitHint({
      slits: 3,
      detector: 'coherent',
      source: 'wave',
    });
    expect(waveHint).toMatch(/Huygens-Fresnel/);
    expect(waveHint).toMatch(/locked/);
  });
});

describe('scientific card', () => {
  it('includes the requested two-slit coherence and measurement equations', () => {
    const coherent = activeLatex({ slits: 2, detector: 'coherent' });
    const observed = activeLatex({ slits: 2, detector: 'decoupled' });

    expect(coherent).toContain(
      '|\\psi(y)\\rangle = \\frac{1}{\\sqrt{2}}\\left(\\psi_1(y) + \\psi_2(y)\\right)',
    );
    expect(coherent).toContain(
      '\\begin{aligned}\nP(y) &= |\\psi_1 + \\psi_2|^2 \\\\\n&= |\\psi_1|^2 + |\\psi_2|^2 \\\\\n&\\quad + 2\\operatorname{Re}(\\psi_1^*\\psi_2)\n\\end{aligned}',
    );
    expect(coherent).not.toContain('P(y) = |\\psi_1|^2 + |\\psi_2|^2');

    expect(observed).toContain(
      'P(y) = |\\psi_1|^2 + |\\psi_2|^2',
    );
    expect(observed.join('\n')).not.toMatch(/P\(y\)[^=]*= \|\\psi_1 \+ \\psi_2\|\^2/);
    expect(observed.some((line) => line.includes('|D_1\\rangle'))).toBe(true);
    expect(
      coherent.some(
        (line) =>
          line.includes('I(\\theta) &= I_0 \\cos^2\\!\\left(\\frac{\\pi d \\sin\\theta}{\\lambda}\\right)') &&
          line.includes('\\operatorname{sinc}^2\\!\\left(\\frac{\\pi a \\sin\\theta}{\\lambda}\\right)'),
      ),
    ).toBe(true);
    expect(observed).toContain('I(\\theta) = I_1(\\theta) + I_2(\\theta)');
  });

  it('switches superposition and Born-rule formulas for 1 and 3 slits', () => {
    const single = activeLatex({ slits: 1, detector: 'coherent' });
    expect(single).toContain('|\\psi(y)\\rangle = \\psi_1(y)');
    expect(
      single.some((line) => line.includes('P(y) = |\\psi_1(y)|^2')),
    ).toBe(true);
    expect(single.some((line) => line.includes('|D_1\\rangle'))).toBe(false);

    const threeCoherent = activeLatex({ slits: 3, detector: 'coherent' });
    expect(
      threeCoherent.some((line) =>
        line.includes('|\\psi(y)\\rangle = \\frac{1}{\\sqrt{3}}'),
      ),
    ).toBe(true);
    expect(
      threeCoherent.some((line) =>
        line.includes('P(y) &= |\\psi_1 + \\psi_2 + \\psi_3|^2'),
      ),
    ).toBe(true);

    const threeObserved = activeLatex({ slits: 3, detector: 'decoupled' });
    expect(
      threeObserved.some((line) =>
        line.includes('|\\Psi\\rangle = \\frac{1}{\\sqrt{3}}\\sum_{n=1}^{3}|\\psi_n\\rangle|D_n\\rangle'),
      ),
    ).toBe(true);
    expect(threeObserved).toContain(
      'P(y) = |\\psi_1|^2 + |\\psi_2|^2 + |\\psi_3|^2',
    );
    expect(
      threeObserved.some((line) =>
        line.includes('P(y) &= |\\psi_1 + \\psi_2 + \\psi_3|^2'),
      ),
    ).toBe(false);
  });

  it('shows the N-slit envelope, decoherence, and de Broglie equations for the active state', () => {
    for (const slits of [1, 2, 3] as const) {
      for (const detector of ['coherent', 'decoupled'] as const) {
        if (slits === 1 && detector === 'decoupled') continue;
        const latex = activeLatex({ slits, detector });
        expect(latex.some((line) => line.includes('\\lambda = \\frac{h}{p}'))).toBe(
          true,
        );
        expect(
          latex.some((line) => line.includes('\\operatorname{sinc}')),
        ).toBe(detector === 'coherent');
        expect(
          latex.some((line) => line.includes('\\exp\\!\\left(')),
        ).toBe(detector === 'decoupled');
        expect(
          latex.some((line) =>
            line.includes('\\operatorname{Tr}_{\\mathrm{det}}'),
          ),
        ).toBe(slits > 1);
      }
    }
  });

  it('describes the three-slit secondary maximum and coherent fringe spacing', () => {
    const three = DOUBLE_SLIT_REFERENCE.formulas.filter((formula) => {
      const when = formula.when?.slits;
      return when === '3' || (Array.isArray(when) && when.includes('3'));
    });
    expect(
      three.some((formula) =>
        formula.caption?.includes('secondary maximum between adjacent principal maxima'),
      ),
    ).toBe(true);
    expect(
      three.some((formula) => formula.latex.includes('\\Delta y = \\frac{L\\lambda}{d}')),
    ).toBe(true);

    for (const slits of [2, 3] as const) {
      const coherent = activeLatex({ slits, detector: 'coherent' });
      const observed = activeLatex({ slits, detector: 'decoupled' });
      expect(
        coherent.some((line) => line.includes('\\Delta y = \\frac{L\\lambda}{d}')),
      ).toBe(true);
      expect(
        observed.some((line) => line.includes('\\Delta y = \\frac{L\\lambda}{d}')),
      ).toBe(false);
    }
  });

  it('frames measurement as distinguishable which-way information, not disturbance', () => {
    const detailText = DOUBLE_SLIT_BRIEF.details
      .map((detail) => detail.paragraphs.join(' '))
      .join(' ');
    expect(detailText).toMatch(/not a physical disturbance by a clumsy probe/);
    expect(detailText).toMatch(
      /distinguishable which-way information creating entanglement with the environment/,
    );
    expect(DOUBLE_SLIT_BRIEF.takeaway.split('.').filter(Boolean)).toHaveLength(1);
    expect(DOUBLE_SLIT_BRIEF.prompts).toHaveLength(4);
    expect(DOUBLE_SLIT_BRIEF.legend.length).toBeGreaterThanOrEqual(4);
    expect(detailText).toMatch(/1, 2, or 3|three slits/i);
    const measurement = DOUBLE_SLIT_REFERENCE.paragraphs.find(
      (paragraph) => paragraph.label === 'Measurement',
    );
    expect(measurement?.text).toMatch(
      /not by a conscious observer or a mechanical bump/,
    );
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
    expect(DOUBLE_SLIT_REFERENCE.approximations).toMatch(/1, 2, or 3/);
    expect(DOUBLE_SLIT_REFERENCE.approximations).toMatch(/fixed visual speed/);
    expect(DOUBLE_SLIT_REFERENCE.approximations).toMatch(/not drawn to scale/);
  });
});
