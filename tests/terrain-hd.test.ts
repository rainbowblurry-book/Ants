/**
 * The 3D-art ground and backdrop (OVR-059): smooth edges, turf that goes with its ground, a part
 * repaint equal to a whole one, and the art files themselves.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { terrainPalette } from '../src/assets/manifest.ts';
import { campaignMatch, levelDef } from '../src/game/campaign.ts';
import { artUrl, BIOME_ART, groundNames, SCENERY } from '../src/render/biomeArt.ts';
import { lean, lowestGap, moodOf, plantSpots, SLIDE } from '../src/render/scenery.ts';
import {
  bakeGround,
  composeGround,
  type GroundArt,
  HD_REACH,
  type Pixels,
  TURF_LINE,
} from '../src/render/terrainHd.ts';
import { rgba32 } from '../src/render/terrainPixels.ts';
import { Material, TerrainGrid } from '../src/sim/terrain.ts';
import './helpers/levels.ts';

const W = 240;
const H = 160;
const plain = (rgb: number, w = 16, h = 16): Pixels => ({
  w,
  h,
  px: new Uint32Array(w * h).fill(rgba32(rgb)),
});
const GREEN = rgba32(255 << 8);
/** Turf: 8 px above the ground line and 8 px below it, clear elsewhere. */
const turf: Pixels = { w: 16, h: 96, px: new Uint32Array(16 * 96) };
for (let y = TURF_LINE - 8; y < TURF_LINE + 8; y++) turf.px.fill(GREEN, y * 16, y * 16 + 16);
const flat = terrainPalette(1);
const art: GroundArt = {
  tiles: { [Material.SOIL]: plain(0x64 << 16), [Material.HARD]: plain(0xc8) },
  turf,
  flat: flat.fill,
  ink: flat.ink,
};
const ground = (y0 = 80): TerrainGrid => {
  const g = new TerrainGrid(W, H, 'floor');
  g.fillRect(0, y0, W, H - y0, Material.SOIL);
  return g;
};
const paint = (
  g: TerrainGrid,
  whole = g,
  k = 2,
  pits: { x: number; y: number; w: number; h: number }[] = [],
) => {
  const out = new Uint32Array(W * k * H * k);
  const bake = bakeGround(whole, art, k, pits);
  composeGround(g, bake, art.ink, { x: 0, y: 0, w: W, h: H }, out, W * k, 0, 0);
  return {
    out,
    bake,
    at: (x: number, y: number) => out[Math.floor(y * k) * W * k + Math.floor(x * k)] as number,
  };
};
const alpha = (v: number) => v >>> 24;
const isTurf = (v: number) => ((v >> 8) & 255) > 200 && (v & 255) < 60;

describe('the 3D-art ground', () => {
  it('is painted at twice the size, solid inside and clear in the air', () => {
    const p = paint(ground());
    expect(p.out.length).toBe(W * H * 4);
    expect(alpha(p.at(100, 130))).toBe(255);
    expect(alpha(p.at(100, 40))).toBe(0);
    const once = paint(ground(), undefined, 1);
    expect(alpha(once.at(100, 130))).toBe(255);
  });

  it('a slope has a soft edge: some px are partly covered', () => {
    const g = new TerrainGrid(W, H, 'floor');
    for (let x = 0; x < W; x++) g.fillRect(x, 60 + (x >> 2), 1, H, Material.HARD);
    const { out } = paint(g);
    const part = out.filter((v) => alpha(v) > 20 && alpha(v) < 235).length;
    expect(part).toBeGreaterThan(W);
  });

  it('turf stands on soil only, hangs over its edge, and goes with the ground it grows from', () => {
    const g = ground();
    g.fillRect(150, 60, 40, 60, Material.HARD);
    const p = paint(g);
    expect(isTurf(p.at(60, 77))).toBe(true);
    expect(isTurf(p.at(60, 82))).toBe(true);
    expect(isTurf(p.at(60, 90))).toBe(false);
    expect(isTurf(p.at(170, 58))).toBe(false);
    const shot = ground();
    shot.erase(60, 82, 14);
    const after = paint(shot, ground());
    expect(isTurf(after.at(60, 77))).toBe(false);
    // DR-021: the crater's own floor grows none.
    expect(isTurf(after.at(60, 97))).toBe(false);
    expect(isTurf(after.at(110, 77))).toBe(true);
  });

  it('repainting only the changed part gives the same picture as painting it all', () => {
    const whole = ground();
    whole.fillRect(120, 50, 30, 60, Material.HARD);
    const g = ground();
    g.fillRect(120, 50, 30, 60, Material.HARD);
    const { out, bake } = paint(g, whole);
    g.drainDirty();
    g.erase(118, 78, 17);
    const [d] = g.drainDirty();
    if (!d) throw new Error('no dirty rect');
    composeGround(
      g,
      bake,
      art.ink,
      {
        x: d.x - HD_REACH.side,
        y: d.y - HD_REACH.side,
        w: d.w + HD_REACH.side * 2,
        h: d.h + HD_REACH.side + HD_REACH.down,
      },
      out,
      W * 2,
      0,
      0,
    );
    const all = paint(g, whole).out;
    let off = 0;
    for (let i = 0; i < all.length; i++) {
      const [a, b] = [all[i] as number, out[i] as number];
      // Rounding may differ by one step.
      if ([0, 8, 16, 24].some((s) => Math.abs(((a >> s) & 255) - ((b >> s) & 255)) > 1)) off++;
    }
    expect(off).toBe(0);
  });

  it('each material has its texture, and one with none is the soil in its flat colour', () => {
    const g = ground();
    g.fillRect(40, 100, 40, 40, Material.HARD);
    g.fillRect(120, 100, 40, 40, Material.BOUNCY);
    const p = paint(g);
    const rgb = (v: number) => [v & 255, (v >> 8) & 255, (v >> 16) & 255] as const;
    expect(rgb(p.at(60, 120))[2]).toBeGreaterThan(150);
    const [r, , b] = rgb(p.at(140, 120));
    expect(r).toBeGreaterThan(b);
    expect(p.at(140, 120)).not.toBe(p.at(20, 120));
  });

  it('a crater is open in the middle with a shaded wall; a pit gets a dark back wall', () => {
    const g = ground(40);
    g.erase(80, 90, 30);
    const p = paint(g, ground(40));
    expect(alpha(p.at(80, 88))).toBeLessThan(40);
    expect(alpha(p.at(80, 62))).toBeGreaterThan(60);
    const pit = ground(40);
    pit.fillRect(140, 40, 60, 90, Material.EMPTY);
    const q = paint(pit, pit, 2, [{ x: 140, y: 40, w: 60, h: 90 }]);
    expect(alpha(q.at(170, 44))).toBeLessThan(80);
    expect(alpha(q.at(170, 110))).toBeGreaterThan(220);
    // Dark, so it never looks like ground to stand on.
    expect(q.at(170, 110) & 255).toBeLessThan((q.at(60, 110) & 255) * 0.6);
  });

  it('Mound Plop ground is soil, also where there was only air', () => {
    const g = ground();
    g.fill(60, 50, 12, Material.SOIL);
    expect(paint(g, ground()).at(60, 50) & 255).toBeGreaterThan(60);
  });
});

describe('the 3D backdrop', () => {
  it('plants stand on soil, never at an ant, on every level of Jungle Home', () => {
    for (let n = 1; n <= 10; n++) {
      const m = campaignMatch(levelDef(n) as NonNullable<ReturnType<typeof levelDef>>, false);
      const g = m.terrain;
      const ants = m.ants.map((a) => ({ x: a.x }));
      const spots = plantSpots(g, (x, y) => g.materialAt(x, y) === Material.SOIL, ants);
      expect(spots.length, `L${n}`).toBeGreaterThan(3);
      for (const s of spots) {
        expect(g.solidAt(s.x, s.y)).toBe(true);
        expect(g.solidAt(s.x, s.y - 1)).toBe(false);
        for (const a of ants) expect(Math.abs(a.x - s.x)).toBeGreaterThanOrEqual(44);
      }
    }
  });

  it('plants lean with the wind, and hold still when motion is reduced', () => {
    expect(lean(4, 0, 0, true)).toBeGreaterThan(0);
    expect(lean(-4, 0, 0, true)).toBeLessThan(0);
    expect(lean(3, 0, 1, true)).toBe(lean(3, 5000, 1, true));
    expect(lean(3, 0, 1, false)).not.toBe(lean(3, 1500, 1, false));
  });

  it('the ten levels share a view but not the light, and the boss has the evening', () => {
    const moods = Array.from({ length: 10 }, (_, i) => JSON.stringify(moodOf(i + 1)));
    expect(new Set(moods).size).toBe(4);
    expect(moods[9]).not.toBe(moods[8]);
  });

  it('scenery is drawn down to the deepest gap in the ground, also after a shot', () => {
    const g = ground(80);
    expect(lowestGap(g)).toBe(79);
    g.erase(60, 100, 10);
    expect(lowestGap(g)).toBeGreaterThanOrEqual(109);
    expect(lowestGap(g)).toBeLessThan(112);
  });

  it('the layers never slide past their spare edge', () => {
    for (const v of Object.values(SLIDE)) expect(Math.abs(v)).toBeLessThan(32);
  });

  it('every art file is there, small enough to load quickly, and none is left over', () => {
    const root = fileURLToPath(new URL('../public/', import.meta.url));
    for (const b of Object.keys(BIOME_ART).map(Number)) {
      const names = [...SCENERY, ...groundNames(b)];
      let bytes = 0;
      for (const n of names) {
        const file = join(root, artUrl(b, n));
        expect(existsSync(file), n).toBe(true);
        expect(readFileSync(file).subarray(8, 12).toString(), n).toBe('WEBP');
        bytes += statSync(file).size;
      }
      expect(bytes / 1024, `biome ${b} KB`).toBeLessThan(450);
      const there = readdirSync(join(root, `assets/biome/${b}`)).map((f) => f.replace('.webp', ''));
      expect(there.sort()).toEqual([...names].sort());
    }
  });
});
