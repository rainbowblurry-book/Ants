/**
 * Little Adventurer 2.0 ant set (R-09, Gates B and C): the 24 frames in art/ants-v2
 * drawn by tools/draw-ants-v2.ts. These checks hold the rules a machine can
 * check (DR-007b): six appendages, one shared character for both teams,
 * distinct badges, flat token-only colour, ant colours kept out of the UI
 * theme, nothing clipped at atlas, gameplay and hero sizes, and the feet on
 * the frame bottom. Whether it looks good is the owner's call
 * (ToUser/checklists/ant-v2-gate-b/qa-sheet.png).
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ANT_ART_APPROVED,
  ANT_FACE,
  ANT_HERO,
  ANT_SIDE,
  ASSETS,
  FACES,
  HERO_POSES,
  RASTER,
  SIDE_POSES,
  SOURCES,
} from '../src/assets/manifest.ts';
import { alphaBounds, downscale, rasterSvg } from '../tools/ant-proof-sheet.ts';
import { ANT_V2_DIR, antArtV2, loadAntV2Palette } from '../tools/draw-ants-v2.ts';
import { loadTheme, resolveSemanticColors } from '../tools/gen-theme.ts';

const art = antArtV2();
const tokens = (svg: string) =>
  new Set([...svg.matchAll(/var\(--([a-z0-9-]+)\)/g)].map((m) => m[1] ?? ''));
const ids = (svg: string) => [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1] ?? '');
const noComments = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '');
const bodies = [...art].filter(([n]) => !n.startsWith('face-'));
const faces = [...art].filter(([n]) => n.startsWith('face-'));
const sizeOf = (n: string) =>
  n.startsWith('hero') ? ANT_HERO : n.startsWith('face') ? ANT_FACE : ANT_SIDE;
/** Side poses in the air: the feet are lifted off the frame bottom. */
const AIR = new Set(['hop', 'flip']);

/** Removes every <g> whose id matches, with its whole (nested) content. */
function dropGroups(svg: string, id: RegExp): string {
  let s = svg;
  for (;;) {
    const m = [...s.matchAll(/<g id="([^"]+)"[^>]*>/g)].find((x) => id.test(x[1] ?? ''));
    if (!m || m.index === undefined) return s;
    let depth = 0;
    let end = m.index;
    for (const t of s.slice(m.index).matchAll(/<g\b|<\/g>/g)) {
      depth += t[0] === '</g>' ? -1 : 1;
      if (depth === 0) {
        end = m.index + (t.index ?? 0) + 4;
        break;
      }
    }
    s = s.slice(0, m.index) + s.slice(end);
  }
}

describe('ant art v2, Gate B: the complete set (R-09)', () => {
  it('draws the same 24 frames as the live set, and art/ants-v2 is fresh (run node tools/draw-ants-v2.ts)', () => {
    const live = readdirSync(join(ANT_V2_DIR, '..', 'ants'))
      .filter((f) => f.endsWith('.svg'))
      .sort();
    expect([...art.keys()].sort()).toEqual(live);
    expect(art.size).toBe(2 * SIDE_POSES.length + 2 * HERO_POSES.length + FACES.length);
    for (const [name, text] of art)
      expect(readFileSync(join(ANT_V2_DIR, name), 'utf8'), name).toBe(text);
  });

  it('keeps the four Gate A frames the owner passed exactly as reviewed (revision 3)', () => {
    // Pinned on 2026-12-16 when Gate A passed (DR-007b). A change here redraws the
    // master: it needs the owner's review, then a new pin.
    const pin: Record<string, string> = {
      'side-idle-blue.svg': '68de12ca60c06f1d',
      'side-idle-amber.svg': '2c3461b0c6dad567',
      'side-aim-blue.svg': 'c96cc6973d19787c',
      'hero-idle-blue.svg': '3e0be8e585e72652',
    };
    for (const [n, h] of Object.entries(pin)) {
      const got = createHash('sha256')
        .update(noComments(art.get(n) ?? ''))
        .digest('hex')
        .slice(0, 16);
      expect(got, n).toBe(h);
    }
  });

  it('every side and hero frame has six appendages: two front forelimbs and four walking legs', () => {
    for (const [name, svg] of bodies) {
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

  it('face tiles are the hero head: two eyes, two brows, a mouth, the cap and antennae, no body', () => {
    for (const [name, svg] of faces) {
      const all = ids(svg);
      expect(new Set(all).size, `${name}: duplicate id`).toBe(all.length);
      for (const part of [
        'head',
        'eye-far',
        'eye-near',
        'brow-far',
        'brow-near',
        'mouth',
        'cap',
        'antenna-far',
        'antenna-near',
      ]) {
        expect(all, `${name}: ${part}`).toContain(part);
      }
      expect(
        all.filter((i) => /^(front-arm|walking-leg|gaster|badge)/.test(i)),
        name,
      ).toEqual([]);
      // Team-neutral in use, drawn with the player's Blue cap, as the live tiles are.
      expect(svg, name).not.toContain('team-b');
    }
    expect(art.get('face-dizzy.svg')).toContain('id="dizzy-stars"');
    expect(art.get('face-oops.svg')).toContain('id="sweat"');
  });

  it('is flat art in tokens only: no gradients, filters, images or colour literals', () => {
    for (const [name, svg] of art) {
      const body = noComments(svg);
      expect(body, name).not.toMatch(/<(linearGradient|radialGradient|filter|image|pattern)\b/);
      const paints = [...body.matchAll(/\b(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]);
      expect(
        paints.filter((p) => p !== 'none' && !/^var\(--[a-z0-9-]+\)$/.test(p ?? '')),
        name,
      ).toEqual([]);
    }
  });

  it('Blue and Amber are one character in every pose: only the cap/scarf colour and the badge differ', () => {
    const norm = (s: string) =>
      noComments(s)
        .replace(/<g id="badge-[^"]+">[\s\S]*?<\/g>/, '<badge/>')
        .replace(/team-[ab]/g, 'team');
    const poses = [...SIDE_POSES.map((p) => `side-${p}`), ...HERO_POSES.map((p) => `hero-${p}`)];
    for (const p of poses) {
      const blue = art.get(`${p}-blue.svg`) ?? '';
      const amber = art.get(`${p}-amber.svg`) ?? '';
      expect(blue, p).toContain('id="badge-blue-circle"');
      expect(blue, p).not.toContain('badge-amber');
      expect(amber, p).toContain('id="badge-amber-rounded-triangle"');
      expect(amber, p).not.toContain('badge-blue');
      expect(amber, p).not.toContain('team-a');
      expect(norm(amber), p).toBe(norm(blue));
    }
  });

  it('walk is the step frame for idle: the body, head and cap do not move between the two', () => {
    // The game swaps walk and idle every 8 px walked (src/render/sprites.ts).
    const still = (s: string) => dropGroups(noComments(s), /^(rim|walking-leg-|front-arm-)/);
    for (const team of ['blue', 'amber']) {
      const walk = art.get(`side-walk-${team}.svg`) ?? '';
      const idle = art.get(`side-idle-${team}.svg`) ?? '';
      expect(still(walk), team).toBe(still(idle));
      expect(walk, team).not.toBe(idle);
    }
  });

  it('nothing is clipped at atlas size, and the feet stand on the frame bottom (DR-027 feet line)', async () => {
    for (const [name, svg] of art) {
      const size = sizeOf(name);
      const r = await rasterSvg(svg, size.w * RASTER, name);
      expect({ w: r.w, h: r.h }, name).toEqual({ w: size.w * RASTER, h: size.h * RASTER });
      const b = alphaBounds(r);
      expect(b.left, `${name} left`).toBeGreaterThanOrEqual(2);
      expect(b.right, `${name} right`).toBeGreaterThanOrEqual(2);
      expect(b.top, `${name} top`).toBeGreaterThanOrEqual(2);
      const pose = name.split('-')[1] ?? '';
      if (name.startsWith('face')) expect(b.bottom, `${name} bottom`).toBeGreaterThanOrEqual(2);
      else if (name.startsWith('side') && AIR.has(pose))
        // In the air: the feet are lifted, and nothing is cut off at the bottom.
        expect(b.bottom, `${name} lifted`).toBeGreaterThanOrEqual(1);
      else expect(b.bottom, `${name} feet`).toBe(0);
    }
  });

  it('holds up at gameplay and hero sizes: 88x63 side, 128x160 hero, 64x64 face, and 48 px wide', async () => {
    for (const [name, svg] of art) {
      const size = sizeOf(name);
      const atlas = await rasterSvg(svg, size.w * RASTER, name);
      for (const [w, h] of [
        [size.w, size.h],
        [48, Math.round((48 * size.h) / size.w)],
      ] as const) {
        const r = downscale(atlas, w, h);
        const b = alphaBounds(r, 32);
        // Not clipped at the display size, and not shrunk to a speck: the
        // opaque box fills most of the frame width, so the character reads.
        expect(b.left, `${name} ${w}x${h} left`).toBeGreaterThanOrEqual(1);
        expect(b.right, `${name} ${w}x${h} right`).toBeGreaterThanOrEqual(1);
        expect((b.x1 - b.x0 + 1) / w, `${name} ${w}x${h} width`).toBeGreaterThan(0.6);
        let solid = 0;
        for (let i = 3; i < r.px.length; i += 4) if ((r.px[i] ?? 0) >= 200) solid++;
        expect(solid / (w * h), `${name} ${w}x${h} coverage`).toBeGreaterThan(0.2);
      }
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
      // Ant-specific colours only through the ant palette (no UI tokens such as secondary).
      expect(
        used.filter((k) => !k.startsWith('ant2-') && !palette.shared.includes(k)),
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

  it('aims with a simple gesture and no frame holds a weapon (DR-007b C7)', () => {
    for (const [name, svg] of art) {
      expect(ids(svg), name).not.toContain('held-item');
      expect(noComments(svg), name).not.toMatch(/weapon|seed/i);
    }
  });

  it('is in the atlas under the same keys, frames and origins (Gate C), and approved', () => {
    // Every ant frame is drawn from art/ants-v2, one source per frame, at the live sizes.
    // The comic's two close-ups are the same files at a bigger size (OVR-054).
    const v2 = SOURCES.filter(
      (s) => s.src.startsWith('art/ants-v2/') && !s.frame.startsWith('comic/'),
    );
    expect(v2.map((s) => s.src.slice('art/ants-v2/'.length)).sort()).toEqual(
      [...art.keys()].sort(),
    );
    expect(
      SOURCES.filter((s) => s.frame.startsWith('ant/') && !s.src.startsWith('art/ants-v2/')),
    ).toEqual([]);
    for (const s of v2) {
      const want = s.frame.startsWith('ant/side')
        ? ANT_SIDE
        : s.frame.startsWith('ant/hero')
          ? ANT_HERO
          : ANT_FACE;
      expect({ w: s.w, h: s.h }, s.frame).toEqual(want);
      expect(s.placeholder, s.frame).toBe(false);
    }
    // The ant ASSETS entries (keys, frame names, origins, hurtboxes, trinket anchors) are
    // pinned to their pre-Gate-C value: swapping the art changed none of them.
    const ant = Object.fromEntries(
      Object.entries(ASSETS).filter(([k]) => k.startsWith('ant.') || k === 'dot.avatar'),
    );
    expect(createHash('sha256').update(JSON.stringify(ant)).digest('hex').slice(0, 16)).toBe(
      '79408ba7d3f646a1',
    );
    // The owner approved the integrated result on a phone on 2026-12-23 (D16, DR-007b Status).
    expect(ANT_ART_APPROVED).toBe(true);
  });
});
