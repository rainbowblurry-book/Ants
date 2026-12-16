/**
 * Little Adventurer 2.0, Gate A proof (R-09): the four proof frames in
 * art/ants-v2 drawn by tools/draw-ants-v2.ts. These checks hold the
 * CHARACTER_ART_SPEC rules a machine can check: six appendages, one shared
 * character for both teams, distinct badges, flat token-only colour, nothing
 * clipped and the feet on the frame bottom. Whether it looks good at 48 px is
 * the owner's call (ToUser/checklists/ant-v2-gate-a.png).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANT_ART_APPROVED, ANT_HERO, ANT_SIDE, RASTER, SOURCES } from '../src/assets/manifest.ts';
import { alphaBounds, rasterSvg } from '../tools/ant-proof-sheet.ts';
import { ANT_V2_DIR, antArtV2 } from '../tools/draw-ants-v2.ts';

const art = antArtV2();
const ids = (svg: string) => [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1] ?? '');

describe('ant art v2, Gate A proof (R-09)', () => {
  it('draws exactly the four Gate A frames, and art/ants-v2 is fresh (run node tools/draw-ants-v2.ts)', () => {
    expect([...art.keys()].sort()).toEqual([
      'hero-idle-blue.svg',
      'side-aim-blue.svg',
      'side-idle-amber.svg',
      'side-idle-blue.svg',
    ]);
    for (const [name, text] of art)
      expect(readFileSync(join(ANT_V2_DIR, name), 'utf8'), name).toBe(text);
  });

  it('every frame has six appendages: two front forelimbs and four walking legs', () => {
    for (const [name, svg] of art) {
      const all = ids(svg);
      expect(new Set(all).size, `${name}: duplicate id`).toBe(all.length);
      expect(all.filter((i) => i.startsWith('front-arm-')).sort(), name).toEqual([
        'front-arm-far',
        'front-arm-near',
      ]);
      expect(all.filter((i) => i.startsWith('walking-leg-')).sort(), name).toEqual([
        'walking-leg-middle-far',
        'walking-leg-middle-near',
        'walking-leg-rear-far',
        'walking-leg-rear-near',
      ]);
      for (const part of [
        'head',
        'eye-near',
        'brow-near',
        'mouth',
        'antenna-near',
        'antenna-far',
        'cap',
        'scarf',
        'thorax',
        'petiole',
        'gaster',
      ]) {
        expect(all, `${name}: ${part}`).toContain(part);
      }
    }
  });

  it('is flat art in theme tokens only: no gradients, filters, images or colour literals', () => {
    for (const [name, svg] of art) {
      const body = svg.replace(/<!--[\s\S]*?-->/g, '');
      expect(body, name).not.toMatch(/<(linearGradient|radialGradient|filter|image|pattern)\b/);
      const paints = [...body.matchAll(/\b(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]);
      expect(
        paints.filter((p) => p !== 'none' && !/^var\(--[a-z0-9-]+\)$/.test(p ?? '')),
        name,
      ).toEqual([]);
    }
  });

  it('Blue and Amber are one character: only the cap/scarf colour and the badge differ', () => {
    const blue = art.get('side-idle-blue.svg') ?? '';
    const amber = art.get('side-idle-amber.svg') ?? '';
    expect(blue).toContain('id="badge-blue-circle"');
    expect(blue).not.toContain('badge-amber');
    expect(amber).toContain('id="badge-amber-rounded-triangle"');
    expect(amber).not.toContain('badge-blue');
    expect(amber).not.toContain('team-a');
    const norm = (s: string) =>
      s
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<g id="badge-[^"]+">[\s\S]*?<\/g>/, '<badge/>')
        .replace(/team-[ab]/g, 'team');
    expect(norm(amber)).toBe(norm(blue));
  });

  it('nothing is clipped and the feet stand on the frame bottom (DR-027 feet line)', async () => {
    for (const [name, svg] of art) {
      const size = name.startsWith('hero') ? ANT_HERO : ANT_SIDE;
      const r = await rasterSvg(svg, size.w * RASTER, name);
      expect({ w: r.w, h: r.h }, name).toEqual({ w: size.w * RASTER, h: size.h * RASTER });
      const b = alphaBounds(r);
      expect(b.left, `${name} left`).toBeGreaterThanOrEqual(2);
      expect(b.right, `${name} right`).toBeGreaterThanOrEqual(2);
      expect(b.top, `${name} top`).toBeGreaterThanOrEqual(2);
      expect(b.bottom, `${name} feet`).toBe(0);
    }
  });

  it('stays a proof: not in the atlas, and the ant art is still unapproved', () => {
    expect(SOURCES.filter((s) => s.src.includes('ants-v2'))).toEqual([]);
    // Gate A never flips the flag; the owner approves the integrated result (D16).
    expect(ANT_ART_APPROVED).toBe(false);
  });
});
