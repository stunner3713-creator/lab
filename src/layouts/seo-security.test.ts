import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SITE_TITLE_TEMPLATE } from '../lib/site';

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf8');

const astroConfig = read('../../astro.config.mjs');
const base = read('./Base.astro');
const appShell = read('./AppShell.astro');
const siteFooter = read('../components/SiteFooter.astro');
const robots = read('../../public/robots.txt');
const headers = read('../../public/_headers');
const petosControls = read('../components/PetosParadoxControls.astro');
const petosClient = read('../lib/petos-paradox-client.ts');
const doubleSlitControls = read('../components/DoubleSlitControls.astro');
const twinControls = read('../components/TwinParadoxControls.astro');
const tokens = read('../styles/tokens.css');

function nativeRangeRule(source: string): string {
  return (
    source.match(
      /\.param-range \{\s*-webkit-appearance: none;[\s\S]*?\.param-range:active::-moz-range-thumb \{[^}]*\}/,
    )?.[0] ?? ''
  );
}

describe('SEO engine', () => {
  it('registers the sitemap integration at the canonical site URL', () => {
    expect(astroConfig).toContain("import sitemap from '@astrojs/sitemap'");
    expect(astroConfig).toContain('sitemap()');
    expect(astroConfig).toContain("'https://lab.ihor.win'");
  });

  it('publishes robots.txt with an open crawl policy and sitemap index', () => {
    expect(robots).toContain('User-agent: *');
    expect(robots).toContain('Allow: /');
    expect(robots).toContain(
      'Sitemap: https://lab.ihor.win/sitemap-index.xml',
    );
  });

  it('renders canonical, title template, description, OpenGraph and Twitter tags', () => {
    expect(SITE_TITLE_TEMPLATE).toBe('%s — ParaDocs');
    expect(base).toContain('<link rel="canonical" href={canonical} />');
    expect(base).toContain('name="description"');
    expect(base).toContain('property="og:url"');
    expect(base).toContain('property="og:title"');
    expect(base).toContain('property="og:description"');
    expect(base).toContain('name="twitter:card"');
    expect(base).toContain('name="twitter:title"');
    expect(base).toContain('name="twitter:description"');
  });
});

describe('legal, zero-tracking and security headers', () => {
  it('ships strict Cloudflare Pages security headers', () => {
    expect(headers).toContain('X-Frame-Options: DENY');
    expect(headers).toContain('X-Content-Type-Options: nosniff');
    expect(headers).toContain(
      'Referrer-Policy: strict-origin-when-cross-origin',
    );
    expect(headers).toContain(
      'Permissions-Policy: camera=(), microphone=(), geolocation=()',
    );
  });

  it('mounts the global footer with zero tracking, copyright and disclaimer dialog', () => {
    expect(appShell).toContain('<SiteFooter />');
    expect(siteFooter).toContain(
      'Zero tracking — 100% client-side, no cookies, no telemetry.',
    );
    expect(siteFooter).toContain('© {year} ParaDocs. Open scientific gallery.');
    expect(siteFooter).toContain('Educational Disclaimer');
    expect(siteFooter).toContain('<dialog');
    expect(siteFooter).toContain('“AS');
    expect(siteFooter).toContain('educational intuition');
    expect(siteFooter).toContain('idealized pedagogical models');
  });
});

describe("Peto's paradox standardized native sliders", () => {
  it('matches the shared Double-Slit and Twin Paradox range styling exactly', () => {
    const petosRule = nativeRangeRule(petosControls);
    expect(petosRule.length).toBeGreaterThan(100);
    expect(petosRule).toBe(nativeRangeRule(doubleSlitControls));
    expect(petosRule).toBe(nativeRangeRule(twinControls));
    expect(petosRule).toContain('height: 44px;');
    expect(petosRule).toContain('height: 4px;');
    expect(petosRule).toContain('width: 1.1rem;');
    expect(petosRule).toContain('touch-action: none;');
    expect(petosControls).not.toMatch(/overscroll-behavior|user-select/);
    expect(tokens).not.toContain("input[type='range']");
  });

  it('follows the standard control deck order under the simulation viewport', () => {
    const deckStart = petosControls.indexOf('data-control-deck');
    const bannerIndex = petosControls.indexOf('class="effect-banner"');
    const speciesIndex = petosControls.indexOf('class="species-block"');
    const paramsIndex = petosControls.indexOf('class="deck-params"');
    const transportIndex = petosControls.indexOf('class="transport-wrap"');
    const telemetryIndex = petosControls.indexOf('class="telemetry-bank"');

    expect(deckStart).toBeGreaterThan(-1);
    expect(bannerIndex).toBeGreaterThan(deckStart);
    expect(speciesIndex).toBeGreaterThan(bannerIndex);
    expect(paramsIndex).toBeGreaterThan(speciesIndex);
    expect(transportIndex).toBeGreaterThan(paramsIndex);
    expect(telemetryIndex).toBeGreaterThan(transportIndex);
    expect(petosControls).toContain('data-telemetry="cells"');
    expect(petosControls).toContain('data-species-badge-text');
  });

  it('removes custom JS touch guards and programmatic jumping', () => {
    expect(petosClient).not.toMatch(
      /touchstart|touchmove|pointermove|guardSliderTouch/,
    );
    expect(petosClient).not.toContain('preventDefault');
    expect(petosClient).not.toMatch(
      /scrollIntoView|\.scrollTo\(|\.scrollBy\(|\.focus\(/,
    );
    expect(petosControls).not.toContain('touchstart');
    expect(petosControls).not.toContain('onpointer');
  });

  it('uses native range inputs inside the shared param markup', () => {
    expect(petosControls).toContain('class="param-range"');
    expect(petosControls).toContain('type="range"');
    expect(petosControls).not.toContain('data-drag-knob');
  });

  it('shows the TP53 gene label, gene-role badge and species copy context', () => {
    expect(petosControls).toContain("parameter.key === 'tp53'");
    expect(petosControls).toContain('parameter.label');
    expect(petosControls).toContain('data-tp53-badge');
    expect(petosControls).toContain('TP53_GENE_BADGE');
    expect(petosControls).toContain('data-species-badge-text');
    expect(petosClient).toContain('speciesCopyContext(species)');
  });
});
