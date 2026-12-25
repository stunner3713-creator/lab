import { describe, expect, it } from 'vitest';
import { nextTabIndex } from './field-tabs';

describe('nextTabIndex', () => {
  it('moves forward and wraps with ArrowRight/ArrowDown', () => {
    expect(nextTabIndex('ArrowRight', 0, 4)).toBe(1);
    expect(nextTabIndex('ArrowDown', 3, 4)).toBe(0);
  });

  it('moves backward and wraps with ArrowLeft/ArrowUp', () => {
    expect(nextTabIndex('ArrowLeft', 2, 4)).toBe(1);
    expect(nextTabIndex('ArrowUp', 0, 4)).toBe(3);
  });

  it('jumps to the ends with Home and End', () => {
    expect(nextTabIndex('Home', 2, 4)).toBe(0);
    expect(nextTabIndex('End', 0, 4)).toBe(3);
  });

  it('ignores unrelated keys and empty tab lists', () => {
    expect(nextTabIndex('Enter', 1, 4)).toBeNull();
    expect(nextTabIndex('ArrowRight', 0, 0)).toBeNull();
  });
});
