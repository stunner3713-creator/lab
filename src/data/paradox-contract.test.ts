import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DOUBLE_SLIT_BRIEF, DOUBLE_SLIT_REFERENCE } from './double-slit';
import { QUANTUM_SPIN_BRIEF, QUANTUM_SPIN_REFERENCE } from './quantum-spin';
import { TWIN_PARADOX_BRIEF, TWIN_PARADOX_REFERENCE } from './twin-paradox';
import { PETOS_PARADOX_BRIEF, PETOS_PARADOX_REFERENCE } from './petos-paradox';
import { SHIP_BRIEF, SHIP_REFERENCE } from './ship-of-theseus';

const pages = [
  {
    name: 'double-slit',
    brief: DOUBLE_SLIT_BRIEF,
    reference: DOUBLE_SLIT_REFERENCE,
    labels: ['Observed', 'Measurement', 'Interpretation', 'Source regime'],
  },
  {
    name: 'quantum-spin',
    brief: QUANTUM_SPIN_BRIEF,
    reference: QUANTUM_SPIN_REFERENCE,
    labels: ['Observed', 'Measurement', 'Interpretation', 'Scope'],
  },
  {
    name: 'twin-paradox',
    brief: TWIN_PARADOX_BRIEF,
    reference: TWIN_PARADOX_REFERENCE,
    labels: ['Observed', 'Measurement', 'Interpretation', 'Scope'],
  },
  {
    name: 'petos-paradox',
    brief: PETOS_PARADOX_BRIEF,
    reference: PETOS_PARADOX_REFERENCE,
    labels: ['Observed', 'Mechanisms', 'Interpretation', 'Scope'],
  },
  {
    name: 'ship-of-theseus',
    brief: SHIP_BRIEF,
    reference: SHIP_REFERENCE,
    labels: ['Observed', 'Mechanisms', 'Interpretation', 'Scope'],
  },
] as const;

describe('shared paradox page content contract', () => {
  for (const page of pages) {
    describe(page.name, () => {
      it('uses the shared scientific-card kicker', () => {
        expect(page.reference.kicker).toBe('Scientific card');
      });

      it('lists at least one cited source', () => {
        expect(page.reference.sources.length).toBeGreaterThan(0);
        for (const source of page.reference.sources) {
          expect(source.label.trim().length).toBeGreaterThan(0);
        }
      });

      it('includes the standard brief legend and collapsible details', () => {
        expect(page.brief.takeaway.trim().length).toBeGreaterThan(0);
        expect(page.brief.prompts.length).toBeGreaterThan(0);
        expect(page.brief.legend.length).toBeGreaterThan(0);
        for (const item of page.brief.legend) {
          expect(item.label.trim().length).toBeGreaterThan(0);
          expect(item.text.trim().length).toBeGreaterThan(0);
        }
        expect(page.brief.details.length).toBeGreaterThan(0);
        for (const detail of page.brief.details) {
          expect(detail.summary.trim().length).toBeGreaterThan(0);
          expect(detail.paragraphs.length).toBeGreaterThan(0);
          for (const paragraph of detail.paragraphs) {
            expect(paragraph.trim().length).toBeGreaterThan(0);
          }
        }
      });

      it('states model notes/approximations and uses the standard paragraph labels', () => {
        expect(page.reference.approximations.trim().length).toBeGreaterThan(0);
        expect(page.reference.paragraphs.map((paragraph) => paragraph.label)).toEqual(
          page.labels,
        );
        for (const paragraph of page.reference.paragraphs) {
          expect(paragraph.text.trim().length).toBeGreaterThan(0);
        }
      });
    });
  }

  it('gives every double-slit source a verifiable URL', () => {
    expect(DOUBLE_SLIT_REFERENCE.sources.length).toBeGreaterThanOrEqual(3);
    for (const source of DOUBLE_SLIT_REFERENCE.sources) {
      expect(source.url).toMatch(/^https:\/\//);
    }
  });
});

const controlFile = (name: string): string =>
  readFileSync(
    new URL(`../components/${name}Controls.astro`, import.meta.url),
    'utf8',
  );

describe('shared control deck contract', () => {
  const decks = [
    { name: 'double-slit', source: controlFile('DoubleSlit') },
    { name: 'quantum-spin', source: controlFile('QuantumSpin') },
    { name: 'twin-paradox', source: controlFile('TwinParadox') },
    { name: 'petos-paradox', source: controlFile('PetosParadox') },
    { name: 'ship-of-theseus', source: controlFile('Ship') },
  ] as const;

  for (const { name, source } of decks) {
    it(`${name} renders the canonical deck order through shared components`, () => {
      for (const component of [
        'ControlDeck',
        'EffectBanner',
        'DeckSlider',
        'TransportGroup',
        'TransportButton',
      ]) {
        expect(source).toContain(`from './${component}.astro'`);
        expect(source).toContain(`<${component}`);
      }

      const banner = source.indexOf('<EffectBanner');
      const params = source.indexOf('class="deck-params"');
      const secondary = source.indexOf('class="deck-secondary"');
      expect(banner).toBeGreaterThan(-1);
      expect(params).toBeGreaterThan(banner);
      expect(secondary).toBeGreaterThan(params);

      const setup = source.indexOf('class="deck-setup');
      if (setup !== -1) {
        expect(setup).toBeGreaterThan(banner);
        expect(params).toBeGreaterThan(setup);
      }

      const telemetry = source.indexOf('class="telemetry-bank"');
      if (telemetry !== -1) {
        expect(telemetry).toBeGreaterThan(secondary);
      }

      expect(source).not.toContain('<style');
    });
  }
});
