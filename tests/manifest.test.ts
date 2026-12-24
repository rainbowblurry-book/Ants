/**
 * DR-195 manifest key test, the DR-014 resident-page check and the DR-088
 * pipeline checks. The atlas is planned (and rasterised into a temp folder)
 * from the same SOURCES the build uses.
 */

import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ANT_ART_APPROVED,
  ANT_CLIPS,
  ANT_HERO,
  ANT_SIDE,
  ASSETS,
  ATLAS_PAGE_MAX,
  ATLASES,
  FACES,
  FONTS,
  HERO_POSES,
  MAX_RESIDENT_PAGES,
  placeholders,
  RASTER,
  SIDE_POSES,
  SOURCES,
} from '../src/assets/manifest.ts';
import { ANT_CAPSULE } from '../src/sim/physics.ts';
import { bakeAll, bakeCharsets, KNOWN_MISSING } from '../tools/bake-fonts.ts';
import { areaReport, buildAtlas, planAtlas, pngSize, UI_AREA_MAX_MP } from '../tools/build-ui.ts';
import { ANT_ART_DIR, antArt } from '../tools/draw-ants.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const plan = planAtlas('shared');
const planned = new Map(plan.frames.map((f) => [f.frame, f]));

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|json|html|css)$/.test(name)) out.push(p);
  }
  return out;
}

/** The committed ant atlas (art/blender/pack_ants.py, OVR-061). */
const antPage = (
  JSON.parse(readFileSync(join(root, 'public', `${ATLASES.ants.path}.json`), 'utf8')) as {
    textures: {
      image: string;
      size: { w: number; h: number };
      frames: {
        filename: string;
        frame: { x: number; y: number; w: number; h: number };
        sourceSize: { w: number; h: number };
      }[];
    }[];
  }
).textures;
const antAtlas = new Map(antPage.flatMap((t) => t.frames).map((f) => [f.filename, f]));

describe('asset manifest (DR-195)', () => {
  it('every key has a frame in its atlas', () => {
    const missing = Object.entries(ASSETS)
      .filter(([, e]) => !(e.atlas === 'ants' ? antAtlas.has(e.frame) : planned.has(e.frame)))
      .map(([k]) => k);
    expect(missing).toEqual([]);
  });

  it('every source frame is used by at least one key', () => {
    const used = new Set(Object.values(ASSETS).map((e) => e.frame));
    expect(SOURCES.filter((s) => !used.has(s.frame)).map((s) => s.frame)).toEqual([]);
  });

  it('every source file exists', () => {
    expect(SOURCES.filter((s) => !existsSync(join(root, s.src))).map((s) => s.src)).toEqual([]);
  });

  it('code never names a frame or an asset path directly', () => {
    const needles = [
      ...new Set([...SOURCES.map((s) => s.frame), ...Object.values(ATLASES).map((a) => a.path)]),
      ...Object.values(FONTS).map((f) => f.path),
    ];
    const bad: string[] = [];
    for (const f of walk(join(root, 'src'))) {
      const rel = relative(root, f).split('\\').join('/');
      if (rel === 'src/assets/manifest.ts') continue;
      const text = readFileSync(f, 'utf8');
      for (const n of needles)
        if (text.includes(`'${n}'`) || text.includes(`"${n}"`) || text.includes(`\`${n}`))
          bad.push(`${rel}: ${n}`);
    }
    expect(bad).toEqual([]);
  });

  it('ant keys use the DR-195 shape and are final art, not placeholders (R-03)', () => {
    expect(ASSETS['ant.side.blue.idle']?.originY).toBe(1);
    expect(ASSETS['ant.side.blue.idle']?.originX).toBe(0.5);
    expect(ASSETS['ant.side.amber.ko']?.hurtbox).toEqual({
      centreUp: ANT_CAPSULE.centreUp,
      halfSeg: ANT_CAPSULE.halfSeg,
      r: ANT_CAPSULE.radius,
    });
    const antKeys = Object.keys(ASSETS).filter((k) => k.startsWith('ant.') || k === 'dot.avatar');
    // 2 teams x (6 side poses + 4 hero + every clip frame) + 4 faces + the Dot avatar.
    const clips = Object.values(ANT_CLIPS).reduce((n, k) => n + k, 0);
    expect(antKeys.length).toBe(
      2 * (SIDE_POSES.length + HERO_POSES.length + clips) + FACES.length + 1,
    );
    const ph = placeholders();
    expect(ph.filter((k) => antKeys.includes(k))).toEqual([]);
    expect(ph).toContain('terrain.palette');
    // R-03: until the owner approves the art (DR-007b), the release gate lists it.
    expect(ph.includes('ant.art.unapproved')).toBe(!ANT_ART_APPROVED);
    // UI art is final, not placeholder.
    expect(ph.some((k) => k.startsWith('ui.'))).toBe(false);
    // Every ant comes from the 3D atlas (OVR-061), none from the UI atlas.
    for (const k of antKeys) expect(ASSETS[k]?.atlas, k).toBe('ants');
    expect(SOURCES.filter((x) => /ant/.test(x.src.split('/')[1] ?? ''))).toEqual([]);
    expect(SOURCES.filter((x) => x.src.endsWith('.png'))).toEqual([]);
    expect(ASSETS['ant.side.blue.walk']?.frame).not.toBe(ASSETS['ant.side.blue.idle']?.frame);
    expect(ASSETS['ant.side.blue.idle']?.frame).not.toBe(ASSETS['ant.side.amber.idle']?.frame);
  });

  it('art/ants (the R-03 set, kept until D16) matches tools/draw-ants.ts (run node tools/draw-ants.ts)', () => {
    const art = antArt();
    expect(art.size).toBe(2 * (SIDE_POSES.length + HERO_POSES.length) + FACES.length);
    for (const [name, text] of art) {
      expect(readFileSync(join(ANT_ART_DIR, name), 'utf8'), name).toBe(text);
    }
    // Flat art only (CREATIVE §1, DR-003a): no gradients, filters, images or patterns.
    for (const text of art.values()) {
      expect(text).not.toMatch(/<(linearGradient|radialGradient|filter|image|pattern)\b/);
    }
  });

  it('the ant atlas is one page with a frame for every key, at 2 px per logical px, none unused', () => {
    expect(antPage).toHaveLength(ATLASES.ants.resident);
    const page = antPage[0];
    if (!page) throw new Error('no page');
    expect(Math.max(page.size.w, page.size.h)).toBeLessThanOrEqual(ATLAS_PAGE_MAX);
    const file = readFileSync(
      join(root, 'public', ATLASES.ants.path.replace(/[^/]+$/, ''), page.image),
    );
    expect(file.subarray(8, 12).toString()).toBe('WEBP');
    expect(file.length / 1024).toBeLessThan(900);
    expect(antAtlas.get(ASSETS['ant.side.amber.aim']?.frame ?? '')?.sourceSize).toEqual({
      w: ANT_SIDE.w * RASTER,
      h: ANT_SIDE.h * RASTER,
    });
    expect(antAtlas.get(ASSETS['ant.hero.blue.idle']?.frame ?? '')?.sourceSize).toEqual({
      w: ANT_HERO.w * RASTER,
      h: ANT_HERO.h * RASTER,
    });
    const used = new Set(Object.values(ASSETS).map((e) => e.frame));
    expect([...antAtlas.keys()].filter((f) => !used.has(f))).toEqual([]);
    for (const [n, { frame: f }] of antAtlas) {
      expect(f.x + f.w, n).toBeLessThanOrEqual(page.size.w);
      expect(f.y + f.h, n).toBeLessThanOrEqual(page.size.h);
    }
  });
});

describe('atlas pages and area (DR-014, DR-088)', () => {
  it('the shared atlas fits its resident pages, each at most 2048²', () => {
    expect(plan.pages.length).toBeLessThanOrEqual(ATLASES.shared.resident);
    for (const p of plan.pages) {
      expect(p.w).toBeLessThanOrEqual(ATLAS_PAGE_MAX);
      expect(p.h).toBeLessThanOrEqual(ATLAS_PAGE_MAX);
    }
  });

  it('at most 3 atlas pages are resident by plan', () => {
    const resident = Object.values(ATLASES).reduce((n, a) => n + a.resident, 0);
    expect(resident).toBeLessThanOrEqual(MAX_RESIDENT_PAGES);
    expect(MAX_RESIDENT_PAGES).toBe(3);
  });

  it('UI frames stay under 2 MP', () => {
    expect(areaReport(plan).uiMp).toBeLessThanOrEqual(UI_AREA_MAX_MP);
  });

  it('frames never overlap and stay inside their page', () => {
    for (const a of plan.frames) {
      const page = plan.pages[a.page];
      expect(page).toBeDefined();
      if (!page) continue;
      expect(a.x + a.w).toBeLessThanOrEqual(page.w);
      expect(a.y + a.h).toBeLessThanOrEqual(page.h);
    }
    for (let i = 0; i < plan.frames.length; i++) {
      for (let j = i + 1; j < plan.frames.length; j++) {
        const a = plan.frames[i];
        const b = plan.frames[j];
        if (!a || !b || a.page !== b.page) continue;
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap, `${a.frame} / ${b.frame}`).toBe(false);
      }
    }
  });

  it('rasterises to pages of the planned size at 2x', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ants-atlas-'));
    const built = await buildAtlas('shared', dir);
    built.pages.forEach((p, i) => {
      const size = pngSize(readFileSync(join(dir, `${ATLASES.shared.path}-${i}.png`)));
      expect(size).toEqual(p);
    });
    const json = JSON.parse(readFileSync(join(dir, `${ATLASES.shared.path}.json`), 'utf8'));
    const icon = SOURCES.find((s) => s.frame === 'ui/icon-back');
    const entry = json.textures[0].frames.find(
      (f: { filename: string }) => f.filename === 'ui/icon-back',
    );
    expect(entry.frame.w).toBe((icon?.w ?? 0) * RASTER);
  });
});

describe('font bake (DR-081)', () => {
  it('charsets follow theme.json', () => {
    const sets = bakeCharsets();
    expect(sets.F128).toContain('A');
    expect(sets.F128).not.toContain('a');
    expect(sets.F64).toContain('°');
    expect(sets.F64).toContain('∞');
    expect(sets.F56).toContain('·'); // from the locale file
    expect(sets.F56).toContain('…');
  });

  it('bakes every glyph but the known missing ones', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ants-fonts-'));
    const results = await bakeAll(dir);
    for (const r of results) {
      for (const ch of r.missing) expect(KNOWN_MISSING[ch], `${r.key} ${ch}`).toBeDefined();
      expect(existsSync(join(dir, `${FONTS[r.key].path}.xml`))).toBe(true);
      expect(existsSync(join(dir, `${FONTS[r.key].path}-stroke.png`))).toBe(
        FONTS[r.key].stroke > 0,
      );
    }
    expect(results.find((r) => r.key === 'F64')?.missing).toEqual([]);
  });

  it('OVR-005: F64 has a drawn "∞" with a stroke layer, as wide as two loops', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ants-fonts-'));
    await bakeAll(dir);
    const xml = readFileSync(join(dir, `${FONTS.F64.path}.xml`), 'utf8');
    const m =
      /<char id="8734" x="\d+" y="\d+" width="(\d+)" height="(\d+)" xoffset="-?\d+" yoffset="-?\d+" xadvance="(\d+)"/.exec(
        xml,
      );
    expect(m).not.toBeNull();
    const [w, h, adv] = [Number(m?.[1]), Number(m?.[2]), Number(m?.[3])];
    const zero = /<char id="48" [^>]*width="(\d+)" height="(\d+)"[^>]*xadvance="(\d+)"/.exec(xml);
    // Wider than a digit, lower than a digit (x-height), and it advances.
    expect(w).toBeGreaterThan(Number(zero?.[1]));
    expect(h).toBeLessThan(Number(zero?.[2]));
    expect(adv).toBeGreaterThan(Number(zero?.[3]));
    expect(existsSync(join(dir, `${FONTS.F64.path}-stroke.png`))).toBe(true);
  });
});
