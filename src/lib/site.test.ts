import { describe, expect, it } from 'vitest';
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TAGLINE,
  SITE_TITLE,
  SITE_TITLE_TEMPLATE,
  pageTitle,
} from './site';

describe('site brand', () => {
  it('uses ParaDocs with the Interactive Science Paradoxes tagline', () => {
    expect(SITE_NAME).toBe('ParaDocs');
    expect(SITE_TAGLINE).toBe('Interactive Science Paradoxes');
    expect(SITE_TITLE).toBe('ParaDocs — Interactive Science Paradoxes');
    expect(SITE_TITLE_TEMPLATE).toBe('%s — ParaDocs');
    expect(pageTitle('Double-slit experiment')).toBe(
      'Double-slit experiment — ParaDocs',
    );
    expect(SITE_DESCRIPTION.length).toBeGreaterThan(20);
    expect(SITE_DESCRIPTION).not.toMatch(/\bLab\b/);
  });
});
