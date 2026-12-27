import { describe, expect, it } from 'vitest';
import {
  heroWaveCycles,
  heroWaveStage,
  sampleHeroWave,
} from './hero-field';

const VIEWPORTS = [
  { name: 'phone 360x780', width: 360, height: 860, contentBottom: 730 },
  { name: 'phone 390x844', width: 390, height: 1000, contentBottom: 865 },
  { name: 'tablet 768x1024', width: 753, height: 928, contentBottom: 726 },
  { name: 'window 800x600', width: 785, height: 733, contentBottom: 613 },
  { name: 'laptop 1440x800', width: 1137, height: 800, contentBottom: 585 },
  { name: 'fullscreen 1920x1080', width: 1632, height: 928, contentBottom: 664 },
  { name: 'fullscreen 2560x1440', width: 2048, height: 1000, contentBottom: 700 },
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
  it.each(VIEWPORTS)('fits the whole wave band below content on $name', ({ width, height, contentBottom }) => {
    const stage = heroWaveStage(width, height, contentBottom);
    const bandTop = stage.centerY - stage.amplitude - stage.spread * 0.5;
    const bandBottom = stage.centerY + stage.amplitude + stage.spread * 0.5;

    expect(stage.amplitude).toBeGreaterThan(8);
    expect(bandTop).toBeGreaterThanOrEqual(contentBottom);
    expect(bandBottom).toBeLessThanOrEqual(height);
  });

  it('keeps more vertical room for the wave as space becomes available', () => {
    const tight = heroWaveStage(785, 733, 613);
    const roomy = heroWaveStage(1137, 800, 585);
    expect(roomy.amplitude).toBeGreaterThan(tight.amplitude);
  });
});
