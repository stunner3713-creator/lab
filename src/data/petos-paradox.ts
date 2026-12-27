import type {
  SimulationParameter,
  SimulationReference,
} from '../lib/lesson-content';
import type { SegmentOption } from '../lib/segmented-control';
import {
  PETOS_PARADOX_LIMITS,
  type PetosParadoxRunState,
} from '../lib/petos-paradox-state';
import {
  BASELINE_K,
  HUMAN_REFERENCE,
  PETOS_SPECIES,
  apoptosisProbability,
  effectiveHazardK,
  hazardRatioVsNaive,
  naiveRisk,
  observedRisk,
  presetObservedRisk,
  speciesPreset,
  tp53MitigationFactor,
  type SpeciesId,
  type SpeciesPreset,
} from '../physics/petos-paradox';

/** Short biological role badge for the TP53 tumour-suppressor gene. */
export const TP53_GENE_BADGE =
  'Guardian of the genome — repairs DNA or triggers apoptosis in mutated cells';

/** Preset copy-number context for each organism's TP53 genetics. */
export const SPECIES_COPY_CONTEXTS: Readonly<Record<SpeciesId, string>> =
  Object.freeze({
    mouse: '1 copy (standard mammalian baseline)',
    human: '1 copy (standard mammalian baseline)',
    elephant: '20 copies (evolutionary multi-copy defense: 40 alleles)',
    whale: '1 copy (relies on enhanced DNA repair & metabolic redundancy)',
  });

export function speciesCopyContext(species: SpeciesId | SpeciesPreset): string {
  const id = typeof species === 'string' ? species : species.id;
  return SPECIES_COPY_CONTEXTS[id];
}

/** Display-side parameter ranges. The physics core runs in years and cells. */
export const PETOS_PARADOX_CONFIG = {
  tp53: {
    min: PETOS_PARADOX_LIMITS.copies.min,
    max: PETOS_PARADOX_LIMITS.copies.max,
    step: PETOS_PARADOX_LIMITS.copies.step,
  },
  rate: {
    min: PETOS_PARADOX_LIMITS.rate.min,
    max: PETOS_PARADOX_LIMITS.rate.max,
    step: PETOS_PARADOX_LIMITS.rate.step,
    default: PETOS_PARADOX_LIMITS.rate.default,
  },
} as const;

export const PETOS_PARADOX_PARAMETERS: readonly SimulationParameter[] = [
  {
    key: 'tp53',
    label: 'TP53 Tumor-Suppressor Gene Copies',
    shortLabel: 'TP53 gene copies',
    symbol: 'TP53',
    unit: 'copies',
    min: PETOS_PARADOX_CONFIG.tp53.min,
    max: PETOS_PARADOX_CONFIG.tp53.max,
    step: PETOS_PARADOX_CONFIG.tp53.step,
    value: speciesPreset('elephant').tp53Copies,
    decimals: 0,
    hint: `${TP53_GENE_BADGE}. Copies in the haploid genome: humans, mice and whales have 1; African elephants have 20 (1 ancestral gene plus 19 retrogenes).`,
  },
  {
    key: 'rate',
    label: 'Mutation rate multiplier',
    shortLabel: 'Mutation rate',
    symbol: 'μ',
    unit: '×',
    min: PETOS_PARADOX_CONFIG.rate.min,
    max: PETOS_PARADOX_CONFIG.rate.max,
    step: PETOS_PARADOX_CONFIG.rate.step,
    value: PETOS_PARADOX_CONFIG.rate.default,
    decimals: 2,
    hint: 'Multiplier on the species’ baseline effective per-stage mutation rate. Because five stages are required, the hazard scales as μ⁵.',
  },
];

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '-': '⁻',
  '+': '⁺',
};

/** Species presets rendered through the shared SegmentedControl. */
export const SPECIES_OPTIONS: readonly SegmentOption[] = PETOS_SPECIES.map(
  (species) => ({
    value: species.id,
    label: species.shortLabel,
    title: `${species.label} — ${formatCellCount(species.cells)} cells, lifespan ${species.lifespanYears} yr, preset ${species.tp53Copies} TP53 ${species.tp53Copies === 1 ? 'copy' : 'copies'}, baseline rate ×${species.mutationRate}`,
    ariaLabel: `${species.label} preset`,
  }),
);

// ---------------------------------------------------------------------------
// Number formatting (pure, shared by SSR markup, client wiring, and tests)
// ---------------------------------------------------------------------------

/** Convert an integer exponent into Unicode superscript digits. */
export function superscript(value: number): string {
  return String(Math.round(value))
    .split('')
    .map((character) => SUPERSCRIPTS[character] ?? character)
    .join('');
}

/** Format a number in scientific notation with Unicode superscript exponent. */
export function formatScientific(value: number, sig = 2): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const exponent = Math.floor(Math.log10(Math.abs(value)));
  let mantissa = value / 10 ** exponent;
  let shownExponent = exponent;
  let fixed = mantissa.toFixed(Math.max(0, sig - 1));
  if (Number(fixed) >= 10) {
    mantissa /= 10;
    shownExponent += 1;
    fixed = mantissa.toFixed(Math.max(0, sig - 1));
  }
  return `${fixed}×10${superscript(shownExponent)}`;
}

/** Approximate cell count for a species, e.g. "2.1×10¹⁵". */
export function formatCellCount(cells: number): string {
  return formatScientific(cells, 2);
}

/**
 * Format a probability in percent. Values near 1 saturate to ">99.9%" and
 * very small probabilities (< 1e-4) use scientific notation so the naive
 * mouse benchmark (3.9×10⁻¹⁰%) stays readable.
 */
export function formatProbability(probability: number, decimals = 2): string {
  if (!Number.isFinite(probability)) return '—';
  if (probability <= 0) return '0%';
  if (probability >= 0.9995) return '>99.9%';
  if (probability < 1e-4) {
    return `${formatScientific(probability * 100, 2)}%`;
  }
  return `${(probability * 100).toFixed(decimals)}%`;
}

/** Format a dimensionless hazard factor with enough precision to read 0.00865. */
export function formatFactor(factor: number): string {
  if (!Number.isFinite(factor)) return '—';
  if (factor === 0) return '0';
  if (factor >= 0.001 && factor < 10_000) {
    return Number(factor.toPrecision(3)).toString();
  }
  return formatScientific(factor, 2);
}

export function formatMass(massKg: number): string {
  if (massKg < 1) return `${Math.round(massKg * 1000)} g`;
  return `${Math.round(massKg).toLocaleString('en-US')} kg`;
}

export function formatParameterValue(
  key: string,
  value: number,
  decimals: number,
  unit: string,
): string {
  if (key === 'tp53') {
    return `${value.toFixed(0)} ${value === 1 ? 'copy' : 'copies'}`;
  }
  if (key === 'rate') {
    return `×${value.toFixed(decimals)}`;
  }
  return unit ? `${value.toFixed(decimals)} ${unit}` : value.toFixed(decimals);
}

// ---------------------------------------------------------------------------
// Model readouts, banner, and per-species facts
// ---------------------------------------------------------------------------

export interface PetosModelReadouts {
  speciesLabel: string;
  cells: string;
  mass: string;
  lifespan: string;
  naive: string;
  observed: string;
  mitigation: string;
  hazardVsNaive: string;
  apoptosis: string;
  effectiveRate: string;
  speciesFacts: string;
}

export function speciesFacts(species: SpeciesPreset): string {
  return `N ${formatCellCount(species.cells)} · t ${species.lifespanYears} yr · ${formatMass(species.massKg)} · preset ${species.tp53Copies} TP53 ${species.tp53Copies === 1 ? 'copy' : 'copies'} · μ ${species.mutationRate}×`;
}

/** Model-derived monospace readouts for the active state. */
export function petosModelReadouts(
  state: PetosParadoxRunState,
): PetosModelReadouts {
  const species = speciesPreset(state.species);
  const naive = naiveRisk(species);
  const observed = observedRisk(species, state.copies, state.rate);
  const mitigation = tp53MitigationFactor(state.copies);
  const hazard = hazardRatioVsNaive(species, state.copies, state.rate);
  return {
    speciesLabel: species.label,
    cells: formatCellCount(species.cells),
    mass: formatMass(species.massKg),
    lifespan: `${species.lifespanYears} yr`,
    naive: formatProbability(naive),
    observed: formatProbability(observed),
    mitigation: `×${formatFactor(mitigation)}`,
    hazardVsNaive: `×${formatFactor(hazard)}`,
    apoptosis: `${(apoptosisProbability(state.copies) * 100).toFixed(1)}% / cycle`,
    effectiveRate: `×${(species.mutationRate * state.rate).toFixed(species.mutationRate >= 1 ? 1 : 2)}`,
    speciesFacts: speciesFacts(species),
  };
}

export interface PetosBanner {
  regime: 'protected' | 'single';
  tag: string;
  text: string;
}

/** Live cause-and-effect status line directly below the viewport. */
export function petosBanner(state: PetosParadoxRunState): PetosBanner {
  const species = speciesPreset(state.species);
  const readouts = petosModelReadouts(state);
  const protectedByCopies = state.copies >= 2;
  return {
    regime: protectedByCopies ? 'protected' : 'single',
    tag: protectedByCopies ? `[TP53 ×${state.copies}]` : '[1 TP53 COPY]',
    text: `${species.label} · rate ×${state.rate.toFixed(2)} -> naive ${readouts.naive} -> observed ${readouts.observed} · hazard ${readouts.hazardVsNaive} vs naive`,
  };
}

/** State-aware hint for tooltips and tests. */
export function petosHint(state: PetosParadoxRunState): string {
  const species = speciesPreset(state.species);
  const readouts = petosModelReadouts(state);
  const mutation = species.mutationRate * state.rate;
  return `${species.label}: N = ${readouts.cells} cells, t = ${species.lifespanYears} yr, ${state.copies} TP53 ${state.copies === 1 ? 'copy' : 'copies'}, effective per-stage rate ${formatFactor(mutation)}× human reference. s(c) = ${formatFactor(tp53MitigationFactor(state.copies))}, k = ${formatScientific(effectiveHazardK(state.copies, mutation), 3)} yr⁻⁵ cell⁻¹. Naive risk ${readouts.naive}, observed risk ${readouts.observed}.`;
}

// ---------------------------------------------------------------------------
// Live tissue telemetry (published by the canvas simulation)
// ---------------------------------------------------------------------------

export interface PetosTelemetry {
  /** Sites in the current tissue lattice. */
  latticeCells: number;
  /** Live cells on the lattice (cleared sites are re-seeded at once). */
  liveCells: number;
  /** Cells with 1..4 hits (uncleared initiated cells). */
  mutatedCells: number;
  /** Cells with all 5 hits that persist. */
  transformedCells: number;
  /** Cumulative spontaneous DNA hits. */
  hits: number;
  /** Cumulative apoptotic clearances. */
  cleared: number;
  /** Cumulative damaged-cell cycles at risk of clearance. */
  exposures: number;
  cycles: number;
}

/** 14 × 14 lattice used by the side-by-side layout at build time. */
export const INITIAL_TELEMETRY: Readonly<PetosTelemetry> = Object.freeze({
  latticeCells: 196,
  liveCells: 196,
  mutatedCells: 0,
  transformedCells: 0,
  hits: 0,
  cleared: 0,
  exposures: 0,
  cycles: 0,
});

export function formatMeasuredApoptosis(telemetry: PetosTelemetry): string {
  if (telemetry.exposures <= 0) return '0.0% (0/0)';
  const rate = (telemetry.cleared / telemetry.exposures) * 100;
  return `${rate.toFixed(1)}% (${telemetry.cleared}/${telemetry.exposures})`;
}

export interface PetosTelemetryCopy {
  cellsValue: string;
  cellsSub: string;
  mutationsValue: string;
  mutationsSub: string;
  apoptosisValue: string;
  apoptosisSub: string;
  riskValue: string;
  riskSub: string;
  tissueReadout: string;
}

/** Format every DOM readout from state + tissue telemetry. */
export function petosTelemetryCopy(
  state: PetosParadoxRunState,
  telemetry: PetosTelemetry,
): PetosTelemetryCopy {
  const species = speciesPreset(state.species);
  const readouts = petosModelReadouts(state);
  return {
    cellsValue: formatCellCount(species.cells),
    cellsSub: `lattice ${telemetry.latticeCells} · cycle ${telemetry.cycles}`,
    mutationsValue: `${telemetry.mutatedCells} ${telemetry.mutatedCells === 1 ? 'cell' : 'cells'}`,
    mutationsSub: `${telemetry.hits} hits · ${telemetry.transformedCells} transformed`,
    apoptosisValue: readouts.apoptosis,
    apoptosisSub: `measured ${formatMeasuredApoptosis(telemetry)}`,
    riskValue: readouts.observed,
    riskSub: `naive ${readouts.naive} · hazard ${readouts.hazardVsNaive}`,
    tissueReadout: `cycle ${telemetry.cycles} · hits ${telemetry.hits} · cleared ${telemetry.cleared} · transformed ${telemetry.transformedCells}`,
  };
}

// ---------------------------------------------------------------------------
// Brief and scientific reference card
// ---------------------------------------------------------------------------

export const PETOS_PARADOX_BRIEF = {
  takeaway:
    'Cancer risk does not scale with body size or lifespan: large, long-lived animals evolved extra tumour suppression instead of accepting more tumours.',
  prompts: [
    'Select Elephant, then drag TP53 copies from 20 to 1: risk jumps from 5% to 99.7%.',
    'Press Play on the tissue lattice: damaged cells build up until apoptosis clears them.',
    'Compare Mouse and Whale: both have 1 TP53 copy, yet their fitted rates differ 1800-fold.',
  ],
  legend: [
    {
      label: 'Naive benchmark',
      text: 'Hollow cool rings plot 1 TP53 copy and the human reference per-stage rate at each species’ own cell count N and lifespan t.',
    },
    {
      label: 'Observed risk',
      text: 'Amber discs use each species preset (TP53 copies and fitted effective rate). The selected species follows the sliders live.',
    },
    {
      label: 'Healthy cells',
      text: 'Charcoal lattice sites turn over through background divisions and refill positions cleared by apoptosis.',
    },
    {
      label: 'Damaged cells',
      text: 'Amber fill intensifies with each of 1–4 DNA hits; every hit is one rate-limiting stage in the five-stage model.',
    },
    {
      label: 'Transformed cells',
      text: 'Solid amber with a dark core after 5 hits. They persist on the lattice as a schematic of cells that evade p53 apoptosis.',
    },
    {
      label: 'Apoptosis flash',
      text: 'A cool ring marks p53-dependent clearance of a damaged cell; more TP53 copies raise the clearance probability p = c/(c+4).',
    },
  ],
  details: [
    {
      summary: 'Why naive scaling fails',
      paragraphs: [
        'Suppose every cell of every species carried the same lifetime cancer hazard per cell. A blue whale has roughly 2,100 times as many cells as a human and lives longer, so with a five-stage law risk would grow like N·t⁵; elephants and whales should be almost certain to develop cancer. Peto (1977) noticed that cancer mortality across mammals does not follow that trend.',
        'Calibrating the law at the human reference (3.7×10¹³ cells, 70 yr, 20% risk, one TP53 copy) makes the failure explicit. The same hazard constant predicts 99.7% for an elephant and effectively 100% for a blue whale, 3.9×10⁻¹⁰% for a 2.5-year mouse, and 20% for a human. The mouse line is another failure of naive scaling: mice have fewer cells and far shorter lives, yet aged laboratory strains carry high spontaneous tumour incidence. Large animals must suppress cancer; short-lived animals do not maintain the same level of somatic defence.',
        'The instrument separates the naive benchmark (one copy, human reference rate) from the observed curve, which applies each species’ preset TP53 copies and an effective per-stage rate fitted to lifetime risk. The vertical gaps are the size of the paradox in this model, not a measured molecular constant.',
      ],
    },
    {
      summary: 'Mechanisms that suppress cancer in large animals',
      paragraphs: [
        'Elephants carry 20 TP53 copies (40 alleles) in the haploid genome: one ancestral gene plus 19 retrogenes, compared with 1 copy (2 alleles) in humans. Abegglen et al. (2015) found that elephant lymphocytes undergo p53-mediated apoptosis after ionizing radiation at about twice the rate of human lymphocytes (14.6% vs 7.2%), and Sulak et al. (2016) linked the copy-number expansion to an enhanced DNA-damage response. The model represents this as a copy-number mitigation factor on the multistage hazard.',
        'Whales do not show the same canonical TP53 expansion: cetacean genomes so far retain a single TP53 copy, with duplications in other tumour-suppressor genes and, in the long-lived bowhead whale, unusually accurate and efficient DNA double-strand break repair. In this model the blue whale preset therefore keeps 1 TP53 copy and lowers the effective per-stage rate to 0.10× the human reference (μ⁵ = 10⁻⁵ on the hazard). Enhanced DNA repair, lower somatic mutation rates, immune surveillance, contact inhibition and life-history trade-offs are active research areas.',
        'These are proposed mechanisms, not a complete accounting. Cancer suppression is a polygenic, species-specific set of adaptations, and the fitted effective rates here stand in for many unmodeled processes.',
      ],
    },
    {
      summary: 'What the tissue lattice shows and does not show',
      paragraphs: [
        'The lattice is a schematic of the same rules, not a quantitative tissue simulation. Each cycle every non-transformed cell gains a spontaneous hit with a compressed visual probability 1 − exp(−0.012√μ), and each damaged cell is cleared with p53-dependent probability p = c/(c+4). Transformed cells (5 hits) are not cleared, representing cells that have lost p53-dependent apoptosis. The hit rate is square-root compressed so all four species stay visible in one lattice; numerical risk readouts use the exact uncompressed Armitage–Doll law.',
        'Each tissue cycle advances at a fixed visual pace. Pausing stops cycles and leaves accumulated cells in place; Reset regains a healthy lattice and zeroes the counters. Selecting a different species preset resets the tissue because the body plan changes; moving the TP53 or mutation sliders leaves existing damage in place so you can watch clearance respond.',
        'The lattice’s active-mutation and apoptosis counts are schematic event counts. The observed cancer probability is a population-level lifetime probability from the Armitage–Doll law at the preset parameters, not a fraction of transformed cells on the lattice.',
      ],
    },
    {
      summary: 'How to read the numbers',
      paragraphs: [
        'Human lifetime cancer mortality is about 11–25% and elephant mortality in zoo necropsy records is 4.81% (95% CI 3.14–6.49%), from Abegglen et al. (2015). Mouse lifetime risk (~52%) is a model fit to high spontaneous tumour incidence in aged laboratory strains, and blue-whale risk (~0.9%) is an extrapolation because cancer mortality for large whales is poorly measured. Species cell counts are scaled from adult body mass at about 5.3×10⁸ cells per gram, and lifespans are representative values, not maxima.',
        'Because the Armitage–Doll law requires five stages, a small change in the per-stage mutation rate μ produces a large change in hazard (μ⁵): lowering μ tenfold lowers the hazard 100,000-fold. Raising TP53 copies from 1 to 20 lowers the hazard 116-fold in the model, enough to offset an elephant’s roughly 26-fold larger N·t⁵ than a human under a 20% human reference.',
      ],
    },
  ],
} as const;

export const PETOS_PARADOX_REFERENCE: SimulationReference = {
  kicker: 'Scientific card',
  heading: 'Armitage–Doll multistage model, TP53 mitigation, and the naive benchmark',
  formulas: [
    {
      latex:
        'P(\\text{cancer}) = 1 - \\exp\\!\\left(-k\\,N\\,t^{d}\\right), \\qquad d = 5',
      caption:
        'Armitage–Doll multistage law: N cells at risk, lifespan t in years, and d = 5 rate-limiting stages. At small hazard k N tᵈ the risk grows like k N tᵈ; for large hazard it saturates at 1.',
    },
    {
      latex:
        'k_{\\text{eff}}(c,\\mu) = k_0\\,e^{-\\alpha(c-1)}\\,\\mu^{d}, \\qquad \\alpha = 0.25',
      caption:
        'Effective hazard with c TP53 copies and per-stage mutation-rate multiplier μ relative to the human reference. A single copy leaves s(c) = 1; each extra copy attenuates the hazard by e⁻⁰·²⁵ ≈ 0.779, and five stages make the hazard scale with μ⁵.',
    },
    {
      when: { copies: 'multi' },
      latex:
        's(c) = e^{-0.25(c-1)}:\\quad s(20) = e^{-4.75} \\approx 0.00865',
      caption:
        'At the elephant’s 20 TP53 copies the hazard is 116× lower than at one copy (s = 0.00865). This is a phenomenological mitigation factor fitted to elephant mortality, not a direct measurement of per-cell apoptosis.',
    },
    {
      when: { copies: 'single' },
      latex: 's(1) = e^{0} = 1',
      caption:
        'With a single TP53 copy there is no copy-number mitigation. Humans, mice, and the blue whale preset sit here; dragging the slider above 1 shows the effect of extra copies.',
    },
    {
      latex:
        'k_0 = \\frac{-\\ln(1-0.20)}{(3.7\\times10^{13})\\,(70)^{5}} \\approx 3.588\\times10^{-24}\\ \\text{yr}^{-5}\\,\\text{cell}^{-1}',
      caption:
        'Calibration to the human reference: N = 3.7×10¹³ cells, t = 70 yr, c = 1, μ = 1 gives a 20% lifetime risk, inside the 11–25% human cancer mortality range reported by Abegglen et al. (2015).',
    },
    {
      latex:
        'P_{\\text{naive}} = 1 - \\exp\\!\\left(-k_0\\,N\\,t^{5}\\right) \\quad (c = 1,\\ \\mu = 1)',
      caption:
        'Naive benchmark: one TP53 copy and the human reference per-stage rate evaluated at each species’ own N and t. The dashed curve shows this law across cell counts at the selected species’ lifespan.',
    },
    {
      latex:
        'P_{\\text{obs}} = 1 - \\exp\\!\\left(-k_{\\text{eff}}(c,\\mu)\\,N\\,t^{5}\\right), \\qquad \\mu = \\mu_{\\text{species}} \\cdot m',
      caption:
        'Observed (modeled) lifetime risk for the live state, where m is the mutation-rate slider and μ_species is the species baseline: 180 for mouse, 1 for human and elephant, 0.10 for blue whale (fitted effective values relative to the human reference).',
    },
    {
      latex:
        '\\frac{k_{\\text{eff}}}{k_0} = e^{-0.25(c-1)}\\,\\mu^{5}',
      caption:
        'Hazard of the live configuration relative to the naive benchmark. It is printed in the telemetry and banner; values far below 1 mean suppression, values above 1 mean the preset accrues hazard faster than the human reference.',
    },
    {
      latex:
        'p_{\\text{clear}}(c) = \\frac{c}{c+4}, \\qquad p_{\\text{hit}}(\\mu) = 1 - e^{-0.012\\sqrt{\\mu}}',
      caption:
        'Schematic tissue-lattice rules: probability that a damaged cell is cleared in one cycle by p53-dependent apoptosis (p_clear(1) = 20%, p_clear(20) = 83.3%), and the compressed per-cell DNA-hit probability used only for the lattice visuals.',
    },
  ],
  paragraphs: [
    {
      label: 'Observed evidence',
      text: 'Peto (1977) compared cancer mortality across mammals of very different body size and lifespan and found no increase with body mass. Abegglen et al. (2015) surveyed necropsy records across 36 mammalian species and again found no correlation between cancer mortality and body size or lifespan; elephant cancer mortality was 4.81% (95% CI 3.14–6.49%) versus 11–25% in humans. Those estimates come from captive animals with wide confidence intervals, and blue-whale cancer mortality is too sparsely sampled to give a direct rate. The amber observed points in the instrument are therefore model-evaluated at species presets fitted to these anchors, not direct measurements for every species.',
    },
    {
      label: 'Mechanisms and interpretation',
      text: 'What is measured: African elephants carry at least 20 TP53 copies (40 alleles) versus 1 copy (2 alleles) in humans, and elephant lymphocytes show about twice the p53-mediated apoptosis of human lymphocytes after ionizing radiation (14.64% vs 7.17%; Abegglen et al. 2015). Sulak et al. (2016) associated the TP53 expansion with an enhanced DNA-damage response. Cetaceans do not show the same canonical TP53 expansion; instead their genomes carry duplications in other tumour-suppressor genes, and bowhead whale cells repair double-strand breaks with unusually high fidelity. The model compresses these into two knobs—TP53 copy-number mitigation s(c) and an effective per-stage rate μ—so its numbers are an interpretation of the mechanisms, not a proof that one pathway explains every species. Lower somatic mutation rates, immune surveillance, contact inhibition, and life-history trade-offs are plausible contributors and remain active research.',
    },
    {
      label: 'Cell counts, lifespans, and fitted presets',
      text: `Cell counts are scaled from adult body mass at roughly 5.3×10⁸ cells per gram: mouse 1.1×10¹⁰ at 2.5 yr, human 3.7×10¹³ at 70 yr, elephant 2.1×10¹⁵ at 60 yr, blue whale 7.9×10¹⁶ at 80 yr. Species TP53 presets are 1 for mouse, human, and blue whale and 20 for elephant. Effective per-stage rates are relative to the human reference (μ = 1): mouse 180 (fitted to ~52% lifetime risk in aged laboratory strains), elephant 1 (protection comes from the 20 TP53 copies), blue whale 0.10 (fitted to ~0.9% lifetime risk, standing in for enhanced DNA repair and lower somatic mutation rates). These fitted values are phenomenological; changing the TP53 or rate sliders changes them live.`,
    },
    {
      label: 'Reading the tissue lattice',
      text: 'The lattice contains 14×14 sites in the wide layout (24×4 when stacked on narrow screens) and is a schematic of five-hit progression. Each cycle, every non-transformed cell gains a hit with the compressed probability p_hit(μ), then every damaged cell is cleared with probability p_clear(c) and immediately replaced by a healthy daughter. Transformed cells (5 hits) are never cleared, representing cells that have lost p53-dependent apoptosis. The observed apoptosis fraction shown in telemetry is cleared events divided by damaged-cell cycles; active mutations are cells with 1–4 hits. The displayed observed cancer probability is the population-level Armitage–Doll risk, not the lattice’s transformed fraction.',
    },
    {
      label: 'What the model implies',
      text: `Risk is monotone increasing in N, t, and μ and monotone decreasing in TP53 copies. At the human calibration, k₀ = ${BASELINE_K.toExponential(3)} yr⁻⁵ cell⁻¹ and the reference state gives ${(HUMAN_REFERENCE.risk * 100).toFixed(0)}% risk. Under preset values the model gives ${formatProbability(presetObservedRisk(speciesPreset('mouse')))} for mouse, ${formatProbability(presetObservedRisk(speciesPreset('human')))} for human, ${formatProbability(presetObservedRisk(speciesPreset('elephant')))} for elephant, and ${formatProbability(presetObservedRisk(speciesPreset('whale')))} for blue whale, while the naive benchmark gives ${formatProbability(naiveRisk(speciesPreset('mouse')))} for mouse, ${formatProbability(naiveRisk(speciesPreset('human')))} for human, ${formatProbability(naiveRisk(speciesPreset('elephant')))} for elephant, and ${formatProbability(naiveRisk(speciesPreset('whale')))} for blue whale. The contrast is the paradox as this model frames it; it does not claim that cancer is absent in large animals or that TP53 alone resolves the paradox.`,
    },
  ],
  approximations:
    'One homogeneous tissue compartment per species with a single effective hazard constant; five rate-limiting stages fixed for every species (d = 5), whereas real tumours differ in stage number and tissue architecture. Cell counts are approximated from adult body mass (≈5.3×10⁸ cells/g) and lifespans are representative values, not maxima. The TP53 mitigation factor s(c) = exp(−0.25(c−1)) is a phenomenological fit calibrated so that 20 elephant copies offset the elephant’s larger N·t⁵ to ≈5% risk; it is not a measured per-cell apoptosis rate. Effective per-stage mutation multipliers (mouse 180, human 1, elephant 1, blue whale 0.10) are fitted values standing in for cell turnover, DNA repair, mutation rate, and other life-history differences; they are not direct measurements. Cancer mortality anchors are zoo necropsy records (Abegglen et al. 2015) with wide confidence intervals, human lifetime mortality is 11–25%, mouse risk targets high spontaneous tumour incidence in aged laboratory strains, and blue-whale risk is an extrapolation because direct data are sparse. The tissue lattice is a schematic Markov process with compressed visual hit probability 1 − exp(−0.012√μ), fixed visual cycle timing, and transformed cells that are never cleared; counts from the lattice are illustrative event counts, not a quantitative simulation of real tissue or of a patient. The Armitage–Doll law is an approximate multistage model (independent rate-limiting stages, constant rates over life, no clonal selection, immunity, or spatial structure). All numeric readouts are rounded for display, and the model is an interpretation aid, not a medical or ecological prediction.',
  sources: [
    {
      label:
        'Peto, R. (1977). “Epidemiology, multistage models, and short-term mutagenicity tests.” In Hiatt, H. H., Watson, J. D. & Winsten, J. A. (eds.), Origins of Human Cancer, Book C, Cold Spring Harbor Laboratory, pp. 1403–1428.',
    },
    {
      label:
        'Abegglen, L. M. et al. (2015). “Potential mechanisms for cancer resistance in elephants and comparative cellular response to DNA damage in humans.” JAMA 314(17), 1850–1860.',
      url: 'https://doi.org/10.1001/jama.2015.13134',
    },
    {
      label:
        'Sulak, M. et al. (2016). “TP53 copy number expansion is associated with the evolution of increased body size and an enhanced DNA damage response in elephants.” eLife 5, e11994.',
      url: 'https://doi.org/10.7554/eLife.11994',
    },
    {
      label:
        'Armitage, P. & Doll, R. (1954). “The age distribution of cancer and a multi-stage theory of carcinogenesis.” British Journal of Cancer 8(1), 1–12.',
      url: 'https://doi.org/10.1038/bjc.1954.1',
    },
    {
      label:
        'Caulin, A. F. et al. (2015). “Solutions to Peto’s paradox revealed by mathematical modelling and cross-species cancer gene analysis.” Philosophical Transactions of the Royal Society B 370, 20140222.',
      url: 'https://doi.org/10.1098/rstb.2014.0222',
    },
    {
      label:
        '“DNA repair and anti-cancer mechanisms in the long-lived bowhead whale” (2024), PMC11580846 — enhanced DNA double-strand break repair in bowhead whale cells.',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11580846/',
    },
    {
      label:
        '“A high-quality blue whale genome, segmental duplications, and historical demography” (2024), PMC10919930 — blue whale genome and gene duplications.',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10919930/',
    },
    {
      label:
        'Sender, R., Fuchs, S. & Milo, R. (2016). “Revised estimates for the number of human and bacteria cells in the body.” PLoS Biology 14(8), e1002533.',
      url: 'https://doi.org/10.1371/journal.pbio.1002533',
    },
  ],
};
