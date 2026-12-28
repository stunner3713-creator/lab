import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface BriefLike {
  takeaway: string;
  prompts: readonly string[];
  legend: readonly { label: string; text: string }[];
  details: readonly { summary: string; paragraphs: readonly string[] }[];
}

interface ReferenceLike {
  kicker: string;
  paragraphs: readonly { label: string; text: string }[];
  approximations: string;
  sources: readonly { label: string; url?: string }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isBrief(value: unknown): value is BriefLike {
  return (
    isRecord(value) &&
    typeof value.takeaway === 'string' &&
    Array.isArray(value.prompts) &&
    Array.isArray(value.legend) &&
    Array.isArray(value.details)
  );
}

function isReference(value: unknown): value is ReferenceLike {
  return (
    isRecord(value) &&
    typeof value.kicker === 'string' &&
    Array.isArray(value.paragraphs) &&
    typeof value.approximations === 'string' &&
    Array.isArray(value.sources)
  );
}

const dataDir = new URL('.', import.meta.url);
const dataFiles = readdirSync(dataDir).filter(
  (file) =>
    file.endsWith('.ts') &&
    !file.endsWith('.test.ts') &&
    !file.includes('paradox-contract'),
);

const dataModules: {
  file: string;
  briefs: BriefLike[];
  references: ReferenceLike[];
}[] = [];

for (const file of dataFiles) {
  const module = (await import(new URL(file, dataDir).href)) as Record<
    string,
    unknown
  >;
  const values = Object.values(module);
  const briefs = values.filter(isBrief);
  const references = values.filter(isReference);
  if (briefs.length > 0 || references.length > 0) {
    dataModules.push({ file, briefs, references });
  }
}

describe('shared paradox page content contract', () => {
  it('discovers every paradox data module', () => {
    expect(dataModules.length).toBeGreaterThanOrEqual(5);
  });

  for (const { file, briefs, references } of dataModules) {
    describe(file, () => {
      it('exports a matching brief and reference', () => {
        expect(briefs.length).toBeGreaterThan(0);
        expect(references.length).toBeGreaterThan(0);
        expect(briefs.length).toBe(references.length);
      });

      for (const [index, reference] of references.entries()) {
        const brief = briefs[index];

        it(`reference ${index + 1} uses the shared scientific-card kicker`, () => {
          expect(reference.kicker).toBe('Scientific card');
        });

        it(`reference ${index + 1} lists at least one cited source`, () => {
          expect(reference.sources.length).toBeGreaterThan(0);
          for (const source of reference.sources) {
            expect(source.label.trim().length).toBeGreaterThan(0);
          }
        });

        it(`reference ${index + 1} states approximations and standard paragraph labels`, () => {
          expect(reference.approximations.trim().length).toBeGreaterThan(0);
          const labels = reference.paragraphs.map((paragraph) => paragraph.label);
          expect(labels).toHaveLength(4);
          expect(labels[0]).toBe('Observed');
          expect(['Measurement', 'Mechanisms']).toContain(labels[1]);
          expect(labels[2]).toBe('Interpretation');
          expect(['Source regime', 'Scope']).toContain(labels[3]);
          for (const paragraph of reference.paragraphs) {
            expect(paragraph.text.trim().length).toBeGreaterThan(0);
          }
        });

        it(`reference ${index + 1} has the standard brief legend and collapsible details`, () => {
          expect(brief).toBeDefined();
          if (!brief) return;
          expect(brief.takeaway.trim().length).toBeGreaterThan(0);
          expect(brief.prompts.length).toBeGreaterThan(0);
          for (const prompt of brief.prompts) {
            expect(prompt.trim().length).toBeGreaterThan(0);
          }
          expect(brief.legend.length).toBeGreaterThan(0);
          for (const item of brief.legend) {
            expect(item.label.trim().length).toBeGreaterThan(0);
            expect(item.text.trim().length).toBeGreaterThan(0);
          }
          expect(brief.details.length).toBeGreaterThan(0);
          for (const detail of brief.details) {
            expect(detail.summary.trim().length).toBeGreaterThan(0);
            expect(detail.paragraphs.length).toBeGreaterThan(0);
            for (const paragraph of detail.paragraphs) {
              expect(paragraph.trim().length).toBeGreaterThan(0);
            }
          }
        });
      }
    });
  }

  it('gives every double-slit source a verifiable URL', () => {
    const doubleSlit = dataModules.find(
      (module) => module.file === 'double-slit.ts',
    );
    expect(doubleSlit).toBeDefined();
    const sources = doubleSlit?.references[0]?.sources ?? [];
    expect(sources.length).toBeGreaterThanOrEqual(3);
    for (const source of sources) {
      expect(source.url).toMatch(/^https:\/\//);
    }
  });
});

const componentsDir = new URL('../components/', import.meta.url);
const deckFiles = readdirSync(componentsDir).filter((file) =>
  file.endsWith('Controls.astro'),
);

describe('shared control deck contract', () => {
  it('discovers every paradox controls component', () => {
    expect(deckFiles.length).toBeGreaterThanOrEqual(5);
  });

  for (const file of deckFiles) {
    const source = readFileSync(new URL(file, componentsDir), 'utf8');

    it(`${file} renders the canonical deck order through shared components`, () => {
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
