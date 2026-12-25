import type {
  SimulationParameter,
  SimulationReference,
  SimulationStep,
} from '../lib/simulation-engine';

export type DoubleSlitMode = 'classical' | 'wave' | 'quantum' | 'which-way';

export type DoubleSlitState = {
  mode: DoubleSlitMode;
  detectorOn: boolean;
};

/** Display-side parameter ranges. Physics functions receive converted SI units. */
export const DOUBLE_SLIT_CONFIG = {
  screenDistanceM: 1,
  screenHalfHeightUm: 30,
  slitDistance: {
    minUm: 8,
    maxUm: 24,
    stepUm: 0.5,
    defaultUm: 18,
  },
  wavelength: {
    minPm: 40,
    maxPm: 100,
    stepPm: 1,
    defaultPm: 60,
  },
} as const;

export const DOUBLE_SLIT_PARAMETERS: readonly SimulationParameter[] = [
  {
    key: 'd',
    label: 'Slit distance',
    symbol: 'd',
    unit: 'µm',
    min: DOUBLE_SLIT_CONFIG.slitDistance.minUm,
    max: DOUBLE_SLIT_CONFIG.slitDistance.maxUm,
    step: DOUBLE_SLIT_CONFIG.slitDistance.stepUm,
    value: DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
    decimals: 1,
    hint: 'Wider distance tightens the fringes.',
  },
  {
    key: 'lambda',
    label: 'Wavelength',
    symbol: 'λ',
    unit: 'pm',
    min: DOUBLE_SLIT_CONFIG.wavelength.minPm,
    max: DOUBLE_SLIT_CONFIG.wavelength.maxPm,
    step: DOUBLE_SLIT_CONFIG.wavelength.stepPm,
    value: DOUBLE_SLIT_CONFIG.wavelength.defaultPm,
    decimals: 0,
    hint: 'Longer wavelength widens the fringes.',
  },
];

export const DOUBLE_SLIT_STEPS: SimulationStep<DoubleSlitState>[] = [
  {
    id: 'classical-particles',
    title: 'Classical particles',
    description:
      'Treat the projectiles as ordinary particles with no wave behavior. Each one passes through a single slit and lands on the detector screen, so impacts collect into two separate bands aligned with the slits.',
    takeaways: [
      'There is no interference term: the probability is the sum of the two single-slit bands.',
      'In this classical model the wavelength does not affect the pattern.',
    ],
    formulas: [],
    stateConfig: {
      mode: 'classical',
      detectorOn: false,
    },
  },
  {
    id: 'continuous-wave',
    title: 'Continuous wave',
    description:
      'A coherent wave reaches both slits at once. Each slit becomes a source of secondary circular waves by Huygens\u2019 principle, and the two sets of waves overlap and interfere.',
    takeaways: [
      'Where crests meet crests, the waves reinforce; crest meeting trough cancels the wave.',
      'The curve beside the detector plots the calculated interference intensity.',
    ],
    formulas: [],
    stateConfig: {
      mode: 'wave',
      detectorOn: false,
    },
  },
  {
    id: 'quantum-particles',
    title: 'Quantum particles over time',
    description:
      'Fire particles one at a time. Each detection is a single localized point on the screen, but the accumulating points follow the wave interference pattern from the previous step.',
    takeaways: [
      'The wave sets a probability density; each particle is recorded at one point.',
      'Fringe spacing grows with wavelength and screen distance, and shrinks with slit separation.',
      'Move the sliders to change d and \u03bb and watch the spacing update in real time.',
    ],
    formulas: [],
    stateConfig: {
      mode: 'quantum',
      detectorOn: false,
    },
  },
  {
    id: 'which-way-detector',
    title: 'Observer effect: which-way detector',
    description:
      'Switch on a detector that records which slit each particle traverses. With that path information available, the two routes are no longer indistinguishable: the interference term vanishes and impacts build up in two bands, as in the classical case.',
    takeaways: [
      'Interference needs indistinguishable alternatives; a path record makes them distinguishable.',
      'The detector records which-path information. No conscious observer is involved.',
    ],
    formulas: [],
    stateConfig: {
      mode: 'which-way',
      detectorOn: true,
    },
  },
];

export const DOUBLE_SLIT_REFERENCE: SimulationReference = {
  kicker: 'Scientific card',
  heading: 'Wave-particle duality and the measurement problem',
  formulas: [
    {
      latex: '\\lambda = \\frac{h}{p}',
      caption: 'de Broglie wavelength: momentum p maps to wavelength \u03bb.',
    },
    {
      latex: '\\Delta y = \\frac{L \\lambda}{d}',
      caption:
        'Fringe spacing at a screen distance L from slits separated by d.',
    },
    {
      latex:
        'I(\\theta) \\propto \\cos^2\\left(\\frac{\\pi d \\sin\\theta}{\\lambda}\\right)',
      caption:
        'Ideal two-slit interference term; \u03b8 is the angle from the central axis.',
    },
  ],
  paragraphs: [
    {
      label: 'Observed',
      text: 'Each particle is detected at one localized point. Repeated detections follow the wave interference pattern, and changing d or \u03bb changes the fringe spacing. Recording which slit a particle uses removes the fringes.',
    },
    {
      label: 'Interpretation',
      text: 'Quantum mechanics predicts probabilities for detections. Interpretations differ on what happens between emission and detection; this simulation presents the measured statistics and does not choose an interpretation.',
    },
    {
      label: 'Measurement',
      text: 'Interference requires indistinguishable paths. A which-path detector makes the paths distinguishable, so the cross term disappears and the probabilities add. The detector records information; consciousness plays no role.',
    },
  ],
  approximations:
    'Two-dimensional cross-section with one transverse screen coordinate; monochromatic plane wave; ideal thin slits with the single-slit envelope omitted; far-field intensity and small-angle fringe spacing (sin \u03b8 \u2248 tan \u03b8 \u2248 y/L); classical and which-way bands are schematic Gaussian beams of width \u03c3 = 0.14 d centered at \u00b1d/2. The screen spans \u00b130 \u00b5m at L = 1 m. CODATA constants are used for the de Broglie relation.',
};
