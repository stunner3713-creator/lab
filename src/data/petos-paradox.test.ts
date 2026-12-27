import { describe, expect, it } from 'vitest';
import {
  INITIAL_TELEMETRY,
  PETOS_PARADOX_BRIEF,
  PETOS_PARADOX_CONFIG,
  PETOS_PARADOX_PARAMETERS,
  PETOS_PARADOX_REFERENCE,
  SPECIES_COPY_CONTEXTS,
  SPECIES_OPTIONS,
  TP53_GENE_BADGE,
  formatCellCount,
  formatFactor,
  formatMass,
  formatParameterValue,
  formatProbability,
  formatScientific,
  petosBanner,
  petosHint,
  petosModelReadouts,
  petosTelemetryCopy,
  formatMeasuredApoptosis,
  speciesCopyContext,
  speciesFacts,
  superscript,
} from './petos-paradox';
import {
  DEFAULT_RUN_STATE,
  PETOS_PARADOX_LIMITS,
  formulaStateFor,
  type PetosParadoxRunState,
} from '../lib/petos-paradox-state';
import { PETOS_SPECIES, speciesPreset } from '../physics/petos-paradox';

function activeLatex(state: PetosParadoxRunState): string[] {
  const values = formulaStateFor(state);
  return PETOS_PARADOX_REFERENCE.formulas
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

describe("Peto's paradox instrument configuration", () => {
  it('matches the shared state limits and exposes both sliders', () => {
    expect(PETOS_PARADOX_CONFIG.tp53).toEqual({
      min: PETOS_PARADOX_LIMITS.copies.min,
      max: PETOS_PARADOX_LIMITS.copies.max,
      step: PETOS_PARADOX_LIMITS.copies.step,
    });
    expect(PETOS_PARADOX_CONFIG.rate).toEqual({
      min: PETOS_PARADOX_LIMITS.rate.min,
      max: PETOS_PARADOX_LIMITS.rate.max,
      step: PETOS_PARADOX_LIMITS.rate.step,
      default: PETOS_PARADOX_LIMITS.rate.default,
    });
    expect(PETOS_PARADOX_PARAMETERS.map((parameter) => parameter.key)).toEqual([
      'tp53',
      'rate',
    ]);
    expect(PETOS_PARADOX_PARAMETERS[0]).toMatchObject({
      symbol: 'TP53',
      unit: 'copies',
      min: 1,
      max: 20,
      step: 1,
      value: 20,
      decimals: 0,
    });
    expect(PETOS_PARADOX_PARAMETERS[1]).toMatchObject({
      symbol: 'μ',
      unit: '×',
      min: 0.25,
      max: 4,
      step: 0.05,
      value: 1,
      decimals: 2,
    });
    for (const parameter of PETOS_PARADOX_PARAMETERS) {
      expect(parameter.label.length).toBeGreaterThan(0);
      expect(parameter.shortLabel?.length).toBeLessThanOrEqual(28);
      expect(parameter.hint?.length).toBeGreaterThan(20);
    }
  });

  it('names TP53 precisely and exposes gene-role and per-species copy context', () => {
    const tp53 = PETOS_PARADOX_PARAMETERS.find(
      (parameter) => parameter.key === 'tp53',
    );
    expect(tp53?.label).toBe('TP53 Tumor-Suppressor Gene Copies');
    expect(TP53_GENE_BADGE).toBe(
      'Guardian of the genome — repairs DNA or triggers apoptosis in mutated cells',
    );
    expect(SPECIES_COPY_CONTEXTS).toEqual({
      mouse: '1 copy (standard mammalian baseline)',
      human: '1 copy (standard mammalian baseline)',
      elephant: '20 copies (evolutionary multi-copy defense: 40 alleles)',
      whale: '1 copy (relies on enhanced DNA repair & metabolic redundancy)',
    });
    expect(speciesCopyContext('mouse')).toBe(
      '1 copy (standard mammalian baseline)',
    );
    expect(speciesCopyContext('human')).toBe(
      '1 copy (standard mammalian baseline)',
    );
    expect(speciesCopyContext('elephant')).toBe(
      '20 copies (evolutionary multi-copy defense: 40 alleles)',
    );
    expect(speciesCopyContext('whale')).toBe(
      '1 copy (relies on enhanced DNA repair & metabolic redundancy)',
    );
  });

  it('exposes all four species presets for the shared segmented control', () => {
    expect(SPECIES_OPTIONS.map((option) => option.value)).toEqual(
      PETOS_SPECIES.map((species) => species.id),
    );
    expect(SPECIES_OPTIONS.map((option) => option.label)).toEqual([
      'Mouse',
      'Human',
      'Elephant',
      'Whale',
    ]);
    for (const option of SPECIES_OPTIONS) {
      expect(option.title).toBeTruthy();
      expect(option.ariaLabel).toMatch(/preset$/);
    }
    expect(SPECIES_OPTIONS[0]!.title).toContain('TP53 copy');
    expect(SPECIES_OPTIONS[2]!.title).toContain('20 TP53 copies');
  });
});

describe('number formatting helpers', () => {
  it('formats superscripts and scientific notation, including rollover', () => {
    expect(superscript(-12)).toBe('⁻¹²');
    expect(superscript(5)).toBe('⁵');
    expect(superscript(0)).toBe('⁰');
    expect(formatScientific(0)).toBe('0');
    expect(formatScientific(Number.NaN)).toBe('—');
    expect(formatScientific(1234, 2)).toBe('1.2×10³');
    expect(formatScientific(0.000123, 2)).toBe('1.2×10⁻⁴');
    expect(formatScientific(9.96, 2)).toBe('1.0×10¹');
    expect(formatCellCount(2.1e15)).toBe('2.1×10¹⁵');
    expect(formatCellCount(3.7e13)).toBe('3.7×10¹³');
  });

  it('formats probabilities, factors, masses, and parameter values', () => {
    expect(formatProbability(0)).toBe('0%');
    expect(formatProbability(-1)).toBe('0%');
    expect(formatProbability(Number.NaN)).toBe('—');
    expect(formatProbability(0.2)).toBe('20.00%');
    expect(formatProbability(0.5173013)).toBe('51.73%');
    expect(formatProbability(0.0494319)).toBe('4.94%');
    expect(formatProbability(0.9995)).toBe('>99.9%');
    expect(formatProbability(1)).toBe('>99.9%');
    expect(formatProbability(3.8547e-12)).toBe('3.9×10⁻¹⁰%');
    expect(formatProbability(0.0001)).toBe('0.01%');

    expect(formatFactor(0)).toBe('0');
    expect(formatFactor(Number.POSITIVE_INFINITY)).toBe('—');
    expect(formatFactor(0.0086517)).toBe('0.00865');
    expect(formatFactor(1)).toBe('1');
    expect(formatFactor(0.0001)).toBe('1.0×10⁻⁴');
    expect(formatFactor(180 ** 5)).toBe('1.9×10¹¹');

    expect(formatMass(0.02)).toBe('20 g');
    expect(formatMass(70)).toBe('70 kg');
    expect(formatMass(150000)).toBe('150,000 kg');

    expect(formatParameterValue('tp53', 1, 0, 'copies')).toBe('1 copy');
    expect(formatParameterValue('tp53', 20, 0, 'copies')).toBe('20 copies');
    expect(formatParameterValue('rate', 1, 2, '×')).toBe('×1.00');
    expect(formatParameterValue('rate', 0.5, 2, '×')).toBe('×0.50');
    expect(formatParameterValue('other', 2, 1, 'cm')).toBe('2.0 cm');
  });
});

describe("Peto's paradox model readouts and copy", () => {
  it('prints the elephant preset readouts at the default state', () => {
    const readouts = petosModelReadouts(DEFAULT_RUN_STATE);
    expect(readouts.speciesLabel).toBe('Elephant');
    expect(readouts.cells).toBe('2.1×10¹⁵');
    expect(readouts.mass).toBe('4,000 kg');
    expect(readouts.lifespan).toBe('60 yr');
    expect(readouts.naive).toBe('99.71%');
    expect(readouts.observed).toBe('4.94%');
    expect(readouts.mitigation).toBe('×0.00865');
    expect(readouts.hazardVsNaive).toBe('×0.00865');
    expect(readouts.apoptosis).toBe('83.3% / cycle');
    expect(readouts.effectiveRate).toBe('×1.0');
    expect(readouts.speciesFacts).toBe(
      'N 2.1×10¹⁵ · t 60 yr · 4,000 kg · preset 20 TP53 copies · μ 1×',
    );
  });

  it('prints naive and observed risk for every species preset', () => {
    const mouse = petosModelReadouts({
      species: 'mouse',
      copies: 1,
      rate: 1,
    });
    expect(mouse.cells).toBe('1.1×10¹⁰');
    expect(mouse.mass).toBe('20 g');
    expect(mouse.lifespan).toBe('2.5 yr');
    expect(mouse.naive).toBe('3.9×10⁻¹⁰%');
    expect(mouse.observed).toBe('51.73%');
    expect(mouse.hazardVsNaive).toBe('×1.9×10¹¹');
    expect(mouse.apoptosis).toBe('20.0% / cycle');
    expect(mouse.effectiveRate).toBe('×180.0');

    const human = petosModelReadouts({
      species: 'human',
      copies: 1,
      rate: 1,
    });
    expect(human.naive).toBe('20.00%');
    expect(human.observed).toBe('20.00%');
    expect(human.hazardVsNaive).toBe('×1');
    expect(human.effectiveRate).toBe('×1.0');

    const whale = petosModelReadouts({
      species: 'whale',
      copies: 1,
      rate: 1,
    });
    expect(whale.cells).toBe('7.9×10¹⁶');
    expect(whale.mass).toBe('150,000 kg');
    expect(whale.lifespan).toBe('80 yr');
    expect(whale.naive).toBe('>99.9%');
    expect(whale.observed).toBe('0.92%');
    expect(whale.hazardVsNaive).toBe('×1.0×10⁻⁵');
    expect(whale.effectiveRate).toBe('×0.10');

    expect(speciesFacts(speciesPreset('mouse'))).toContain('20 g');
  });

  it('builds a cause-and-effect banner that switches regime with TP53 copies', () => {
    const elephant = petosBanner(DEFAULT_RUN_STATE);
    expect(elephant.regime).toBe('protected');
    expect(elephant.tag).toBe('[TP53 ×20]');
    expect(elephant.text).toBe(
      'Elephant · rate ×1.00 -> naive 99.71% -> observed 4.94% · hazard ×0.00865 vs naive',
    );

    const mouse = petosBanner({ species: 'mouse', copies: 1, rate: 1 });
    expect(mouse.regime).toBe('single');
    expect(mouse.tag).toBe('[1 TP53 COPY]');
    expect(mouse.text).toContain('Mouse · rate ×1.00');
    expect(mouse.text).toContain('naive 3.9×10⁻¹⁰%');
    expect(mouse.text).toContain('observed 51.73%');

    const edited = petosBanner({ species: 'elephant', copies: 4, rate: 2.5 });
    expect(edited.regime).toBe('protected');
    expect(edited.tag).toBe('[TP53 ×4]');
    expect(edited.text).toContain('rate ×2.50');
  });

  it('builds a state-aware hint with the model parameters', () => {
    const hint = petosHint(DEFAULT_RUN_STATE);
    expect(hint).toContain('Elephant: N = 2.1×10¹⁵ cells');
    expect(hint).toContain('t = 60 yr');
    expect(hint).toContain('20 TP53 copies');
    expect(hint).toContain('s(c) = 0.00865');
    expect(hint).toContain('k = ');
    expect(hint).toContain('Naive risk 99.71%');
    expect(hint).toContain('observed risk 4.94%');

    const mouseHint = petosHint({ species: 'mouse', copies: 1, rate: 1 });
    expect(mouseHint).toContain('1 TP53 copy,');
    expect(mouseHint).toContain('s(c) = 1');
  });

  it('formats live tissue telemetry and publishes it into the readouts', () => {
    expect(INITIAL_TELEMETRY.latticeCells).toBe(196);
    expect(INITIAL_TELEMETRY.liveCells).toBe(196);
    expect(formatMeasuredApoptosis(INITIAL_TELEMETRY)).toBe('0.0% (0/0)');
    expect(
      formatMeasuredApoptosis({
        ...INITIAL_TELEMETRY,
        cleared: 3,
        exposures: 12,
      }),
    ).toBe('25.0% (3/12)');
    expect(
      formatMeasuredApoptosis({
        ...INITIAL_TELEMETRY,
        cleared: 1,
        exposures: 3,
      }),
    ).toBe('33.3% (1/3)');

    const copy = petosTelemetryCopy(DEFAULT_RUN_STATE, {
      latticeCells: 196,
      liveCells: 196,
      mutatedCells: 2,
      transformedCells: 1,
      hits: 9,
      cleared: 3,
      exposures: 12,
      cycles: 4,
    });
    expect(copy).toEqual({
      cellsValue: '2.1×10¹⁵',
      cellsSub: 'lattice 196 · cycle 4',
      mutationsValue: '2 cells',
      mutationsSub: '9 hits · 1 transformed',
      apoptosisValue: '83.3% / cycle',
      apoptosisSub: 'measured 25.0% (3/12)',
      riskValue: '4.94%',
      riskSub: 'naive 99.71% · hazard ×0.00865',
      tissueReadout: 'cycle 4 · hits 9 · cleared 3 · transformed 1',
    });

    const singular = petosTelemetryCopy({ species: 'mouse', copies: 1, rate: 1 }, {
      ...INITIAL_TELEMETRY,
      mutatedCells: 1,
    });
    expect(singular.mutationsValue).toBe('1 cell');
  });
});

describe("Peto's paradox brief and reference", () => {
  it('provides a one-sentence takeaway, three short prompts, legend, and closed details', () => {
    expect(
      PETOS_PARADOX_BRIEF.takeaway
        .split(/[.!?](?:\s|$)/)
        .filter(Boolean),
    ).toHaveLength(1);
    expect(PETOS_PARADOX_BRIEF.prompts).toHaveLength(3);
    for (const prompt of PETOS_PARADOX_BRIEF.prompts) {
      expect(prompt.length).toBeLessThanOrEqual(88);
    }
    expect(PETOS_PARADOX_BRIEF.prompts.join(' ')).toMatch(/TP53/);
    expect(PETOS_PARADOX_BRIEF.prompts.join(' ')).toMatch(/tissue lattice/);
    expect(PETOS_PARADOX_BRIEF.prompts.join(' ')).toMatch(/Mouse/);
    expect(PETOS_PARADOX_BRIEF.legend.length).toBeGreaterThanOrEqual(3);
    expect(PETOS_PARADOX_BRIEF.details.length).toBeGreaterThanOrEqual(2);
    for (const detail of PETOS_PARADOX_BRIEF.details) {
      expect(detail.paragraphs.length).toBeGreaterThan(0);
    }
  });

  it('never uses banned or course-framing words', () => {
    const copy = JSON.stringify({
      brief: PETOS_PARADOX_BRIEF,
      reference: PETOS_PARADOX_REFERENCE,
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

  it('switches the TP53 formula block with copy number', () => {
    const multi = activeLatex({ species: 'elephant', copies: 20, rate: 1 });
    const single = activeLatex({ species: 'mouse', copies: 1, rate: 1 });

    expect(multi).toHaveLength(PETOS_PARADOX_REFERENCE.formulas.length - 1);
    expect(single).toHaveLength(PETOS_PARADOX_REFERENCE.formulas.length - 1);
    expect(multi.join('\n')).toContain('s(20)');
    expect(multi.join('\n')).not.toContain('s(1) = e^{0}');
    expect(single.join('\n')).toContain('s(1) = e^{0}');
    expect(single.join('\n')).not.toContain('s(20)');
    expect(multi.join('\n')).toContain('P(\\text{cancer}) = 1 - \\exp');
    expect(multi.join('\n')).toContain('k_{\\text{eff}}(c,\\mu)');
    expect(multi.join('\n')).toContain('k_0');
    expect(multi.join('\n')).toContain('P_{\\text{naive}}');
    expect(multi.join('\n')).toContain('P_{\\text{obs}}');
    expect(multi.join('\n')).toContain('p_{\\text{clear}}(c)');
    expect(activeLatex({ species: 'elephant', copies: 2, rate: 1 }).join('\n')).toContain(
      's(20)',
    );
  });

  it('states model limits and separates observation from interpretation', () => {
    expect(PETOS_PARADOX_REFERENCE.approximations).toMatch(/homogeneous/i);
    expect(PETOS_PARADOX_REFERENCE.approximations).toMatch(/five/i);
    expect(PETOS_PARADOX_REFERENCE.approximations).toMatch(/phenomenological/i);
    expect(PETOS_PARADOX_REFERENCE.approximations).toMatch(/schematic/i);
    expect(PETOS_PARADOX_REFERENCE.approximations).toMatch(/not a measured/i);
    expect(PETOS_PARADOX_REFERENCE.paragraphs.map((p) => p.label)).toEqual([
      'Observed evidence',
      'Mechanisms and interpretation',
      'Cell counts, lifespans, and fitted presets',
      'Reading the tissue lattice',
      'What the model implies',
    ]);
    expect(
      PETOS_PARADOX_REFERENCE.paragraphs.find(
        (p) => p.label === 'Observed evidence',
      )?.text,
    ).toMatch(/Peto \(1977\)/);
    expect(
      PETOS_PARADOX_REFERENCE.paragraphs.find(
        (p) => p.label === 'Observed evidence',
      )?.text,
    ).toMatch(/4\.81%/);
    expect(
      PETOS_PARADOX_REFERENCE.paragraphs.find(
        (p) => p.label === 'Mechanisms and interpretation',
      )?.text,
    ).toMatch(/20 TP53 copies/);
    expect(
      PETOS_PARADOX_REFERENCE.paragraphs.find(
        (p) => p.label === 'Mechanisms and interpretation',
      )?.text,
    ).toMatch(/Cetaceans do not show the same canonical TP53 expansion/);
    expect(
      PETOS_PARADOX_REFERENCE.paragraphs.find(
        (p) => p.label === 'Mechanisms and interpretation',
      )?.text,
    ).toMatch(/interpretation of the mechanisms/);
  });

  it('cites the primary sources with links where available', () => {
    const sources = PETOS_PARADOX_REFERENCE.sources ?? [];
    expect(sources.length).toBeGreaterThanOrEqual(3);
    const labels = sources.map((source) => source.label).join('\n');
    expect(labels).toContain('Peto, R. (1977)');
    expect(labels).toContain('Abegglen, L. M. et al. (2015)');
    expect(labels).toContain('Sulak, M. et al. (2016)');
    expect(labels).toContain('Armitage, P. & Doll, R. (1954)');
    for (const source of sources) {
      expect(source.label.length).toBeGreaterThan(20);
      if (source.url) expect(source.url).toMatch(/^https:\/\//);
    }
  });
});
