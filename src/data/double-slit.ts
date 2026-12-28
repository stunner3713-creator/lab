import type {
  SimulationParameter,
  SimulationReference,
} from '../lib/lesson-content';
import {
  sourceRegimeOf,
  type DetectorState,
  type DoubleSlitRunState,
  type SlitCount,
  type SourceRegime,
} from '../lib/explorable-state';
import { visibleFringeCount } from '../physics/double-slit';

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

export const SINGLE_SLIT_DETECTOR_NOTE =
  'Path already determined (no spatial superposition)';

export const DOUBLE_SLIT_CONFIGURATIONS: readonly {
  id: SlitCount;
  label: string;
  detail: string;
}[] = [
  {
    id: 1,
    label: '1 Slit',
    detail: 'Control · diffraction',
  },
  {
    id: 2,
    label: '2 Slits',
    detail: 'Canonical · two-path',
  },
  {
    id: 3,
    label: '3 Slits',
    detail: 'Multi-path interference',
  },
];

export const DOUBLE_SLIT_SOURCES: readonly {
  id: SourceRegime;
  label: string;
  shortLabel: string;
  hint: string;
  detail: string;
}[] = [
  {
    id: 'wave',
    label: 'Laser / Continuous Wave',
    shortLabel: 'Continuous Wave',
    hint: 'Classical field',
    detail: 'Classical continuous field · I(θ) gradient',
  },
  {
    id: 'particle',
    label: 'Quantized Particles (Single Electrons/Photons)',
    shortLabel: 'Particles',
    hint: 'Single e⁻/photon',
    detail: 'Localized impacts · Born-rule statistics',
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
    shortLabel: 'Wavelength',
    symbol: 'λ',
    unit: 'pm',
    min: DOUBLE_SLIT_CONFIG.wavelength.minPm,
    max: DOUBLE_SLIT_CONFIG.wavelength.maxPm,
    step: DOUBLE_SLIT_CONFIG.wavelength.stepPm,
    value: DOUBLE_SLIT_CONFIG.wavelength.defaultPm,
    decimals: 0,
    hint: 'Sets principal fringe spacing Δy = Lλ/d.',
  },
  {
    key: 'd',
    label: 'Slit separation',
    shortLabel: 'Separation',
    symbol: 'd',
    unit: 'µm',
    min: DOUBLE_SLIT_CONFIG.slitDistance.minUm,
    max: DOUBLE_SLIT_CONFIG.slitDistance.maxUm,
    step: DOUBLE_SLIT_CONFIG.slitDistance.stepUm,
    value: DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
    decimals: 1,
    hint: 'Centre-to-centre spacing for 2 or 3 slits.',
  },
  {
    key: 'flux',
    label: 'Emission flux',
    shortLabel: 'Flux',
    symbol: 'Φ',
    unit: 'e⁻/s',
    min: DOUBLE_SLIT_CONFIG.flux.min,
    max: DOUBLE_SLIT_CONFIG.flux.max,
    step: DOUBLE_SLIT_CONFIG.flux.step,
    value: DOUBLE_SLIT_CONFIG.flux.default,
    decimals: 0,
    hint: 'Emission rate only; propagation speed is fixed in every state.',
  },
];

export const DOUBLE_SLIT_BRIEF = {
  takeaway:
    'Which-way information destroys interference; with no which-way record, the fringes survive.',
  prompts: [
    'Set Which-Way to Active: the fringes collapse into two clumps.',
    'Set Which-Way to Bypass: the full interference pattern returns.',
    'Switch to 3 Slits: a secondary peak appears between principal fringes.',
    'Choose Continuous Wave: which-way locks and a smooth intensity gradient appears.',
  ],
  legend: [
    {
      label: 'Source',
      text: 'Amber points are single quanta; no points in continuous-wave mode.',
    },
    {
      label: 'Barrier',
      text: 'Open slits pass the wave or particle; the opaque wall absorbs hits.',
    },
    {
      label: 'Detector Dₙ',
      text: 'Bypass keeps paths coherent; Active records which slit was used.',
    },
    {
      label: 'Phosphor plate',
      text: 'Amber hits are unobserved; gray hits are measured.',
    },
    {
      label: 'P(y) curve',
      text: 'White line is the theoretical density; bars are accumulated hits.',
    },
  ],
  details: [
    {
      summary: 'Why measurement removes the fringes',
      paragraphs: [
        'Measurement is not a physical disturbance by a clumsy probe; it is the acquisition of distinguishable which-way information creating entanglement with the environment.',
        'Unobserved, N open slits add as amplitudes: P(y) = |Σ ψₙ|² includes pairwise cross terms. One slit has only the diffraction envelope; two slits give the canonical fringes; three slits add a secondary maximum between principal maxima.',
        'Observed, each slit path becomes entangled with an orthogonal detector record. Tracing out the detector states removes every cross term, so P(y) = Σ |ψₙ|² and impacts accumulate behind individual slits.',
      ],
    },
    {
      summary: 'How the simulation models the experiment',
      paragraphs: [
        'The electron is described by a wavefunction ψ(y, t) that propagates as a coherent spatial wave and is detected only as a localized, probabilistic event via the Born rule.',
        'Quantized particles are absorbed by the opaque barrier; only those entering an open slit emerge on the far side. Emission flux changes the arrival rate, not the probability law or propagation speed.',
        'Interpretations differ on what happens between emission and detection; the simulation reports measured statistics and does not choose an interpretation.',
      ],
    },
  ],
} as const;

export function detectorStatusText(state: DoubleSlitRunState): string {
  if (sourceRegimeOf(state) === 'wave') {
    return 'Classical continuous wave: which-way detection is locked; no quanta are emitted.';
  }
  if (state.slits === 1) return SINGLE_SLIT_DETECTOR_NOTE;
  if (state.detector === 'coherent') {
    return 'Which-way OFF (D = 0): all N paths stay coherent.';
  }
  return 'Which-way ON (D = 1): orthogonal records remove all cross terms.';
}

export const SINGLE_SLIT_HARDWARE_STATUS = 'PATH UNAMBIGUOUS';
export const CLASSICAL_WAVE_HARDWARE_STATUS =
  'CLASSICAL WAVE (CONTINUOUS FIELD)';

/** Compact instrument-panel status for the which-way detector hardware. */
export function detectorHardwareStatus(state: DoubleSlitRunState): string {
  if (sourceRegimeOf(state) === 'wave') return CLASSICAL_WAVE_HARDWARE_STATUS;
  if (state.slits === 1) return SINGLE_SLIT_HARDWARE_STATUS;
  if (state.detector === 'coherent') {
    return 'SENSOR BYPASS · D = 0 · COHERENT SUPERPOSITION';
  }
  return 'SENSOR ACTIVE · D = 1 · WHICH-WAY RECORD';
}

export interface DoubleSlitBanner {
  regime: 'wave' | 'coherent' | 'measured';
  tag: '[CLASSICAL WAVE]' | '[COHERENT]' | '[MEASURED]';
  text: string;
}

/**
 * Live cause-and-effect status line shown directly below the viewport.
 * Fringe and envelope counts follow the active geometry; the emission flux
 * never changes this summary because it never changes the probability law.
 */
export function doubleSlitBanner(
  state: DoubleSlitRunState,
  params: { wavelengthPm?: number; slitDistanceUm?: number } = {},
): DoubleSlitBanner {
  const wavelengthPm = params.wavelengthPm ?? DOUBLE_SLIT_CONFIG.wavelength.defaultPm;
  const slitDistanceUm = params.slitDistanceUm ?? DOUBLE_SLIT_CONFIG.slitDistance.defaultUm;
  const wave = sourceRegimeOf(state) === 'wave';
  if (wave) {
    if (state.slits === 1) {
      return {
        regime: 'wave',
        tag: '[CLASSICAL WAVE]',
        text: '1 Slit -> Continuous Field -> Diffraction Intensity Gradient I(θ)',
      };
    }
    const fringeCount = visibleFringeCount(
      DOUBLE_SLIT_CONFIG.screenHalfHeightUm * 1e-6,
      DOUBLE_SLIT_CONFIG.screenDistanceM,
      wavelengthPm * 1e-12,
      slitDistanceUm * 1e-6,
    );
    return {
      regime: 'wave',
      tag: '[CLASSICAL WAVE]',
      text: `${state.slits} Slits -> Continuous Field -> ${fringeCount} Fringes (I(θ) Intensity Gradient)`,
    };
  }
  if (state.slits === 1) {
    return {
      regime: 'coherent',
      tag: '[COHERENT]',
      text: '1 Slit -> Single Path -> Single-Slit Diffraction Envelope (sinc²)',
    };
  }
  if (state.detector === 'coherent') {
    const fringeCount = visibleFringeCount(
      DOUBLE_SLIT_CONFIG.screenHalfHeightUm * 1e-6,
      DOUBLE_SLIT_CONFIG.screenDistanceM,
      wavelengthPm * 1e-12,
      slitDistanceUm * 1e-6,
    );
    return {
      regime: 'coherent',
      tag: '[COHERENT]',
      text: `${state.slits} Slits -> Pure Superposition -> ${fringeCount} Fringes (Wave Interference)`,
    };
  }
  return {
    regime: 'measured',
    tag: '[MEASURED]',
    text: `Which-Way Active -> Phase Coherence Lost -> ${state.slits} Classical Envelopes`,
  };
}

/** Short status sentence that explains the current slit/detector regime. */
export function doubleSlitHint(state: DoubleSlitRunState): string {
  if (sourceRegimeOf(state) === 'wave') {
    if (state.slits === 1) {
      return 'Laser / continuous wave, 1 slit: coherent Huygens-Fresnel wavefronts produce the continuous single-slit intensity gradient I(θ) ∝ sinc²(β); which-way detection is locked.';
    }
    return `Laser / continuous wave, ${state.slits} slits: coherent Huygens-Fresnel wavefronts interfere and the phosphor screen shows the continuous intensity I(θ); which-way detection is locked.`;
  }
  if (state.slits === 1) {
    return '1 slit (control): no which-way alternative; the screen shows the single-slit diffraction envelope sinc²(β).';
  }
  if (state.slits === 2) {
    if (state.detector === 'coherent') {
      return '2 slits, unobserved: the cross term survives; P(y) = |ψ₁ + ψ₂|² = |ψ₁|² + |ψ₂|² + 2 Re(ψ₁*ψ₂) builds fringes.';
    }
    return '2 slits, observed: path detection removes the cross term; P(y) = |ψ₁|² + |ψ₂|² leaves two clumps.';
  }
  if (state.detector === 'coherent') {
    return '3 slits, unobserved: P(y) = |ψ₁ + ψ₂ + ψ₃|² adds a secondary maximum between principal fringes.';
  }
  return '3 slits, observed: all cross terms vanish; P(y) = |ψ₁|² + |ψ₂|² + |ψ₃|² leaves three clumps.';
}

export const DOUBLE_SLIT_REFERENCE: SimulationReference = {
  kicker: 'Scientific card',
  heading: 'Derivation: N-path amplitudes, Born rule, and decoherence',
  formulas: [
    {
      when: { slits: '1' },
      latex: '|\\psi(y)\\rangle = \\psi_1(y)',
      caption:
        'One slit, one spatial path: no which-way alternative exists, so the detector stays inactive.',
    },
    {
      when: { slits: '2', detector: 'coherent' },
      latex:
        '|\\psi(y)\\rangle = \\frac{1}{\\sqrt{2}}\\left(\\psi_1(y) + \\psi_2(y)\\right)',
      caption:
        'Two-slit superposition: both path amplitudes are present until a localized detection occurs.',
    },
    {
      when: { slits: '2', detector: 'decoupled' },
      latex:
        '\\begin{aligned}\n|\\Psi\\rangle = \\frac{1}{\\sqrt{2}}\\Bigl(&|\\psi_1\\rangle|D_1\\rangle \\\\\n&+ |\\psi_2\\rangle|D_2\\rangle\\Bigr)\n\\end{aligned}',
      caption:
        'Path detection entangles the electron with two distinguishable, orthogonal detector records.',
    },
    {
      when: { slits: '3', detector: 'coherent' },
      latex:
        '\\begin{aligned}\n|\\psi(y)\\rangle = \\frac{1}{\\sqrt{3}}\\Bigl(&\\psi_1(y) + \\psi_2(y) \\\\\n&+ \\psi_3(y)\\Bigr)\n\\end{aligned}',
      caption:
        'Three-slit superposition: all three path amplitudes add coherently before detection.',
    },
    {
      when: { slits: '3', detector: 'decoupled' },
      latex:
        '|\\Psi\\rangle = \\frac{1}{\\sqrt{3}}\\sum_{n=1}^{3}|\\psi_n\\rangle|D_n\\rangle',
      caption:
        'Each of the three paths is tagged by an orthogonal which-way detector state.',
    },
    {
      when: { slits: '1' },
      latex:
        'P(y) = |\\psi_1(y)|^2 \\propto \\operatorname{sinc}^2(\\beta)',
      caption:
        'Born rule for one path; the finite slit width fixes the diffraction envelope.',
    },
    {
      when: { slits: '2', detector: 'coherent' },
      latex:
        '\\begin{aligned}\nP(y) &= |\\psi_1 + \\psi_2|^2 \\\\\n&= |\\psi_1|^2 + |\\psi_2|^2 \\\\\n&\\quad + 2\\operatorname{Re}(\\psi_1^*\\psi_2)\n\\end{aligned}',
      caption:
        'Born rule with the two-path interference cross term; detection positions follow this density.',
    },
    {
      when: { slits: '2', detector: 'decoupled' },
      latex: 'P(y) = |\\psi_1|^2 + |\\psi_2|^2',
      caption:
        'No cross term survives: the two paths add as independent probabilities, leaving two clumps.',
    },
    {
      when: { slits: '3', detector: 'coherent' },
      latex:
        '\\begin{aligned}\nP(y) &= |\\psi_1 + \\psi_2 + \\psi_3|^2 \\\\\n&= \\sum_{n=1}^{3}|\\psi_n|^2 \\\\\n&\\quad + 2\\sum_{m<n}\\operatorname{Re}(\\psi_m^*\\psi_n)\n\\end{aligned}',
      caption:
        'Three-path Born rule with three pairwise cross terms (m < n).',
    },
    {
      when: { slits: '3', detector: 'decoupled' },
      latex: 'P(y) = |\\psi_1|^2 + |\\psi_2|^2 + |\\psi_3|^2',
      caption:
        'Decohered sum of three independent probabilities: every cross term is zero.',
    },
    {
      when: { slits: '2', detector: 'coherent' },
      latex:
        '\\begin{aligned}\nI(\\theta) &= I_0 \\cos^2\\!\\left(\\frac{\\pi d \\sin\\theta}{\\lambda}\\right) \\\\\n&\\quad \\times \\operatorname{sinc}^2\\!\\left(\\frac{\\pi a \\sin\\theta}{\\lambda}\\right)\n\\end{aligned}',
      caption:
        'Exact two-slit Fraunhofer intensity: cos² is the two-path interference factor and sinc² is the finite-width single-slit envelope, with sinθ = y/√(y² + L²), a = 5 µm, and d the slit separation.',
    },
    {
      when: { slits: '2', detector: 'decoupled' },
      latex: 'I(\\theta) = I_1(\\theta) + I_2(\\theta)',
      caption:
        'Classical measured sum: no cross term survives after path detection. The simulation draws the two localized branch envelopes as a schematic P(y) = |ψ₁|² + |ψ₂|² behind the slits.',
    },
    {
      when: { slits: ['2', '3'] },
      latex:
        '\\begin{aligned}\n\\operatorname{Tr}_{\\mathrm{det}}(\\rho) &\\;\\Longrightarrow\\; \\text{interference terms} \\\\\n&\\qquad \\to 0\n\\end{aligned}',
      caption:
        'Tracing over orthogonal detector records (⟨Dₘ|Dₙ⟩ = 0) removes all off-diagonal path coherence.',
    },
    {
      when: { detector: 'coherent' },
      latex:
        '\\begin{aligned}\nI(\\theta) &\\propto \\operatorname{sinc}^2(\\beta) \\\\\n\\beta &= \\frac{\\pi a \\sin\\theta}{\\lambda}\n\\end{aligned}',
      caption:
        'Coherent finite-slit diffraction envelope; a is the fixed slit width and θ is the angle from the optical axis.',
    },
    {
      when: { detector: 'decoupled' },
      latex:
        '\\begin{aligned}\nP(y) &\\propto \\sum_{n=1}^{N}\\exp\\!\\left(-\\frac{(y-x_n)^2}{2\\sigma^2}\\right) \\\\\n\\sigma &= 0.16\\,d\n\\end{aligned}',
      caption:
        'Schematic localized branch envelopes centred at x_n = (n − (N + 1)/2)d; a visualization of P = Σ|ψ_n|², not the far-field Fraunhofer distribution.',
    },
    {
      when: { slits: '1' },
      latex: '\\sin\\theta_1 = \\frac{\\lambda}{a}',
      caption: 'First diffraction minimum for a single slit of width a.',
    },
    {
      when: { slits: '2', detector: 'coherent' },
      latex: '\\Delta y = \\frac{L\\lambda}{d}',
      caption: 'Principal fringe spacing for two unobserved slits.',
    },
    {
      when: { slits: '3', detector: 'coherent' },
      latex: '\\Delta y = \\frac{L\\lambda}{d}',
      caption:
        'Principal maxima for three unobserved slits have spacing Lλ/d, with one secondary maximum between adjacent principal maxima.',
    },
    {
      latex: '\\lambda = \\frac{h}{p}',
      caption: 'de Broglie relation between wavelength λ and momentum p.',
    },
  ],
  paragraphs: [
    {
      label: 'Observed',
      text: 'Each electron is detected at one localized point. With no which-way record, 2 slits build fringes and 3 slits add a secondary maximum between principal fringes. With which-way detection, every cross term vanishes and impacts accumulate in independent clumps behind the slits. A 1-slit control has no which-way alternative and shows only the diffraction envelope. Amber impacts mark unobserved detections; cool gray impacts mark observed detections.',
    },
    {
      label: 'Measurement',
      text: 'With D = 1 the electron and detectors share an entangled state. Because the records |D_n⟩ are orthogonal, the reduced density matrix for the electron contains no path coherence. Detection statistics therefore add as probabilities, not amplitudes. The loss of interference is caused by distinguishable which-way information and environmental entanglement, not by a conscious observer or a mechanical bump. Toggling the detector changes only the probability law for new arrivals; the emission rate and propagation speed stay identical.',
    },
    {
      label: 'Interpretation',
      text: 'Quantum mechanics predicts probabilities for localized detections through the Born rule. Interpretations differ on what happens between emission and detection; this simulation reports the measured statistics and does not choose an interpretation.',
    },
    {
      label: 'Source regime',
      text: 'Laser / Continuous Wave is a classical continuous field: Huygens-Fresnel wavefronts pass through the open slits and interfere, and the phosphor screen shows the continuous intensity gradient I(θ) with no quanta. Which-way detection is locked in this regime because there is no localized particle path to record. Quantized Particles (Single Electrons/Photons) is the quantum regime: localized impacts accumulate point-by-point. With Which-Way BYPASS, emerging trajectories sample the interference density P(y) = |Σ ψ_n|²; with Which-Way ACTIVE, the cross terms vanish and impacts build independent classical envelopes behind the active slits. Quantized particles aimed at the opaque barrier are absorbed; only those entering an open slit emerge on the far side.',
    },
  ],
  approximations:
    'Paraxial far-field (Fraunhofer) model in one transverse screen coordinate y at L = 1 m; screen spans ±30 µm. Monochromatic scalar matter wave with de Broglie wavelength λ; ideal infinitely thin barrier with 1, 2, or 3 identical rectangular slits of fixed width a = 5 µm, equally spaced by d. Coherent N-slit density: P(y) ∝ sinc²(β) |(1/N) Σ exp(i 2π x_n sinθ / λ)|², with slit centres x_n = (n − (N − 1)/2)d and sinθ = y/√(y² + L²). For N = 2 this reduces to sinc²(β) cos²(π d sinθ / λ); for N = 3 it gives principal maxima separated by Lλ/d with one secondary maximum between them. Classical continuous-wave mode uses the same coherent N-slit intensity I(θ) to draw the continuous phosphor-screen gradient and white curve, without quantized impacts. Measured N-slit density: the incoherent sum P(y) = Σ |ψ_n(y)|² is drawn with each branch as a localized Gaussian envelope (σ = 0.16 d) centred behind its geometric slit projection x_n; this is a schematic visualization of decohered impacts behind each slit, not the far-field Fraunhofer limit, where every branch would share the same broad envelope. In quantized mode, source-to-barrier and slit-to-screen trajectories are schematic straight-line guides, not computed Bohmian or Feynman paths: a fixed fraction of emitted particles strikes the opaque barrier and is absorbed, while each transmitted particle enters strictly inside an open slit and then reaches a screen position sampled from the active probability density. Propagation is shown at fixed visual speed and the emission cadence depends only on flux, never on detector state; barrier and screen are not drawn to scale. Scattering inside a detector, finite coherence length, and detector back-action dynamics are not modeled.',
  sources: [
    {
      label:
        'Young, T. (1802). “The Bakerian Lecture: On the Theory of Light and Colours.” Philosophical Transactions of the Royal Society of London 92, 12–48.',
      url: 'https://doi.org/10.1098/rstl.1802.0004',
    },
    {
      label:
        'Feynman, R. P., Leighton, R. B. & Sands, M. (1965). The Feynman Lectures on Physics, Vol. III, Chapter 1: Quantum Behavior.',
      url: 'https://www.feynmanlectures.caltech.edu/III_01.html',
    },
    {
      label:
        'Jönsson, C. (1961). “Elektroneninterferenzen an mehreren künstlich hergestellten Feinspalten.” Zeitschrift für Physik 161, 454–474.',
      url: 'https://doi.org/10.1007/BF01342460',
    },
    {
      label:
        'Tonomura, A., Endo, J., Matsuda, T., Kawasaki, T. & Ezawa, H. (1989). “Demonstration of single-electron buildup of an interference pattern.” American Journal of Physics 57(2), 117–120.',
      url: 'https://doi.org/10.1119/1.16104',
    },
  ],
};
