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
import { ANT_V2_DIR, antArtV2, loadAntV2Palette } from '../tools/draw-ants-v2.ts';
import { loadTheme, resolveSemanticColors } from '../tools/gen-theme.ts';

const art = antArtV2();
const tokens = (svg: string) =>
  new Set([...svg.matchAll(/var\(--([a-z0-9-]+)\)/g)].map((m) => m[1] ?? ''));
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

  it('keeps ant colours out of the global UI theme: ant tokens come from art/ants-v2/palette.json', () => {
    const palette = loadAntV2Palette();
    const theme = resolveSemanticColors(loadTheme());
    // No palette colour is (or shadows) a global theme token, and the theme holds no ant2 colour.
    expect(Object.keys(palette.colors).filter((k) => k in theme)).toEqual([]);
    expect(Object.keys(theme).filter((k) => k.startsWith('ant2'))).toEqual([]);
    expect(
      readFileSync(join(ANT_V2_DIR, '..', '..', 'src', 'ui', 'theme.json'), 'utf8'),
    ).not.toContain('ant2');
    // The shared list is only identity colours that exist in the theme.
    for (const k of palette.shared) expect(theme, k).toHaveProperty(k);
    for (const [name, svg] of art) {
      const used = [...tokens(svg)];
      const unknown = used.filter((k) => !(k in palette.colors) && !palette.shared.includes(k));
      expect(unknown, name).toEqual([]);
      // Ant-specific colours only through the ant palette.
      expect(
        used.filter((k) => k.startsWith('ant') && !k.startsWith('ant2-')),
        name,
      ).toEqual([]);
    }
  });

  it('has a thin rim layer under the art, in the ant rim colour only, with no ids', () => {
    for (const [name, svg] of art) {
      const at = svg.indexOf('<g id="rim">');
      expect(at, name).toBeGreaterThan(0);
      // The rim group is the first layer, so everything else draws on top of it.
      expect(svg.slice(at + 12).search(/<g id="(?!rim")/), name).toBeGreaterThan(0);
      let depth = 0;
      let end = at;
      for (const m of svg.slice(at).matchAll(/<g\b|<\/g>/g)) {
        depth += m[0] === '</g>' ? -1 : 1;
        if (depth === 0) {
          end = at + (m.index ?? 0);
          break;
        }
      }
      const layer = svg.slice(at + 12, end);
      expect([...tokens(layer)], name).toEqual(['ant2-rim']);
      expect(ids(layer), name).toEqual([]);
    }
  });

  it('aims with a simple gesture: a pointing near hand and no held weapon', () => {
    const aim = art.get('side-aim-blue.svg') ?? '';
    expect(ids(aim)).not.toContain('held-item');
    expect(aim).not.toMatch(/weapon|seed/i);
  });

  it('stays a proof: not in the atlas, and the ant art is still unapproved', () => {
    expect(SOURCES.filter((s) => s.src.includes('ants-v2'))).toEqual([]);
    // Gate A never flips the flag; the owner approves the integrated result (D16).
    expect(ANT_ART_APPROVED).toBe(false);
  });
});
