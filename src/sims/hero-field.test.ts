import { describe, expect, it } from 'vitest';
import { routeWaveAroundText } from './hero-field';

describe('hero wave text routing', () => {
  const rect = { left: 100, right: 300, top: 80, bottom: 180 };

  it('routes a wave through the text box to its nearest padded edge', () => {
    expect(routeWaveAroundText(180, 120, rect, 14)).toBe(66);
    expect(routeWaveAroundText(180, 160, rect, 14)).toBe(194);
  });

  it('leaves lines outside the text box and transition area unchanged', () => {
    expect(routeWaveAroundText(180, 50, rect, 14)).toBe(50);
    expect(routeWaveAroundText(80, 120, rect, 14)).toBe(120);
  });
});
