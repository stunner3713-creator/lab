import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import SegmentedControl from './SegmentedControl.astro';
import type { SegmentOption } from '../lib/segmented-control';

const twoOptions: SegmentOption[] = [
  { value: 'wave', label: 'Continuous Wave', hint: 'Classical field' },
  { value: 'particle', label: 'Quantized Particles', hint: 'Single impacts' },
];

const threeOptions: SegmentOption[] = [
  { value: '1', label: '1 Slit' },
  { value: '2', label: '2 Slits' },
  { value: '3', label: '3 Slits' },
];

async function render(
  options: SegmentOption[],
  selected: string,
): Promise<string> {
  const container = await AstroContainer.create();
  return container.renderToString(SegmentedControl, {
    props: {
      label: 'Selector',
      labelId: 'selector-label',
      options,
      selected,
    },
  });
}

function countMatches(html: string, pattern: RegExp): number {
  return html.match(pattern)?.length ?? 0;
}

describe('SegmentedControl', () => {
  for (const [count, options, selected] of [
    [2, twoOptions, 'particle'],
    [3, threeOptions, '2'],
  ] as const) {
    it(`renders ${count} equal tiles with radio semantics and one active item`, async () => {
      const html = await render([...options], selected);

      expect(countMatches(html, /role="radiogroup"/g)).toBe(1);
      expect(countMatches(html, /role="radio"/g)).toBe(count);
      expect(countMatches(html, /class="segment-option"/g)).toBe(count);
      expect(countMatches(html, /aria-checked="true"/g)).toBe(1);
      expect(countMatches(html, /aria-checked="false"/g)).toBe(count - 1);
      expect(countMatches(html, /tabindex="0"/g)).toBe(1);
      expect(html).toContain(`--segment-count: ${count}`);
      expect(html).toMatch(
        new RegExp(`--segment-count:\\s*${count}[^"]*["]`),
      );
      expect(html).toContain(`data-value="${selected}"`);
    });
  }

  it('falls back to the first option when the selected value is stale', async () => {
    const html = await render(twoOptions, 'missing');
    expect(countMatches(html, /aria-checked="true"/g)).toBe(1);
    const active = html.match(
      /aria-checked="true"[^>]*data-value="([^"]+)"/,
    );
    expect(active?.[1]).toBe('wave');
  });
});
