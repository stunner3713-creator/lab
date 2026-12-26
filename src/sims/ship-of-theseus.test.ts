import { describe, expect, it } from 'vitest';
import { shipLayout } from './ship-of-theseus';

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
});
