import type {
  SimulationParameter,
  SimulationReference,
} from '../lib/lesson-content';
import {
  TWIN_PARADOX_LIMITS,
  type TwinParadoxRunState,
} from '../lib/twin-paradox-state';
import {
  ageDifferenceYears,
  dopplerClockRate,
  dopplerFactorInbound,
  dopplerFactorOutbound,
  gamma,
  isTravellerYounger,
  roundTripEarthTimeYears,
  travellerProperTimeYears,
  yearsToSeconds,
} from '../physics/twin-paradox';

/** Display-side parameter ranges. Physics runs in c = 1 units (ly, yr). */
export const TWIN_PARADOX_CONFIG = {
  speed: {
    minC: TWIN_PARADOX_LIMITS.v.min,
    maxC: TWIN_PARADOX_LIMITS.v.max,
    stepC: TWIN_PARADOX_LIMITS.v.step,
    defaultC: TWIN_PARADOX_LIMITS.v.default,
  },
  distance: {
    minLy: TWIN_PARADOX_LIMITS.L.min,
    maxLy: TWIN_PARADOX_LIMITS.L.max,
    stepLy: TWIN_PARADOX_LIMITS.L.step,
    defaultLy: TWIN_PARADOX_LIMITS.L.default,
  },
} as const;

export const TWIN_PARADOX_PARAMETERS: readonly SimulationParameter[] = [
  {
    key: 'v',
    label: 'Speed v/c',
    shortLabel: 'Speed',
    symbol: 'β',
    unit: 'c',
    min: TWIN_PARADOX_CONFIG.speed.minC,
    max: TWIN_PARADOX_CONFIG.speed.maxC,
    step: TWIN_PARADOX_CONFIG.speed.stepC,
    value: TWIN_PARADOX_CONFIG.speed.defaultC,
    decimals: 2,
    hint: 'Constant speed on both legs, as a fraction of c. Zero means no round trip.',
  },
  {
    key: 'L',
    label: 'One-way distance L',
    shortLabel: 'Distance',
    symbol: 'L',
    unit: 'ly',
    min: TWIN_PARADOX_CONFIG.distance.minLy,
    max: TWIN_PARADOX_CONFIG.distance.maxLy,
    step: TWIN_PARADOX_CONFIG.distance.stepLy,
    value: TWIN_PARADOX_CONFIG.distance.defaultLy,
    decimals: 0,
    hint: 'One-way distance in the Earth frame; 1 ly = c × 365.25 d = 9.4607×10¹⁵ m.',
  },
];

export interface TwinParadoxResult {
  /** False at v = 0, where no round trip exists. */
  travelling: boolean;
  gamma: number;
  earthYears: number;
  travellerYears: number;
  differenceYears: number;
  earthSeconds: number;
  travellerSeconds: number;
  differenceSeconds: number;
  /** Outbound (receding) received period / emitted period. */
  dopplerOutbound: number;
  /** Inbound (approaching) received period / emitted period. */
  dopplerInbound: number;
  clockRateOutbound: number;
  clockRateInbound: number;
  /** Pulses emitted once per proper year before reunion. */
  earthPulses: number;
  travellerPulses: number;
}

/** Exact special-relativistic result for speed v/c and one-way distance L. */
export function twinParadoxResult(v: number, L: number): TwinParadoxResult {
  const travelling = isTravellerYounger(v);
  const g = gamma(v);
  if (!travelling) {
    return {
      travelling: false,
      gamma: g,
      earthYears: Number.POSITIVE_INFINITY,
      travellerYears: Number.POSITIVE_INFINITY,
      differenceYears: 0,
      earthSeconds: Number.POSITIVE_INFINITY,
      travellerSeconds: Number.POSITIVE_INFINITY,
      differenceSeconds: 0,
      dopplerOutbound: 1,
      dopplerInbound: 1,
      clockRateOutbound: 1,
      clockRateInbound: 1,
      earthPulses: 0,
      travellerPulses: 0,
    };
  }
  const earthYears = roundTripEarthTimeYears(L, v);
  const travellerYears = travellerProperTimeYears(L, v);
  const differenceYears = ageDifferenceYears(L, v);
  return {
    travelling: true,
    gamma: g,
    earthYears,
    travellerYears,
    differenceYears,
    earthSeconds: yearsToSeconds(earthYears),
    travellerSeconds: yearsToSeconds(travellerYears),
    differenceSeconds: yearsToSeconds(differenceYears),
    dopplerOutbound: dopplerFactorOutbound(v),
    dopplerInbound: dopplerFactorInbound(v),
    clockRateOutbound: dopplerClockRate(v, 'outbound'),
    clockRateInbound: dopplerClockRate(v, 'inbound'),
    earthPulses: Math.floor(earthYears + 1e-9),
    travellerPulses: Math.floor(travellerYears + 1e-9),
  };
}

export function formatYears(years: number, decimals = 2): string {
  if (!Number.isFinite(years)) return '∞ yr';
  return `${years.toFixed(decimals)} yr`;
}

export function formatYearsNumber(years: number, decimals = 2): string {
  if (!Number.isFinite(years)) return '∞';
  return years.toFixed(decimals);
}

export function formatYearsSeconds(years: number, decimals = 2): string {
  if (!Number.isFinite(years)) return '∞ s';
  const seconds = yearsToSeconds(years);
  return `${seconds.toExponential(decimals)} s`;
}

export interface TwinParadoxReadouts {
  earth: string;
  earthSi: string;
  traveller: string;
  travellerSi: string;
  difference: string;
  differenceSi: string;
  doppler: string;
  dopplerOut: string;
  dopplerIn: string;
  dopplerNote: string;
  trip: string;
}

/** Format all monospace readouts directly from the active state. */
export function twinParadoxReadouts(
  state: TwinParadoxRunState,
): TwinParadoxReadouts {
  const result = twinParadoxResult(state.v, state.L);
  if (!result.travelling) {
    return {
      earth: 'T⊕ = ∞ (no return)',
      earthSi: 'v = 0',
      traveller: 'τ = ∞ (no return)',
      travellerSi: 'v = 0',
      difference: 'Δ = 0.00 yr',
      differenceSi: 'equal ages',
      doppler: 'out ×1.00 · in ×1.00',
      dopplerOut: '×1.00',
      dopplerIn: '×1.00',
      dopplerNote:
        'v = 0: no round trip; both twins stay inertial and age equally.',
      trip: 'v = 0 · no round trip — equal ages',
    };
  }
  const { earthYears, travellerYears, differenceYears } = result;
  return {
    earth: `T⊕ = ${formatYears(earthYears)}`,
    earthSi: formatYearsSeconds(earthYears),
    traveller: `τ = ${formatYears(travellerYears)}`,
    travellerSi: formatYearsSeconds(travellerYears),
    difference: `Δ = ${formatYears(differenceYears)}`,
    differenceSi: formatYearsSeconds(differenceYears),
    doppler: `out ×${result.dopplerOutbound.toFixed(2)} · in ×${result.dopplerInbound.toFixed(2)}`,
    dopplerOut: `×${result.dopplerOutbound.toFixed(2)}`,
    dopplerIn: `×${result.dopplerInbound.toFixed(2)}`,
    dopplerNote: `Received period vs emitted: receding ×${result.dopplerOutbound.toFixed(2)} (rate ${result.clockRateOutbound.toFixed(2)}×) · approaching ×${result.dopplerInbound.toFixed(2)} (rate ${result.clockRateInbound.toFixed(2)}×)`,
    trip: `Earth-frame trip ${formatYears(earthYears)} · traveller proper time ${formatYears(travellerYears)} · gap ${formatYears(differenceYears)}`,
  };
}

export interface TwinParadoxBanner {
  regime: 'trip' | 'no-trip';
  tag: string;
  text: string;
}

/** Live cause-and-effect status line directly below the viewport. */
export function twinParadoxBanner(
  state: TwinParadoxRunState,
): TwinParadoxBanner {
  const result = twinParadoxResult(state.v, state.L);
  if (!result.travelling) {
    return {
      regime: 'no-trip',
      tag: '[NO TRIP]',
      text: 'v = 0 -> Traveller stays with Earth -> Equal ages',
    };
  }
  return {
    regime: 'trip',
    tag: '[PROPER TIME]',
    text: `v = ${state.v.toFixed(2)} c · L = ${state.L.toFixed(0)} ly -> T⊕ = ${formatYears(result.earthYears)}, τ = ${formatYears(result.travellerYears)} -> Traveller returns ${formatYears(result.differenceYears)} younger`,
  };
}

/** Short state-dependent explanation for tooltips and tests. */
export function twinParadoxHint(state: TwinParadoxRunState): string {
  const result = twinParadoxResult(state.v, state.L);
  if (!result.travelling) {
    return 'At v = 0 there is no round trip; both twins stay inertial at x = 0 and age equally.';
  }
  return `At v = ${state.v.toFixed(2)} c over L = ${state.L.toFixed(0)} ly: T⊕ = ${formatYears(result.earthYears)} (2L/v) and τ = ${formatYears(result.travellerYears)} (T⊕/γ); the traveller returns ${formatYears(result.differenceYears)} younger. Receding pulses arrive with period stretched by D₊ = ${result.dopplerOutbound.toFixed(2)}; approaching pulses arrive compressed by D₋ = ${result.dopplerInbound.toFixed(2)}.`;
}

export const TWIN_PARADOX_BRIEF = {
  takeaway:
    'The travelling twin returns younger because their curved path through spacetime accumulates less proper time than the Earth twin’s straight worldline.',
  prompts: [
    'Raise Speed v/c toward 0.99: Earth’s T⊕ nears 2L/c while traveller τ shrinks.',
    'Change Distance L: both elapsed times scale together, so τ/T⊕ = 1/γ stays fixed.',
    'Toggle Signal pulses: receding periods stretch by D₊, approaching ones compress by D₋.',
  ],
  legend: [
    {
      label: 'Worldlines',
      text: 'Cool vertical line is Earth at x = 0; amber V is the traveller out to (L, T⊕/2) and back.',
    },
    {
      label: 'Light signals',
      text: 'Cool lines are Earth → traveller, one per Earth year; amber lines are traveller → Earth, one per traveller proper year. All are 45° because c = 1.',
    },
    {
      label: 'Turnaround',
      text: 'Ring at (L, T⊕/2) marks the instantaneous reversal; the return leg mirrors the outbound speed.',
    },
    {
      label: 'Clock panel',
      text: 'Earth T⊕, traveller τ, the reunion gap Δ = T⊕ − τ, and the received-period Doppler factors D₊ (receding) and D₋ (approaching).',
    },
    {
      label: 'Earth-frame now',
      text: 'The moving dashed line joins events at the same Earth-frame time; the traveller’s proper clock runs at 1/γ of Earth’s rate.',
    },
  ],
  details: [
    {
      summary: 'Why the traveller is younger',
      paragraphs: [
        'In flat spacetime the proper time along a worldline is τ = ∫ dt/γ. Between departure and reunion, the inertial Earth twin follows a straight vertical worldline; the traveller follows two tilted segments joined at the turnaround. In Minkowski geometry the straight inertial path has the largest proper time, so the traveller accumulates less.',
        'Each inertial leg is symmetric when viewed from its own rest frame: on the outbound leg each twin sees the other’s pulses redshifted; on the inbound leg each sees the other’s pulses blueshifted. The symmetry is broken because the traveller changes inertial frame at turnaround while Earth stays in one frame. Acceleration is needed to make the return possible, but the size of the age gap is fixed by the spacetime path (speed and distance), not by the acceleration profile.',
      ],
    },
    {
      summary: 'How the Doppler accounting closes',
      paragraphs: [
        'Both twins agree on every signal arrival. On the receding leg a pulse period is stretched by D₊ = √((1+β)/(1−β)) and the received clock appears to run at rate 1/D₊. On the approaching leg the period is compressed by D₋ = √((1−β)/(1+β)) and the apparent rate is 1/D₋ = D₊.',
        'Earth receives the traveller’s slow signals for the longer Earth-frame interval (T⊕/2 + L) and the fast signals for (T⊕/2 − L); the two intervals contain the same number τ/2 of traveller pulses, for τ pulses in total. Earth emits T⊕/2 pulses on each half of its timeline. Because the traveller moves away and then returns, the traveller receives Earth’s slow signals for proper time (τ/2)(1−β) at rate 1/D₊ (yielding (T⊕/2)(1−β) pulses), and fast signals for (τ/2)(1+β) at rate D₊ (yielding (T⊕/2)(1+β) pulses). These proper-time reception windows sum to τ, and the received pulses sum exactly to T⊕. Each twin therefore counts the same pulses the other actually sent: Earth receives τ pulses, the traveller receives T⊕ pulses.',
        'The arrival-time formulas in the reference card are exact piecewise solutions of the c = 1 light-cone condition for this model. They resolve the apparent symmetry without treating either twin as privileged.',
      ],
    },
    {
      summary: 'What is modeled and what is not',
      paragraphs: [
        'The model is special relativity in 1 + 1 dimensions (one space axis, one time axis) with flat spacetime and no gravity. The traveller’s speed is constant on each leg and the turnaround is instantaneous (zero duration); a smooth physical turnaround changes the proper time only through the detailed acceleration phase, which is outside this idealized model.',
        'One-year pulses are emitted at each twin’s own proper-time rate of one pulse per year. The canvas draws all light rays at 45° in c = 1 coordinates; the animation advances at a fixed visual pace and is not a real-time clock. The scientific claim is the proper-time and Doppler arithmetic, not the visual speed.',
      ],
    },
  ],
} as const;

export const TWIN_PARADOX_REFERENCE: SimulationReference = {
  kicker: 'Scientific card',
  heading: 'Derivation: proper time, reunion clocks, and Doppler factors',
  formulas: [
    {
      latex: '\\beta = \\frac{v}{c}, \\qquad \\gamma = \\frac{1}{\\sqrt{1-\\beta^{2}}}',
      caption:
        'Speed fraction β = v/c and Lorentz factor γ. The instrument stores velocities as β and runs internally with c = 1 (L in light-years, time in years).',
    },
    {
      when: { trip: 'yes' },
      latex: 'T_\\oplus = \\frac{2L}{v} = \\frac{2L}{\\beta}',
      caption:
        'Earth-frame round-trip time for one-way distance L: outbound L/v plus inbound L/v. In SI, L is in metres and v in m/s; in natural units L is in ly and T⊕ in years.',
    },
    {
      when: { trip: 'yes' },
      latex:
        '\\tau = \\frac{T_\\oplus}{\\gamma} = \\frac{2L}{\\beta\\gamma} = \\frac{2L}{\\beta}\\sqrt{1-\\beta^{2}}',
      caption:
        'Traveller proper time along both constant-speed legs, with γ = 1/√(1−β²). At reunion τ < T⊕ for every 0 < β < 1.',
    },
    {
      when: { trip: 'yes' },
      latex:
        '\\Delta\\tau = T_\\oplus - \\tau = T_\\oplus\\left(1-\\frac{1}{\\gamma}\\right) > 0',
      caption:
        'Reunion age gap: the traveller is younger by Δτ. The gap grows with speed and distance; at v = 0 no round trip exists, but the limit as β → 0⁺ has Δτ → 0.',
    },
    {
      when: { trip: 'no' },
      latex:
        '\\beta = 0:\\quad T_\\oplus = \\tau \\to \\infty,\\qquad \\Delta\\tau = 0',
      caption:
        'At v = 0 no round trip occurs: both twins remain co-located at rest at x = 0, elapsed times accumulate identically (t = τ), and the age gap Δτ is strictly 0. The limit as β → 0⁺ of the round-trip formulas has Δτ → 0.',
    },
    {
      latex:
        '\\begin{aligned} d\\tau &= \\sqrt{1-\\beta^{2}}\\,dt = \\frac{dt}{\\gamma} \\\\ \\tau &= \\int_{\\text{trip}} \\frac{dt}{\\gamma} \\end{aligned}',
      caption:
        'Proper-time line element in flat Minkowski spacetime (ds² = c²dt² − dx², c = 1). Earth’s straight inertial worldline between departure and reunion has the largest proper time.',
    },
    {
      when: { trip: 'yes' },
      latex:
        'D_+ = \\sqrt{\\frac{1+\\beta}{1-\\beta}} \\ge 1, \\qquad D_- = \\sqrt{\\frac{1-\\beta}{1+\\beta}} \\le 1',
      caption:
        'Relativistic Doppler period factors: D₊ on the outbound (receding) leg stretches the received period (redshift); D₋ on the inbound (approaching) leg compresses it (blueshift). Their product is D₊D₋ = 1.',
    },
    {
      when: { trip: 'yes' },
      latex:
        '\\frac{f_{\\text{rec}}}{f_{\\text{emit}}} = \\frac{1}{D_\\pm}, \\qquad \\text{apparent clock rate} = \\frac{1}{D_\\pm}',
      caption:
        'Received frequency and apparent ticking rate relative to the emitter. On the receding leg the other clock appears slow by 1/D₊; on the approaching leg it appears fast by 1/D₋ = D₊.',
    },
    {
      when: { signals: 'on', trip: 'yes' },
      latex:
        '\\begin{aligned} t_r &= \\frac{t_e}{1-\\beta} && t_e \\le \\frac{L(1-\\beta)}{\\beta} \\\\ t_r &= \\frac{t_e + 2L}{1+\\beta} && t_e > \\frac{L(1-\\beta)}{\\beta} \\end{aligned}',
      caption:
        'Exact Earth-frame reception time t_r at the traveller for a light pulse emitted from Earth at t_e. The switch marks the pulse that reaches the traveller exactly at turnaround.',
    },
    {
      when: { signals: 'on', trip: 'yes' },
      latex:
        '\\begin{aligned} \\tau_{1/2} &= \\frac{L}{\\beta\\gamma} \\\\ t_r &= \\tau_e D_+ && \\tau_e \\le \\tau_{1/2} \\\\ t_r &= \\frac{L(1+\\beta)}{\\beta} + \\left(\\tau_e-\\tau_{1/2}\\right)D_- && \\tau_e > \\tau_{1/2} \\end{aligned}',
      caption:
        'Exact Earth-frame reception time t_r at Earth for a pulse emitted by the traveller at proper time τ_e. The traveller sends one pulse per proper year; all rays are 45° lines in the c = 1 diagram.',
    },
    {
      latex:
        '\\lim_{\\beta\\to 0^+}\\frac{\\tau}{T_\\oplus} = 1, \\qquad \\lim_{\\beta\\to 1^-}\\frac{\\tau}{T_\\oplus} = 0',
      caption:
        'Limits of the proper-time ratio τ/T⊕ = √(1−β²): equal aging in the slow limit (where T⊕ diverges at fixed L) and complete time dilation as v → c.',
    },
    {
      latex:
        '1\\,\\text{ly} = c\\cdot 365.25\\,\\text{d} = 9.4607\\times 10^{15}\\,\\text{m}, \\qquad 1\\,\\text{yr} = 31\\,557\\,600\\,\\text{s}',
      caption:
        'SI display conversions. The physics core computes in c = 1 units (1 ly per year) and converts to metres and seconds only for the readouts.',
    },
  ],
  paragraphs: [
    {
      label: 'Observed',
      text: 'The Earth twin’s clock reads T⊕ = 2L/v at reunion; the traveller’s clock reads τ = T⊕/γ = T⊕√(1−β²), which is strictly smaller for any 0 < β < 1. The traveller returns younger by Δτ = T⊕ − τ. This is an exact kinematic prediction of special relativity in flat spacetime; tests of time dilation with atomic clocks, muon lifetimes, and particle beams agree with the same γ factor.',
    },
    {
      label: 'Measurement',
      text: 'With signal pulses on, the diagram shows one light ray from each twin per year of that twin’s proper time. Receding pulses are received with period stretched by D₊ = √((1+β)/(1−β)); approaching pulses are compressed by D₋ = √((1−β)/(1+β)). Earth sees the traveller redshifted for the longer interval T⊕/2 + L and blueshifted for T⊕/2 − L, while the traveller sees Earth redshifted for proper-time window (τ/2)(1−β) and blueshifted for (τ/2)(1+β). Both count the same pulses the other emitted, so the Doppler bookkeeping is symmetric event by event even though the total proper times differ.',
    },
    {
      label: 'Interpretation',
      text: 'The comparison is made at a single reunion event where both twins are colocated, so all inertial frames agree on the two clock readings. The traveller’s worldline is not inertial: it reverses direction at turnaround. Acceleration is required for the return, but the age gap is determined by the proper time along the path in flat spacetime; the instantaneous-turnaround model isolates that kinematic effect. No preferred frame or conscious observer enters the result.',
    },
    {
      label: 'Scope',
      text: 'Units are internal c = 1 with distance in light-years and time in years: 1 ly is the distance light travels in one Julian year (365.25 days = 31,557,600 s), so c = 1 ly/yr. The readouts also display SI seconds using 1 ly = 9.4607×10¹⁵ m. The distance slider labels L in light-years, and the velocity slider labels v in units of c. The model is special relativity in 1 + 1 flat spacetime, with constant speed on each leg and an instantaneous turnaround; acceleration profiles, gravity, and expansion are outside its scope.',
    },
  ],
  approximations:
    'Special relativity only in 1 + 1 flat spacetime (one spatial dimension and time), no gravity and no cosmological expansion. Constant speed β on the outbound and inbound legs; the turnaround at (L, T⊕/2) is instantaneous, so the acceleration phase has zero duration and is not drawn. One-year signal pulses are ideal light rays emitted once per proper year (one per Earth year for Earth, one per traveller proper year for the traveller), with no detector noise or finite pulse duration. The Minkowski diagram uses equal x and t scales in c = 1 units so every light ray is at 45°; the canvas is schematic and not a photograph. Animation advances at a fixed visual pace independent of physical durations, and pauses when hidden or off-screen. Scaled readouts use exact formulas rounded to the displayed decimals; at v = 0 no round trip exists and both ages are shown as infinite with zero gap.',
  figure: {
    src: 'reference/twin-paradox-minkowski.svg',
    alt: 'Minkowski diagram of the twin paradox with Earth’s vertical worldline, the traveller’s tilted outbound and inbound worldlines, and light signals connecting them.',
    caption:
      'Minkowski diagram of the twin paradox. Original by Tgr, vector version by Acdx, via Wikimedia Commons.',
    author: 'Tgr (original), Acdx (vector)',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Twin_Paradox_Minkowski_Diagram.svg',
  },
  sources: [
    {
      label:
        'Einstein, A. (1905). “On the Electrodynamics of Moving Bodies.” Annalen der Physik 17, 891–921; public-domain English translation on Fourmilab.',
      url: 'https://www.fourmilab.ch/etexts/einstein/specrel/www/',
    },
    {
      label:
        'Minkowski, H. (1909). “Space and Time.” Physikalische Zeitschrift 10, 104–111; English translation on Wikisource.',
      url: 'https://en.wikisource.org/wiki/Translation:Space_and_Time',
    },
    {
      label:
        'OpenStax (2023). University Physics Volume 3, §5.3 Time Dilation and §5.7 Relativistic Doppler Effect (CC BY 4.0).',
      url: 'https://openstax.org/books/university-physics-volume-3/pages/5-3-time-dilation',
    },
    {
      label:
        'OpenStax (2023). University Physics Volume 3, §5.7 Relativistic Doppler Effect for Light (CC BY 4.0).',
      url: 'https://openstax.org/books/university-physics-volume-3/pages/5-7-doppler-effect-for-light',
    },
  ],
};
