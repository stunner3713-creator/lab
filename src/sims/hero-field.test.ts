import { describe, expect, it } from 'vitest';
import {
  heroWaveCycles,
  heroWaveStage,
  sampleHeroWave,
} from './hero-field';

const STRIPS = [
  { name: 'phone 360', width: 360, height: 56 },
  { name: 'phone 390', width: 390, height: 56 },
  { name: 'tablet 768', width: 753, height: 56 },
  { name: 'window 800', width: 785, height: 56 },
  { name: 'laptop 1440', width: 1137, height: 100.8 },
  { name: 'fullscreen 1920', width: 1632, height: 104 },
  { name: 'fullscreen 2560', width: 2048, height: 104 },
];

describe('hero wave rhythm', () => {
  it('adds crests as the viewport widens while staying within bounds', () => {
    expect(heroWaveCycles(360)).toBe(1.4);
    expect(heroWaveCycles(768)).toBeGreaterThan(2);
    expect(heroWaveCycles(2048)).toBe(4.4);
  });

  it('samples a smooth periodic wave in [-1, 1]', () => {
    const cycles = 3;
    const before = sampleHeroWave(0.499, 1.2, cycles);
    const at = sampleHeroWave(0.5, 1.2, cycles);
    const after = sampleHeroWave(0.501, 1.2, cycles);
    expect(Math.abs(at - before)).toBeLessThan(0.02);
    expect(Math.abs(after - at)).toBeLessThan(0.02);

    for (let i = 0; i <= 200; i += 1) {
      const value = sampleHeroWave(i / 200, 3.7, cycles);
      expect(value).toBeGreaterThanOrEqual(-1);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});

describe('hero wave stage', () => {
  it.each(STRIPS)('centers and fits the whole wave inside the strip on $name', ({ width, height }) => {
    const stage = heroWaveStage(width, height);
    const bandTop = stage.centerY - stage.amplitude - stage.spread * 0.48;
    const bandBottom = stage.centerY + stage.amplitude + stage.spread * 0.48;

    expect(stage.centerY).toBeCloseTo(height / 2, 5);
    expect(stage.amplitude).toBeGreaterThan(8);
    expect(bandTop).toBeGreaterThanOrEqual(0);
    expect(bandBottom).toBeLessThanOrEqual(height);
  });

  it('keeps more vertical room for the wave as the strip grows', () => {
    const narrow = heroWaveStage(753, 56);
    const roomy = heroWaveStage(1137, 100.8);
    expect(roomy.amplitude).toBeGreaterThan(narrow.amplitude);
  });

  it('never depends on the active field, only on strip size', () => {
    const twice = heroWaveStage(1137, 100.8);
    const again = heroWaveStage(1137, 100.8);
    expect(again).toEqual(twice);
  });
});
