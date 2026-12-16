/**
 * QA contact sheet for the Little Adventurer 2.0 ant set (R-09, Gate B).
 *
 *   node tools/ant-proof-sheet.ts [folder]   writes ToUser/checklists/<folder>/qa-sheet.png,
 *                                            hero-preview.png, png/<frame>-<size>.png and
 *                                            svg/<frame>.svg (default folder: ant-v2-gate-b-rev2)
 *
 * Every true-size sample comes from a real raster, made the way the game
 * makes it: tools/build-ui.ts resolves the tokens and resvg rasterises the
 * frame at RASTER x its display size (the atlas frame). The sheet then
 * area-averages that atlas frame down to the display size (Phaser shows the
 * frame at exactly 0.5, which a 2x2 average matches) and to 48 px wide (the
 * smallest size CREATIVE §2 allows). Enlarged copies are nearest-neighbour
 * blow-ups of those small rasters and are labelled as inspection copies.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import {
  ANT_FACE,
  ANT_HERO,
  ANT_SIDE,
  FACES,
  HERO_POSES,
  RASTER,
  SIDE_POSES,
} from '../src/assets/manifest.ts';
import { substituteTokens } from './build-ui.ts';
import { ANT_V2_DIR, antArtV2, resolveAntV2 } from './draw-ants-v2.ts';
import { loadTheme, resolveSemanticColors } from './gen-theme.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
/**
 * Output folder under ToUser/checklists: the first argument, else the current
 * review round. Each round gets its own folder, so committed review evidence
 * (Gate A, Gate B) is never overwritten.
 */
const OUT_ARG = process.argv[1]?.endsWith('ant-proof-sheet.ts') ? process.argv[2] : undefined;
export const REVIEW_DIR = join(root, 'ToUser', 'checklists', OUT_ARG ?? 'ant-v2-gate-b-rev2');
export const SHEET_PATH = join(REVIEW_DIR, 'qa-sheet.png');

export interface Raster {
  w: number;
  h: number;
  /** RGBA, not premultiplied. */
  px: Uint8Array;
}

/** Rasterises SVG text to w x h, as build-ui does for an atlas frame (ant palette, then theme tokens). */
export async function rasterSvg(svg: string, w: number, where: string): Promise<Raster> {
  const { Resvg } = await import('@resvg/resvg-js');
  const img = new Resvg(substituteTokens(resolveAntV2(svg), where), {
    fitTo: { mode: 'width', value: w },
  }).render();
  return { w: img.width, h: img.height, px: new Uint8Array(img.pixels) };
}

/** Area-average downscale (premultiplied, so edges do not darken). */
export function downscale(src: Raster, w: number, h: number): Raster {
  const out = new Uint8Array(w * h * 4);
  const sx = src.w / w;
  const sy = src.h / h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let area = 0;
      const x0 = x * sx;
      const x1 = x0 + sx;
      const y0 = y * sy;
      const y1 = y0 + sy;
      for (let yy = Math.floor(y0); yy < Math.ceil(y1); yy++) {
        const wy = Math.min(y1, yy + 1) - Math.max(y0, yy);
        for (let xx = Math.floor(x0); xx < Math.ceil(x1); xx++) {
          const wx = Math.min(x1, xx + 1) - Math.max(x0, xx);
          const k = wx * wy;
          const i = (yy * src.w + xx) * 4;
          const al = (src.px[i + 3] ?? 0) / 255;
          r += (src.px[i] ?? 0) * al * k;
          g += (src.px[i + 1] ?? 0) * al * k;
          b += (src.px[i + 2] ?? 0) * al * k;
          a += al * k;
          area += k;
        }
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
      }
      out[o + 3] = Math.round((a / area) * 255);
    }
  }
  return { w, h, px: out };
}

/** Bounding box of pixels with alpha above `min`, and the free margin on each side. */
export function alphaBounds(r: Raster, min = 8) {
  let x0 = r.w;
  let y0 = r.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      if ((r.px[(y * r.w + x) * 4 + 3] ?? 0) > min) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  }
  return { x0, y0, x1, y1, left: x0, top: y0, right: r.w - 1 - x1, bottom: r.h - 1 - y1 };
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = (CRC[(c ^ x) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
/** Minimal RGBA PNG encoder. */
export function encodePng(r: Raster): Buffer {
  const raw = Buffer.alloc((r.w * 4 + 1) * r.h);
  for (let y = 0; y < r.h; y++) {
    raw[y * (r.w * 4 + 1)] = 0;
    Buffer.from(r.px.buffer, r.px.byteOffset + y * r.w * 4, r.w * 4).copy(
      raw,
      y * (r.w * 4 + 1) + 1,
    );
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(r.w, 0);
  ihdr.writeUInt32BE(r.h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array(0)),
  ]);
}

const uri = (r: Raster) => `data:image/png;base64,${encodePng(r).toString('base64')}`;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

interface Sample {
  name: string;
  label: string;
  atlas: Raster;
  display: Raster;
  small: Raster;
}

type Size = { w: number; h: number };

async function sample(name: string, label: string, svg: string, size: Size): Promise<Sample> {
  const atlas = await rasterSvg(svg, size.w * RASTER, label);
  const display = downscale(atlas, size.w, size.h);
  const small = downscale(atlas, 48, Math.round((48 * size.h) / size.w));
  return { name, label, atlas, display, small };
}

const sizeOf = (name: string): Size =>
  name.startsWith('hero') ? ANT_HERO : name.startsWith('face') ? ANT_FACE : ANT_SIDE;

/** Draws SVG markup (the sheet) to a PNG file. */
async function writeSheet(path: string, w: number, h: number, body: string): Promise<void> {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<rect width="${w}" height="${h}" fill="#FFFFFF"/>${body}</svg>`;
  const { Resvg } = await import('@resvg/resvg-js');
  const png = new Resvg(svg, {
    fitTo: { mode: 'original' },
    font: { loadSystemFonts: true, defaultFontFamily: 'DejaVu Sans' },
  })
    .render()
    .asPng();
  writeFileSync(path, png);
}

/** A small drawing kit over one list of SVG parts. */
function canvas(hex: (t: string) => string) {
  const out: string[] = [];
  return {
    out,
    text(x: number, y: number, s: string, size = 13, weight = 400, fill = hex('ink')) {
      out.push(
        `<text x="${x}" y="${y}" font-family="DejaVu Sans, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(s)}</text>`,
      );
    },
    img(x: number, y: number, r: Raster, scale = 1) {
      out.push(
        `<image x="${x}" y="${y}" width="${r.w * scale}" height="${r.h * scale}" href="${uri(r)}"${scale > 1 ? ' image-rendering="optimizeSpeed"' : ''}/>`,
      );
    },
    rect(x: number, y: number, w: number, h: number, fill: string, extra = '') {
      out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${extra}/>`);
    },
  };
}

async function main(): Promise<void> {
  const art = antArtV2();
  for (const [name, text] of art) {
    if (readFileSync(join(ANT_V2_DIR, name), 'utf8') !== text) {
      throw new Error(`art/ants-v2/${name} is stale: run node tools/draw-ants-v2.ts first`);
    }
  }
  const colors = resolveSemanticColors(loadTheme());
  const hex = (t: string) => colors[t]?.hex ?? '#ff00ff';
  // Light, mid and dark grounds from the game palette (the biome terrain palette is still a placeholder).
  const grounds = [
    { name: 'light · panel', c: hex('panel') },
    { name: 'mid · move-fill', c: hex('move-fill') },
    { name: 'mid · acorn', c: hex('acorn') },
    { name: 'dark · ink', c: hex('ink') },
  ];

  const S = new Map<string, Sample>();
  for (const [name, svg] of art) {
    const base = name.replace('.svg', '');
    S.set(base, await sample(base, base, svg, sizeOf(name)));
  }
  const get = (n: string): Sample => {
    const s = S.get(n);
    if (!s) throw new Error(`no frame ${n}`);
    return s;
  };
  const live = await sample(
    'live-side-idle-blue',
    'LIVE side idle (today)',
    readFileSync(join(root, 'art', 'ants', 'side-idle-blue.svg'), 'utf8'),
    ANT_SIDE,
  );

  // The rendered PNG of every frame: the atlas frame (RASTER x), the display size and 48 px wide.
  mkdirSync(join(REVIEW_DIR, 'png'), { recursive: true });
  for (const s of S.values()) {
    const size = sizeOf(s.name);
    writeFileSync(
      join(REVIEW_DIR, 'png', `${s.name}-atlas-${s.atlas.w}x${s.atlas.h}.png`),
      encodePng(s.atlas),
    );
    writeFileSync(
      join(REVIEW_DIR, 'png', `${s.name}-${size.w}x${size.h}.png`),
      encodePng(s.display),
    );
    writeFileSync(join(REVIEW_DIR, 'png', `${s.name}-48x${s.small.h}.png`), encodePng(s.small));
  }
  // Colour-resolved copies for viewing outside the game; the editable source keeps var(--token).
  mkdirSync(join(REVIEW_DIR, 'svg'), { recursive: true });
  for (const [name, text] of art) {
    const title = `<title>ANTS! Little Adventurer 2.0 ant, ${name.replace('.svg', '')} (Gate B, not approved)</title>`;
    const viewable = substituteTokens(resolveAntV2(text), name).replace(
      /(<svg\b[^>]*>)/,
      `$1${title}`,
    );
    writeFileSync(join(REVIEW_DIR, 'svg', name), viewable);
  }

  const teams = ['blue', 'amber'] as const;
  const W = 1340;
  const c = canvas(hex);
  let y = 34;
  c.text(
    20,
    y,
    'ANTS! Little Adventurer 2.0 · the complete set (24 frames), Gate B revision 2 · NOT APPROVED (ANT_ART_APPROVED = false)',
    20,
    700,
  );
  y += 20;
  c.text(
    20,
    y,
    'Generated by tools/ant-proof-sheet.ts from art/ants-v2 (tools/draw-ants-v2.ts). Sections 1, 2, 3 and 4 are 1:1 pixels: view this PNG at 100% zoom.',
    12,
  );
  y += 30;

  // 1. Side poses at true size, both teams, on four grounds: 88x63 and 48 px.
  c.text(
    20,
    y,
    '1 · SIDE POSES, TRUE SIZE: Blue 88x63 · Amber 88x63 · Blue 48 px · Amber 48 px, on light / mid / acorn / dark',
    15,
    700,
  );
  y += 14;
  const labelW = 70;
  const cellW = 312;
  const rowH = 70;
  const sideRows = [...SIDE_POSES.map((p) => p as string), 'live'];
  for (const [gi, gr] of grounds.entries()) {
    const gx = 20 + labelW + gi * cellW;
    c.rect(gx, y, cellW - 8, sideRows.length * rowH + 8, gr.c);
    c.text(gx + 4, y + sideRows.length * rowH + 24, gr.name, 11);
    for (const [ri, pose] of sideRows.entries()) {
      const yy = y + 6 + ri * rowH;
      if (pose === 'live') {
        c.img(gx + 6, yy, live.display);
        c.img(gx + 196, yy + 63 - live.small.h, live.small);
        continue;
      }
      for (const [ti, team] of teams.entries()) {
        const s = get(`side-${pose}-${team}`);
        c.img(gx + 6 + ti * 92, yy, s.display);
        c.img(gx + 196 + ti * 52, yy + 63 - s.small.h, s.small);
      }
    }
  }
  for (const [ri, pose] of sideRows.entries()) {
    c.text(
      20,
      y + 42 + ri * rowH,
      pose === 'live' ? 'LIVE idle' : pose,
      13,
      pose === 'live' ? 400 : 700,
    );
  }
  y += sideRows.length * rowH + 44;

  // 2. Hero poses at true size, both teams, on four grounds.
  c.text(
    20,
    y,
    '2 · HERO POSES, TRUE SIZE 128x160: idle · cocky · win · lose, Blue then Amber, on each ground',
    15,
    700,
  );
  y += 14;
  const heroNames = teams.flatMap((t) => HERO_POSES.map((p) => `hero-${p}-${t}`));
  for (const gr of grounds) {
    c.rect(20, y, heroNames.length * 136 + 8, 168, gr.c);
    for (const [i, n] of heroNames.entries()) c.img(26 + i * 136, y + 4, get(n).display);
    c.text(heroNames.length * 136 + 36, y + 90, gr.name, 11);
    y += 172;
  }
  for (const [i, n] of heroNames.entries()) {
    c.text(26 + i * 136, y + 12, n.replace('hero-', ''), 11, 700);
  }
  y += 34;

  // 3. Hero and face tiles at 48 px, and the face tiles at their 64x64 true size.
  c.text(
    20,
    y,
    '3 · SMALL SIZES: every hero pose at 48 px wide; face tiles at 64x64 (true size) and 48 px; on light and dark',
    15,
    700,
  );
  y += 14;
  const faceNames = FACES.map((f) => `face-${f}`);
  for (const gr of [grounds[0], grounds[3]]) {
    if (!gr) continue;
    c.rect(20, y, W - 40, 78, gr.c);
    let x = 28;
    for (const n of heroNames) {
      c.img(x, y + 9, get(n).small);
      x += 56;
    }
    x += 16;
    for (const n of faceNames) {
      c.img(x, y + 7, get(n).display);
      c.img(x + 70, y + 23, get(n).small);
      x += 130;
    }
    y += 82;
  }
  c.text(28, y + 12, 'heroes 48 px: Blue idle, cocky, win, lose, then Amber', 11);
  c.text(28 + heroNames.length * 56 + 16, y + 12, `faces: ${FACES.join(', ')} (64x64 + 48)`, 11);
  y += 34;

  // 4. The walk cycle: the game swaps idle and walk every 8 px walked; the body must not jump.
  c.text(
    20,
    y,
    '4 · WALK CYCLE at true size: idle / walk / idle / walk (the game swaps them every 8 px); only legs and arms move',
    15,
    700,
  );
  y += 14;
  c.rect(20, y, W - 40, 80, grounds[0]?.c ?? '#fff');
  for (const [ti, team] of teams.entries()) {
    for (let i = 0; i < 4; i++) {
      c.img(
        28 + ti * 420 + i * 96,
        y + 8,
        get(`side-${i % 2 === 0 ? 'idle' : 'walk'}-${team}`).display,
      );
    }
  }
  y += 104;

  // 5. Enlarged inspection copies (nearest neighbour) of the 48 px side frames.
  c.text(
    20,
    y,
    '5 · ENLARGED INSPECTION ONLY (nearest-neighbour x3 of the 48 px raster): not the true size',
    15,
    700,
  );
  y += 12;
  let x = 20;
  for (const pose of SIDE_POSES) {
    const s = get(`side-${pose}-blue`);
    c.rect(x, y, 48 * 3, s.small.h * 3, hex('panel'));
    c.img(x, y, s.small, 3);
    c.text(x, y + s.small.h * 3 + 14, pose, 11);
    x += 48 * 3 + 12;
  }
  y += 34 * 3 + 34;

  // 6. Bounds at atlas resolution: frame, opaque box and the foot line.
  c.text(
    20,
    y,
    '6 · BOUNDS at atlas resolution (RASTER x display): grey = frame, teal = opaque box, raspberry = frame bottom (foot line)',
    15,
    700,
  );
  y += 12;
  const report: string[] = [];
  const boundsRow = (names: string[], scaleOf: (n: string) => number) => {
    let bx = 20;
    let rowH2 = 0;
    for (const n of names) {
      const s = get(n);
      const scale = scaleOf(n);
      const b = alphaBounds(s.atlas);
      const w = s.atlas.w * scale;
      const h = s.atlas.h * scale;
      c.rect(bx, y, w, h, hex('panel'), ' stroke="#999" stroke-dasharray="4 3"');
      c.img(bx, y, s.atlas, scale);
      c.rect(
        bx + b.x0 * scale,
        y + b.y0 * scale,
        (b.x1 - b.x0 + 1) * scale,
        (b.y1 - b.y0 + 1) * scale,
        'none',
        ` stroke="${hex('info')}" stroke-width="1"`,
      );
      c.out.push(
        `<line x1="${bx}" x2="${bx + w}" y1="${y + h - 0.5}" y2="${y + h - 0.5}" stroke="${hex('action')}"/>`,
      );
      c.text(
        bx,
        y + h + 14,
        `${n.replace(/-(blue|amber)$/, '')} L${b.left} T${b.top} R${b.right} B${b.bottom}`,
        10,
      );
      report.push(
        `${n}: ${s.atlas.w}x${s.atlas.h}, free px L${b.left} T${b.top} R${b.right} B${b.bottom}`,
      );
      bx += w + 12;
      rowH2 = Math.max(rowH2, h);
    }
    y += rowH2 + 30;
  };
  boundsRow(
    SIDE_POSES.map((p) => `side-${p}-blue`),
    () => 1,
  );
  boundsRow([...HERO_POSES.map((p) => `hero-${p}-blue`), ...faceNames], (n) =>
    n.startsWith('hero') ? 0.5 : 1,
  );
  c.text(
    20,
    y,
    'Heroes in this row are drawn at half the atlas size, faces at full size; the numbers are atlas pixels. Amber frames have the same bounds (tested).',
    12,
  );
  y += 18;
  c.text(
    20,
    y,
    'B0 = the feet touch the frame bottom (the sim puts the ant origin on the feet line, DR-027). Hop and flip are in the air, so B > 0. L/T/R > 0 = nothing clipped.',
    12,
  );
  y += 24;
  for (const n of [...S.keys()].filter((k) => k.endsWith('-amber'))) {
    const b = alphaBounds(get(n).atlas);
    report.push(`${n}: free px L${b.left} T${b.top} R${b.right} B${b.bottom}`);
  }

  await writeSheet(SHEET_PATH, W, y, c.out.join(''));
  console.log(`ant v2 QA sheet: ${SHEET_PATH} (${W}x${y})`);

  // The hero preview: every hero pose at true size on light and dark, then the
  // four Blue poses drawn large from the SVG (sharp, labelled as not true size).
  const h = canvas(hex);
  h.text(
    20,
    28,
    'Hero poses · Gate B · not approved · true size 128x160 (1:1), then large',
    16,
    700,
  );
  let hy = 42;
  for (const gr of [grounds[0], grounds[3]]) {
    if (!gr) continue;
    h.rect(20, hy, heroNames.length * 136 + 8, 168, gr.c);
    for (const [i, n] of heroNames.entries()) h.img(26 + i * 136, hy + 4, get(n).display);
    hy += 172;
  }
  for (const [i, n] of heroNames.entries())
    h.text(26 + i * 136, hy + 12, n.replace('hero-', ''), 11, 700);
  hy += 30;
  let hx = 20;
  for (const p of HERO_POSES) {
    const big = await rasterSvg(art.get(`hero-${p}-blue.svg`) ?? '', 120 * 2.2, `hero ${p} big`);
    h.rect(hx, hy, big.w, big.h, hex('panel'));
    h.img(hx, hy, big);
    hx += big.w + 12;
  }
  hy += Math.round(150 * 2.2) + 20;
  h.text(20, hy, 'Large previews: the SVG drawn at 2.2x the art frame (not the true size).', 12);
  hy += 16;
  await writeSheet(
    join(REVIEW_DIR, 'hero-preview.png'),
    Math.max(hx, heroNames.length * 136 + 40),
    hy,
    h.out.join(''),
  );
  for (const l of report) console.log(`  ${l}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
}
