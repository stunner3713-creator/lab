import { describe, expect, it } from 'vitest';
import { shipLayout, shipPartAtPoint } from './ship-of-theseus';

describe('Ship of Theseus canvas layout', () => {
  it.each([
    [360, 360],
    [768, 460],
    [820, 460],
    [768, 1024],
    [820, 1180],
  ])('keeps both ships and labels within %i × %i canvas bounds', (width, height) => {
    const layout = shipLayout(width, height);

    for (const rowY of [layout.topY, layout.bottomY]) {
      expect(rowY - 16).toBeGreaterThanOrEqual(24);
      expect(rowY + 152 * layout.scale).toBeLessThanOrEqual(height - 24);
    }
  });

  it('maps hull strakes, square sail, mast, yardarm and steerage to replaced parts', () => {
    const layout = shipLayout(768, 460);
    expect(shipPartAtPoint(layout.shipLeft + 300 * layout.scale, layout.topY + 12 * layout.scale, layout.shipLeft, layout.topY, layout.scale)).toBe(12);
    expect(shipPartAtPoint(layout.shipLeft + 250 * layout.scale, layout.topY + 20 * layout.scale, layout.shipLeft, layout.topY, layout.scale)).toBe(13);
    expect(shipPartAtPoint(layout.shipLeft + 275 * layout.scale, layout.topY + 37 * layout.scale, layout.shipLeft, layout.topY, layout.scale)).toBe(14);
    expect(shipPartAtPoint(layout.shipLeft + 296 * layout.scale, layout.topY + (78.1875 + 55 * 0.25) * layout.scale, layout.shipLeft, layout.topY, layout.scale)).toBe(3);
    expect(shipPartAtPoint(layout.shipLeft + 145 * layout.scale, layout.topY + 130 * layout.scale, layout.shipLeft, layout.topY, layout.scale)).toBe(18);
    expect(shipPartAtPoint(layout.shipLeft + 48 * layout.scale, layout.topY + 137 * layout.scale, layout.shipLeft, layout.topY, layout.scale)).toBe(19);
  });
});
