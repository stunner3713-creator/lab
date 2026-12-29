import type {
  SimulationParameter,
  SimulationReference,
} from '../lib/lesson-content';
import {
  BLACK_HOLE_INFORMATION_LIMITS,
  type BlackHoleInformationRunState,
} from '../lib/black-hole-information-state';
import {
  PAGE_TIME,
  PAGE_TIME_ENTROPY,
  evaporationState,
  hawkingRadiationEntropyRelative,
} from '../physics/black-hole-information';

/** Display-side parameter ranges. Physics runs in normalized M0 = 1 units. */
export const BLACK_HOLE_INFORMATION_CONFIG = {
  progress: {
    min: BLACK_HOLE_INFORMATION_LIMITS.progress.min,
    max: BLACK_HOLE_INFORMATION_LIMITS.progress.max,
    step: BLACK_HOLE_INFORMATION_LIMITS.progress.step,
    default: BLACK_HOLE_INFORMATION_LIMITS.progress.default,
  },
  tilt: {
    min: BLACK_HOLE_INFORMATION_LIMITS.tilt.min,
    max: BLACK_HOLE_INFORMATION_LIMITS.tilt.max,
    step: BLACK_HOLE_INFORMATION_LIMITS.tilt.step,
    default: BLACK_HOLE_INFORMATION_LIMITS.tilt.default,
  },
  pageTimePercent: PAGE_TIME * 100,
  pageTimeEntropy: PAGE_TIME_ENTROPY,
  /** Fixed schematic wall-clock seconds for a full evaporation pass. */
  visualSeconds: 24,
} as const;

export const BLACK_HOLE_INFORMATION_PARAMETERS: readonly SimulationParameter[] = [
  {
    key: 'progress',
    label: 'Evaporation progress',
    shortLabel: 'Evaporation',
    symbol: 'τ',
    unit: '%',
    min: BLACK_HOLE_INFORMATION_CONFIG.progress.min,
    max: BLACK_HOLE_INFORMATION_CONFIG.progress.max,
    step: BLACK_HOLE_INFORMATION_CONFIG.progress.step,
    value: BLACK_HOLE_INFORMATION_CONFIG.progress.default,
    decimals: 1,
    hint: 'Evaporation progress τ from 0% (initial mass M₀) to 100% (M → 0).',
  },
  {
    key: 'tilt',
    label: 'Disk tilt',
    shortLabel: 'Tilt',
    symbol: 'i',
    unit: '°',
    min: BLACK_HOLE_INFORMATION_CONFIG.tilt.min,
    max: BLACK_HOLE_INFORMATION_CONFIG.tilt.max,
    step: BLACK_HOLE_INFORMATION_CONFIG.tilt.step,
    value: BLACK_HOLE_INFORMATION_CONFIG.tilt.default,
    decimals: 0,
    hint: 'Camera inclination above the accretion disk plane.',
  },
];

function formatRelative(value: number, decimals = 3): string {
  if (!Number.isFinite(value)) return '∞';
  if (value >= 1000) return value.toExponential(2);
  return value.toFixed(decimals);
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(0)}%`;
}

export interface BlackHoleInformationReadouts {
  horizon: string;
  temperature: string;
  bhEntropy: string;
  radiation: string;
  radiationLabel: string;
  radiationSub: string;
  pageTime: string;
}

/** Format all monospace readouts directly from the active state. */
export function blackHoleInformationReadouts(
  state: BlackHoleInformationRunState,
): BlackHoleInformationReadouts {
  const tau = state.progress / 100;
  const profile = evaporationState(tau, state.model);
  const unitary = state.model === 'unitary';
  return {
    horizon: `r/r₀ = ${formatRelative(profile.horizonRadiusRelative)}`,
    temperature: `T/T₀ = ${formatRelative(profile.temperatureRelative)}`,
    bhEntropy: `S_BH/S₀ = ${formatRelative(profile.bhEntropyRelative)}`,
    radiation: `S_rad/S₀ = ${formatRelative(profile.radiationEntropyRelative)}`,
    radiationLabel: unitary
      ? 'Radiation entropy · Unitary'
      : 'Radiation entropy · Hawking',
    radiationSub: unitary
      ? 'min(S_BH, S_Hawking) / S₀'
      : 'rises monotonically (schematic)',
    pageTime: `τ_P = ${(PAGE_TIME * 100).toFixed(1)}% · S_peak/S₀ = ${PAGE_TIME_ENTROPY.toFixed(3)}`,
  };
}

export interface BlackHoleInformationBanner {
  regime: string;
  tag: string;
  text: string;
}

/** Live cause-and-effect status line directly below the viewport. */
export function blackHoleInformationBanner(
  state: BlackHoleInformationRunState,
): BlackHoleInformationBanner {
  const tau = state.progress / 100;
  const profile = evaporationState(tau, state.model);
  const mass = formatRelative(profile.massFraction);
  const temperature = formatRelative(profile.temperatureRelative);
  const bh = formatRelative(profile.bhEntropyRelative);
  const hawking = formatRelative(hawkingRadiationEntropyRelative(tau));
  const radiation = formatRelative(profile.radiationEntropyRelative);

  if (state.progress === 0) {
    return {
      regime: 'measured',
      tag: '[INITIAL STATE · M₀]',
      text: `τ = 0% -> M/M₀ = 1.000, T/T₀ = 1.000, S_BH/S₀ = 1.000 -> S_rad = 0.000 S₀`,
    };
  }

  if (state.progress === 100) {
    if (state.model === 'unitary') {
      return {
        regime: 'eigenstate',
        tag: '[EVAPORATED · UNITARY]',
        text: `τ = 100% -> horizon vanishes; Page curve returns S_rad/S₀ = 0.000 to the radiation`,
      };
    }
    return {
      regime: 'hawking',
      tag: '[EVAPORATED · INFORMATION LOST]',
      text: `τ = 100% -> horizon vanishes; Hawking S_rad/S₀ = 1.000 remains (information lost in this model)`,
    };
  }

  if (state.model === 'hawking') {
    return {
      regime: 'hawking',
      tag: '[HAWKING · INFORMATION LOST]',
      text: `τ = ${state.progress}% -> M/M₀ = ${mass}, T/T₀ = ${temperature} -> S_rad/S₀ = ${hawking} rising monotonically`,
    };
  }

  if (tau < PAGE_TIME) {
    return {
      regime: 'eigenstate',
      tag: '[UNITARY · PRE-PAGE]',
      text: `τ = ${state.progress}% < τ_P ${(PAGE_TIME * 100).toFixed(1)}% -> S_rad follows Hawking S₀τ = ${radiation}`,
    };
  }

  return {
    regime: 'eigenstate',
    tag: '[UNITARY · POST-PAGE]',
    text: `τ = ${state.progress}% > τ_P ${(PAGE_TIME * 100).toFixed(1)}% -> S_rad = S_BH = ${bh} falling to 0`,
  };
}

/** Short state-dependent description for tooltips and checks. */
export function blackHoleInformationHint(
  state: BlackHoleInformationRunState,
): string {
  const tau = state.progress / 100;
  const profile = evaporationState(tau, state.model);
  const activeLabel =
    state.model === 'unitary'
      ? `unitary Page curve S_rad/S₀ = ${formatRelative(profile.radiationEntropyRelative)}`
      : `Hawking S_rad/S₀ = ${formatRelative(profile.radiationEntropyRelative)}`;
  return `At τ = ${formatPercent(tau)}: M/M₀ = ${formatRelative(profile.massFraction)}, r/r₀ = ${formatRelative(profile.horizonRadiusRelative)}, T/T₀ = ${formatRelative(profile.temperatureRelative)}, S_BH/S₀ = ${formatRelative(profile.bhEntropyRelative)}; ${activeLabel}. Page time τ_P = ${(PAGE_TIME * 100).toFixed(1)}%.`;
}

export const BLACK_HOLE_INFORMATION_BRIEF = {
  takeaway:
    'Semiclassical Hawking emission makes radiation entropy rise monotonically, while unitarity requires the Page curve to peak at the Page time and fall back to zero.',
  prompts: [
    'Drag the viewport to orbit the hole and set its inclination; the Tilt slider follows. Pinch or Ctrl/⌘-scroll to zoom.',
    'Drag left or right on the entropy chart to scrub evaporation progress: the horizon shrinks as M ∝ (1−τ)^(1/3) while T ∝ 1/M climbs.',
    'Switch model between Hawking and Unitary, press Play to evaporate the hole, or double-click the scene to reset the view.',
  ],
  legend: [
    {
      label: 'Shadow & photon ring',
      text: 'Dark disk is the Schwarzschild shadow; the thin bright ring is light bent near the photon sphere at 1.5 r_s.',
    },
    {
      label: 'Accretion disk',
      text: 'Procedural amber disk in the equatorial plane with Keplerian shear; lensing bends its far side around the shadow, and schematic Doppler beaming brightens and cools the approaching side.',
    },
    {
      label: 'Hawking quanta',
      text: 'Small cyan marks with short trails leave near the horizon at a schematic rate; the horizon radius shrinks with evaporation progress.',
    },
    {
      label: 'Page curve chart',
      text: 'Cyan line: Hawking (information lost) rises monotonically. Amber line: Unitary (Page curve) peaks at τ_P and falls to zero. The marker tracks current progress.',
    },
  ],
  details: [
    {
      summary: 'What the sliders and model compute',
      paragraphs: [
        'The model works in units normalized to the initial mass M₀. Evaporation progress τ runs from 0 to 1, so the remaining mass fraction is M/M₀ = (1−τ)^(1/3). The horizon radius r_s = 2GM/c² tracks M, the Hawking temperature T_H ∝ 1/M rises as the hole shrinks, and the Bekenstein-Hawking entropy S_BH ∝ M² falls as (1−τ)^(2/3).',
        'Radiation entropy is schematic. In the Hawking information-lost view it rises monotonically as S_rad/S₀ = τ. In the unitary view the radiation entropy is the Page curve, the minimum of the rising Hawking entropy and the shrinking black-hole entropy: min(τ, (1−τ)^(2/3)). The two curves cross at the Page time τ_P ≈ 0.5698, where the Page curve peaks, and the unitary curve falls to zero at complete evaporation.',
        'Every readout is dimensionless and normalized to its initial value. Changing the model changes the radiation entropy branch and the banner, not the clock, propagation, or the evaporation law.',
        'Direct manipulation stays on the same state: dragging the viewport horizontally orbits the camera and vertically adjusts the disk tilt (quantized to 1° and mirrored by the Tilt slider); dragging the entropy chart pauses playback and scrubs progress; the sliders below always show the exact values.',
      ],
    },
    {
      summary: 'Why the Page curve turns over',
      paragraphs: [
        'Hawking’s 1975 semiclassical calculation treats the outgoing radiation as thermal and mixed, so its entropy keeps growing as the black hole loses mass. If the full quantum evolution is unitary, the final radiation must be pure and its von Neumann entropy must return to zero; the entropy can only rise until about the Page time and then must fall.',
        'Page (1993) estimated the turnover by comparing the radiation entropy with the black hole’s remaining entropy. Modern island and entanglement-wedge calculations (Penington 2019; Almheiri, Engelhardt, Marolf, and Maxfield 2019) reproduce a Page-like curve in simplified gravitational models and support unitarity under their assumptions. They do not by themselves settle the full non-perturbative quantum-gravity problem.',
      ],
    },
    {
      summary: 'What the 3D view models and what it does not',
      paragraphs: [
        'The viewport ray-marches approximate null geodesics of a Schwarzschild black hole (mass M, no spin or charge) in one fragment shader. It draws the shadow, a bright photon ring near the photon sphere, a thin equatorial accretion disk with procedural turbulence, and a procedural lensed starfield with a faint galactic band. The camera dollies with mass, so the horizon shrinks visibly as evaporation progresses without leaving the frame.',
        'The disk samples a tileable procedural noise texture at equatorial-plane crossings: differential Keplerian shear stretches the filaments, and a schematic Doppler beaming and gravitational-redshift factor makes the approaching side brighter and hotter. These are visual cues, not a radiative-transfer calculation. A half-resolution bloom pass adds glow around bright pixels, with a direct-render fallback if float render targets are unavailable.',
        'The Hawking quanta are schematic markers emitted near the projected horizon at a rate that increases with the model temperature; they are not tracked null geodesics or a quantum field calculation. The Page curve chart is an exact plot of the schematic functions in the physics core, not a quantum-gravity simulation. With WebGL2 unavailable or reduced motion requested, the stage draws a single static 2D ring frame instead and still lets you scrub the chart.',
      ],
    },
  ],
} as const;

export const BLACK_HOLE_INFORMATION_REFERENCE: SimulationReference = {
  kicker: 'Scientific card',
  heading: 'Evaporation, black-hole entropy, and the schematic Page curve',
  formulas: [
    {
      latex:
        'M(\\tau) = M_0 (1-\\tau)^{1/3}, \\qquad r_s(\\tau) = \\frac{2GM(\\tau)}{c^2} = r_{s0}(1-\\tau)^{1/3}',
      caption:
        'Remaining mass and Schwarzschild horizon radius in normalized units, with τ = progress in [0, 1]. At τ = 1 the mass and horizon radius vanish.',
    },
    {
      latex:
        'T_H(\\tau) = \\frac{\\hbar c^3}{8\\pi G M(\\tau) k_B} = T_0 (1-\\tau)^{-1/3}',
      caption:
        'Hawking temperature is inversely proportional to mass: T_H/T_0 = M_0/M, so the small hole is hotter and diverges as τ → 1.',
    },
    {
      latex:
        'S_{\\mathrm{BH}}(\\tau) = \\frac{k_B c^3 A}{4G\\hbar} = \\frac{4\\pi k_B G M(\\tau)^2}{\\hbar c} = S_0 (1-\\tau)^{2/3}',
      caption:
        'Bekenstein-Hawking entropy is proportional to horizon area A = 4π r_s² and therefore to M². S_BH falls to zero at complete evaporation.',
    },
    {
      latex:
        'L(\\tau) \\propto A T_H^4 \\propto \\frac{1}{M(\\tau)^2} = \\frac{1}{M_0^2(1-\\tau)^{2/3}}',
      caption:
        'Schematic Hawking luminosity from the Stefan-Boltzmann law: the emitted power rises as the hole shrinks. The animation pace is a fixed visual clock, not this physical rate.',
    },
    {
      when: { model: 'hawking' },
      latex:
        'S_{\\mathrm{rad}}^{\\mathrm{Hawking}}(\\tau) / S_0 = \\tau',
      caption:
        'Active model: Hawking / information lost. Schematic linear approximation of thermal radiation entropy rising monotonically from 0 to S₀ as mass evaporates.',
    },
    {
      when: { model: 'unitary' },
      latex:
        'S_{\\mathrm{rad}}^{\\mathrm{Page}}(\\tau) / S_0 = \\min\\!\\left(\\tau,\\,(1-\\tau)^{2/3}\\right)',
      caption:
        'Active model: unitary Page curve. The curve equals the Hawking radiation entropy before the crossing and the black-hole entropy after it, so it falls to zero at τ = 1.',
    },
    {
      latex:
        '\\tau_P - (1-\\tau_P)^{2/3} = 0 \\quad\\Rightarrow\\quad \\tau_P \\approx 0.5698, \\qquad \\frac{S_{\\mathrm{peak}}}{S_0} \\approx 0.5698',
      caption:
        'Page time from the crossing of the Hawking radiation entropy and the Bekenstein-Hawking entropy. For this schematic model the peak occurs at about 57% of the evaporation lifetime.',
    },
    {
      latex:
        'S_{\\mathrm{BH}} = \\frac{A}{4\\ell_P^2}, \\qquad \\ell_P = \\sqrt{\\frac{\\hbar G}{c^3}}',
      caption:
        'The Bekenstein-Hawking entropy in Planck units; the normalized ratio S_BH/S₀ = (M/M₀)² is independent of the overall coefficient.',
    },
  ],
  paragraphs: [
    {
      label: 'Observed',
      text: 'No experiment has observed a black hole evaporating. The semiclassical prediction is that a Schwarzschild black hole emits thermal Hawking radiation with temperature proportional to 1/M, so it loses mass and its horizon shrinks. If that radiation is treated as thermal and information is lost, its entropy rises monotonically. The Page curve is a theoretical requirement of unitary evolution, not a measured curve.',
    },
    {
      label: 'Mechanisms',
      text: 'Hawking’s calculation combines quantum field theory on a curved Schwarzschild background with the horizon: vacuum modes are scattered into outgoing thermal quanta, giving a negative energy flux into the hole and T_H ∝ ħc³/(GMk_B). Bekenstein and Hawking showed the horizon carries entropy S_BH ∝ A ∝ M². In a unitary description the radiation’s entanglement entropy cannot exceed the black hole’s remaining entropy, so the Page curve turns over at the crossing where the two are equal and must return to zero after the hole disappears.',
    },
    {
      label: 'Interpretation',
      text: 'The tension is between two commitments: the semiclassical Hawking calculation, which yields a mixed thermal final state, and unitary quantum evolution, which preserves information. Hawking’s original information-loss reading is not forced by the semiclassical result; the island and entanglement-wedge constructions show how a Page-like curve can emerge in tractable models. Whether those constructions extend to full quantum gravity, and how the interior is described, remain open research questions.',
    },
    {
      label: 'Scope',
      text: 'The physics core uses normalized units M₀ = 1 and dimensionless ratios: M/M₀, T/T₀, S_BH/S₀, and S_rad/S₀. The model is a non-rotating, uncharged Schwarzschild black hole with no accretion feedback, no greybody factors, and no real time or temperature scale. The viewport is a real-time ray-marched visual approximation with a procedural starfield and a thin equatorial disk, not a general-relativistic magnetohydrodynamics simulation. Orbit azimuth and zoom are view controls and are not stored in the shareable URL; progress, model, and tilt are.',
    },
  ],
  approximations:
    'The Page curve here is a schematic piecewise curve, not a quantum-gravity calculation: S_rad/S₀ = τ for the Hawking branch and min(τ, (1−τ)^(2/3)) for the unitary branch, with the Page time obtained from their crossing at τ_P ≈ 0.5698. The Bekenstein-Hawking entropy is proportional to M² and the Hawking temperature to 1/M; all quantities are normalized to M₀ = 1 with no greybody factors, spin, charge, backreaction details, or physical units. The 3D black hole ray-marches approximate null geodesics of a Schwarzschild spacetime with a thin equatorial disk whose inner edge sits at the Schwarzschild ISCO (3 r_s) and whose outer radius (5.2 r_s) is schematic, a procedural lensed starfield, and a fixed schematic accompanying visual clock. Disk turbulence is a tileable 2D noise texture sampled on equatorial crossings, not a magnetohydrodynamic flow; Doppler beaming and gravitational redshift are schematic multiplicative brightness and color-temperature factors rather than a full relativistic transfer calculation; the photon ring glow is a visual halo centered on the photon sphere; the bloom pass is a stylistic half-resolution blur. Hawking quanta are schematic outward markers near the horizon, not tracked field quanta. Orbit drag changes the viewing azimuth in the renderer and vertical drag adjusts the serialized tilt; the mobile/light rendering lowers the ray-step budget and caps devicePixelRatio at 1.5; when WebGL2 is unavailable or reduced motion is requested, a single static 2D ring frame is drawn instead and chart scrubbing still updates progress.',
  sources: [
    {
      label:
        'Hawking, S. W. (1975). “Particle creation by black holes.” Communications in Mathematical Physics 43, 199–220.',
      url: 'https://doi.org/10.1007/BF02345020',
    },
    {
      label:
        'Page, D. N. (1993). “Information in black hole radiation.” Physical Review Letters 71, 3743–3746.',
      url: 'https://doi.org/10.1103/PhysRevLett.71.3743',
    },
    {
      label:
        'Preskill, J. (1992). “Do black holes destroy information?” arXiv:hep-th/9209058.',
      url: 'https://arxiv.org/abs/hep-th/9209058',
    },
    {
      label:
        'Penington, G. (2019). “Entanglement Wedge Reconstruction and the Information Paradox.” arXiv:1905.08255.',
      url: 'https://arxiv.org/abs/1905.08255',
    },
    {
      label:
        'Almheiri, A., Engelhardt, N., Marolf, D., & Maxfield, H. (2019). “The entropy of bulk quantum fields and the entanglement wedge of an evaporating black hole.” arXiv:1905.08762.',
      url: 'https://arxiv.org/abs/1905.08762',
    },
  ],
};
