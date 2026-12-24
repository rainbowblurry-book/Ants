/**
 * The Battle backdrop (OVR-055): every biome has a sky that reads behind the HUD and the terrain,
 * from theme colours only.
 */
import { describe, expect, it } from 'vitest';
import { BUILT_LEVELS } from '../src/game/campaign.ts';
import { backdropLook } from '../src/render/backdrop.ts';
import { color } from '../src/ui/theme.ts';
import { mix } from '../src/ui/tint.ts';

const lum = (c: number) =>
  [16, 8, 0]
    .map((s) => ((c >> s) & 255) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * ([0.2126, 0.7152, 0.0722][i] as number), 0);
const ratio = (a: number, b: number) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('the backdrop (OVR-055)', () => {
  it('every built biome has its own sky; one without a look falls back to the plain cream', () => {
    const skies = Array.from({ length: BUILT_LEVELS / 10 }, (_, i) => backdropLook(i + 1).sky);
    expect(new Set(skies).size).toBe(skies.length);
    expect(backdropLook(8).sky).toBe(color.panel);
  });

  it('ink reads on every sky, and the far layers stay paler than the terrain', () => {
    for (let b = 1; b <= 10; b++) {
      const look = backdropLook(b);
      expect(ratio(color.ink, look.sky), `biome ${b}`).toBeGreaterThan(7);
      expect(look.far).toBeLessThan(look.near);
      expect(look.near).toBeLessThan(0.5);
    }
  });

  it('mix goes from one colour to the other', () => {
    expect(mix(0, 255, 0)).toBe(0);
    expect(mix(0, 255, 1)).toBe(255);
    expect(mix(color.ink, color.ink, 0.4)).toBe(color.ink);
  });
});
