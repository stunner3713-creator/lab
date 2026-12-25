import type {
  SimulationParameter,
  SimulationReference,
} from '../lib/lesson-content';
import type {
  DoubleSlitRunState,
  ObserverToggle,
  SourceMode,
} from '../lib/explorable-state';

/** Display-side parameter ranges. Physics functions receive converted SI units. */
export const DOUBLE_SLIT_CONFIG = {
  screenDistanceM: 1,
  screenHalfHeightUm: 30,
  /** Fixed de Broglie wavelength for the electron beam. */
  wavelengthPm: 60,
  slitDistance: {
    minUm: 8,
    maxUm: 24,
    stepUm: 0.5,
    defaultUm: 18,
  },
  rate: {
    min: 0.5,
    max: 3,
    step: 0.5,
    default: 1,
  },
} as const;

export const DOUBLE_SLIT_SOURCES: readonly {
  id: SourceMode;
  label: string;
}[] = [
  { id: 'classical', label: 'Classical Particles' },
  { id: 'wave', label: 'Continuous Wave' },
  { id: 'quantum', label: 'Quantum Electrons' },
];

export const DOUBLE_SLIT_OBSERVER_LABELS: Record<ObserverToggle, string> = {
  off: 'OFF — Unobserved',
  on: 'ON — Watching Slits',
};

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
    key: 'rate',
    label: 'Particle fire rate / speed',
    symbol: 'f',
    unit: '×',
    min: DOUBLE_SLIT_CONFIG.rate.min,
    max: DOUBLE_SLIT_CONFIG.rate.max,
    step: DOUBLE_SLIT_CONFIG.rate.step,
    value: DOUBLE_SLIT_CONFIG.rate.default,
    decimals: 1,
    hint: 'Scales particle arrivals and wave motion.',
  },
];

export const DOUBLE_SLIT_PARADOX = {
  title: 'The Core Paradox',
  points: [
    "How does an electron know if the other slit is open if it only passes through one?",
    "It doesn't pass through just one: unobserved, its probability wave passes through both.",
    'The moment we measure which slit it took, the wave collapses into a single classical reality.',
  ],
} as const;

/** Short status sentence that explains the current source/observer combination. */
export function doubleSlitHint(state: DoubleSlitRunState): string {
  if (state.source === 'classical') {
    return state.observer === 'on'
      ? 'Marbles still take one slit each; watching them changes nothing.'
      : 'Marbles pass through one slit each and pile up in two solid bands.';
  }
  if (state.source === 'wave') {
    return state.observer === 'on'
      ? 'A classical wave still passes both slits; there is no single path to record.'
      : 'A continuous wave passes both slits and interferes with itself.';
  }
  return state.observer === 'on'
    ? 'Which slit is recorded. The probability wave collapses and the fringes vanish.'
    : 'Each electron lands as one dot, yet its probability wave passes both slits.';
}

export const DOUBLE_SLIT_REFERENCE: SimulationReference = {
  kicker: 'Scientific card',
  heading: 'Wave-particle duality and the measurement problem',
  formulas: [
    {
      latex: '\\lambda = \\frac{h}{p}',
      caption: 'de Broglie wavelength: momentum p maps to wavelength λ.',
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
        'Ideal two-slit interference term; θ is the angle from the central axis.',
    },
  ],
  paragraphs: [
    {
      label: 'Observed',
      text: 'Each electron is detected at one localized point. Repeated detections follow the wave interference pattern, and changing d changes the fringe spacing. Recording which slit an electron uses removes the fringes.',
    },
    {
      label: 'Interpretation',
      text: 'Quantum mechanics predicts probabilities for detections. Interpretations differ on what happens between emission and detection; this simulation presents the measured statistics and does not choose an interpretation.',
    },
    {
      label: 'Measurement',
      text: 'Interference requires indistinguishable paths. A which-way detector makes the paths distinguishable, so the cross term disappears and the probabilities add. The detector records information; consciousness plays no role.',
    },
  ],
  approximations:
    'Two-dimensional cross-section with one transverse screen coordinate; monochromatic plane wave at fixed λ = 60 pm; ideal thin slits with the single-slit envelope omitted; far-field intensity and small-angle fringe spacing (sin θ ≈ tan θ ≈ y/L); classical and collapsed bands are schematic Gaussian beams of width σ = 0.14 d centered at ±d/2. The screen spans ±30 µm at L = 1 m. CODATA constants are used for the de Broglie relation.',
};
