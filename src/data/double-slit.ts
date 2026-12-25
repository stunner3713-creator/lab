import type {
  SimulationParameter,
  SimulationReference,
} from '../lib/lesson-content';
import type {
  BarrierConfig,
  DetectorState,
  DoubleSlitRunState,
} from '../lib/explorable-state';

/** Display-side parameter ranges; physics receives converted SI units. */
export const DOUBLE_SLIT_CONFIG = {
  screenDistanceM: 1,
  screenHalfHeightUm: 30,
  /** Fixed rectangular aperture width a used by the single-slit envelope. */
  slitWidthUm: 5,
  wavelength: {
    minPm: 100,
    maxPm: 300,
    stepPm: 10,
    defaultPm: 200,
  },
  slitDistance: {
    minUm: 8,
    maxUm: 28,
    stepUm: 0.5,
    defaultUm: 18,
  },
  flux: {
    min: 20,
    max: 160,
    step: 10,
    default: 60,
  },
} as const;

export const DOUBLE_SLIT_BARRIERS: readonly {
  id: BarrierConfig;
  label: string;
  detail: string;
}[] = [
  {
    id: 'single',
    label: 'Single Slit',
    detail: 'Diffraction envelope · sinc²(β)',
  },
  {
    id: 'double',
    label: 'Double Slit',
    detail: 'Two-slit geometry · separation d',
  },
];

export const DOUBLE_SLIT_DETECTORS: readonly {
  id: DetectorState;
  label: string;
  notation: string;
}[] = [
  {
    id: 'coherent',
    label: 'Coherent / Unobserved',
    notation: 'D = 0',
  },
  {
    id: 'decoupled',
    label: 'Measured / Decoupled',
    notation: 'D = 1',
  },
];

export const DOUBLE_SLIT_PARAMETERS: readonly SimulationParameter[] = [
  {
    key: 'lambda',
    label: 'de Broglie wavelength',
    symbol: 'λ',
    unit: 'pm',
    min: DOUBLE_SLIT_CONFIG.wavelength.minPm,
    max: DOUBLE_SLIT_CONFIG.wavelength.maxPm,
    step: DOUBLE_SLIT_CONFIG.wavelength.stepPm,
    value: DOUBLE_SLIT_CONFIG.wavelength.defaultPm,
    decimals: 0,
    hint: 'Sets fringe spacing Δy = Lλ/d.',
  },
  {
    key: 'd',
    label: 'Slit separation',
    symbol: 'd',
    unit: 'µm',
    min: DOUBLE_SLIT_CONFIG.slitDistance.minUm,
    max: DOUBLE_SLIT_CONFIG.slitDistance.maxUm,
    step: DOUBLE_SLIT_CONFIG.slitDistance.stepUm,
    value: DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
    decimals: 1,
    hint: 'Distance between slit centres (double slit only).',
  },
  {
    key: 'flux',
    label: 'Emission flux',
    symbol: 'Φ',
    unit: 'e⁻/s',
    min: DOUBLE_SLIT_CONFIG.flux.min,
    max: DOUBLE_SLIT_CONFIG.flux.max,
    step: DOUBLE_SLIT_CONFIG.flux.step,
    value: DOUBLE_SLIT_CONFIG.flux.default,
    decimals: 0,
    hint: 'Arrival rate only; propagation speed stays fixed.',
  },
];

export const DOUBLE_SLIT_BRIEF = {
  title: 'The Core Quantum Measurement Problem',
  lead: 'Measurement is not a physical disturbance by a clumsy probe; it is the acquisition of distinguishable which-way information creating entanglement with the environment.',
  points: [
    'The electron is described by a wavefunction ψ(y, t) that propagates as a coherent spatial wave and is detected only as a localized, probabilistic event.',
    'Coherent paths add as amplitudes: the probability density P(y) = |ψ(y)|² obeys the Born rule and includes the cross term 2 Re(ψ₁*ψ₂).',
    'Once D₁ and D₂ record distinguishable paths, tracing over the detector states removes the cross term: P(y) = |ψ₁(y)|² + |ψ₂(y)|².',
  ],
} as const;

/** Short status sentence that explains the current barrier/detector regime. */
export function doubleSlitHint(state: DoubleSlitRunState): string {
  if (state.barrier === 'single') {
    return 'Single slit: one aperture produces the diffraction envelope I(y) ∝ sinc²(β); there is no which-way alternative.';
  }
  if (state.detector === 'coherent') {
    return 'D = 0: the two paths remain coherent; the cross term 2 Re(ψ₁*ψ₂) builds the interference fringes.';
  }
  return 'D = 1: detector records are orthogonal, ⟨D₁|D₂⟩ = 0; the cross term vanishes and P(y) = |ψ₁|² + |ψ₂|².';
}

export const DOUBLE_SLIT_REFERENCE: SimulationReference = {
  kicker: 'Scientific card',
  heading: 'Derivation: superposition, Born rule, and decoherence',
  formulas: [
    {
      latex: '|\\psi(y)\\rangle = \\psi_1(y) + \\psi_2(y)',
      caption:
        'Superposition of the two slit amplitudes (the overall 1/√2 normalization is suppressed here).',
    },
    {
      latex:
        'P(y) = |\\psi_1(y)|^2 + |\\psi_2(y)|^2 + 2\\sqrt{P_1 P_2}\\cos(\\Delta\\phi)',
      caption:
        'Born rule with the interference cross term; Δφ = 2π(r₁ − r₂)/λ is the propagation phase difference.',
    },
    {
      latex:
        '\\mathrm{Tr}_{\\mathrm{det}}(\\rho) \\implies \\text{Interference Term} \\to 0',
      caption:
        'Tracing out orthogonal detector states (⟨D₁|D₂⟩ = 0) removes the off-diagonal coherence terms.',
    },
    {
      latex:
        '|\\Psi\\rangle = \\frac{1}{\\sqrt{2}}\\left(|\\psi_1\\rangle|D_1\\rangle + |\\psi_2\\rangle|D_2\\rangle\\right)',
      caption:
        'Entangled state when D₁ and D₂ store distinguishable which-way records.',
    },
    {
      latex:
        'I(y) \\propto \\operatorname{sinc}^2(\\beta), \\qquad \\beta = \\frac{\\pi a \\sin\\theta}{\\lambda}',
      caption:
        'Single-slit diffraction envelope; a is the fixed slit width and θ the angle from the axis.',
    },
    {
      latex: '\\Delta y = \\frac{L\\lambda}{d}, \\qquad \\lambda = \\frac{h}{p}',
      caption:
        'Small-angle fringe spacing and the de Broglie relation relating momentum p to wavelength λ.',
    },
  ],
  paragraphs: [
    {
      label: 'Observed',
      text: 'Each electron is detected at one localized point. Unobserved double-slit runs accumulate fringes with a central maximum directly opposite the barrier midpoint. Which-way detection removes the fringes and leaves two independent envelopes behind the slits. A single slit produces only the diffraction envelope.',
    },
    {
      label: 'Measurement',
      text: 'With D = 1 the electron and detectors share an entangled state. Because the records |D₁⟩ and |D₂⟩ are orthogonal, the reduced density matrix for the electron contains no path coherence. Detection statistics therefore add as probabilities, not amplitudes. The loss of interference is caused by distinguishable which-way information and environmental entanglement, not by a conscious observer or a mechanical bump.',
    },
    {
      label: 'Interpretation',
      text: 'Quantum mechanics predicts probabilities for localized detections. Interpretations differ on what happens between emission and detection; this simulation reports the measured statistics and does not choose an interpretation.',
    },
  ],
  approximations:
    'Paraxial far-field (Fraunhofer) model in one transverse screen coordinate y at L = 1 m; screen spans ±30 µm. Monochromatic scalar electron wave with de Broglie wavelength λ; ideal infinitely thin barrier with fixed slit width a = 5 µm, so a < d always. Single slit: sinc²(β) with β = π a sinθ/λ. Coherent double slit: sinc²(β) cos²(Δφ/2) with Δφ = 2π(r₁ − r₂)/λ and sinθ = y/√(y²+L²). Decohered double slit: the two which-way branches are drawn as independent localized Gaussian envelopes (σ = 0.16 d) at the geometric projections ±d/2; this is a schematic visualization of the incoherent sum rather than the far-field limit, where both branches would share one broad diffraction envelope. Electron propagation is shown at fixed visual speed independent of the measurement setting and flux; barrier and screen are not drawn to scale. Scattering inside a detector, finite coherence length, and detector back-action dynamics are not modeled.',
};
