/**
 * QA contact sheet for the Little Adventurer 2.0 Gate A proof (R-09).
 *
 *   node tools/ant-proof-sheet.ts   writes ToUser/checklists/ant-v2-gate-a/qa-sheet.png,
 *                                   ToUser/checklists/ant-v2-gate-a/hero-preview.png and
 *                                   ToUser/checklists/ant-v2-gate-a/png/<frame>-<size>.png
 *
 * Every true-size sample comes from a real raster, made the way the game
 * makes it: tools/build-ui.ts resolves the tokens and resvg rasterises the
 * frame at RASTER x its display size (the atlas frame). The sheet then
 * area-averages that atlas frame down to the display size (Phaser shows the
 * frame at exactly 0.5, which a 2x2 average matches) and to 48 px wide (the
 * smallest size CREATIVE §2 allows). Enlarged copies are nearest-neighbour
 * blow-ups of those small rasters and are labelled as inspection copies.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { ANT_HERO, ANT_SIDE, RASTER } from '../src/assets/manifest.ts';
import { substituteTokens } from './build-ui.ts';
import { ANT_V2_DIR, antArtV2, resolveAntV2 } from './draw-ants-v2.ts';
import { loadTheme, resolveSemanticColors } from './gen-theme.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
export const REVIEW_DIR = join(root, 'ToUser', 'checklists', 'ant-v2-gate-a');
/** Written next to the other review renders, so the committed revision-1 sheet is never overwritten. */
export const SHEET_PATH = join(REVIEW_DIR, 'qa-sheet.png');
/** The published revision-2 renders (commit 5393d32), shown beside the current ones when present. */
const PREVIOUS_PNG = join(root, 'ToUser', 'checklists', 'ant-v2-gate-a-review', 'png');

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
  label: string;
  atlas: Raster;
  display: Raster;
  small: Raster;
}

async function sample(label: string, svg: string, size: { w: number; h: number }): Promise<Sample> {
  const atlas = await rasterSvg(svg, size.w * RASTER, label);
  const display = downscale(atlas, size.w, size.h);
  const small = downscale(atlas, 48, Math.round((48 * size.h) / size.w));
  return { label, atlas, display, small };
}

/**
 * The hero on its own: true size 128 x 160 on each ground, then a large
 * vector render (x3 of the art frame, drawn sharp from the SVG, not blown up).
 */
async function heroPreview(
  hero: Sample,
  hex: (t: string) => string,
  grounds: { name: string; c: string }[],
): Promise<void> {
  const big = await rasterSvg(antArtV2().get('hero-idle-blue.svg') ?? '', 120 * 3, 'hero big');
  const cell = 148;
  const W = 24 + grounds.length * cell + 24 + big.w + 24;
  const H = 40 + Math.max(160 + 40, big.h) + 40;
  const parts: string[] = [];
  const label = (x: number, y: number, t: string, size = 12, weight = 400) =>
    `<text x="${x}" y="${y}" font-family="DejaVu Sans, sans-serif" font-size="${size}" font-weight="${weight}" fill="${hex('ink')}">${esc(t)}</text>`;
  parts.push(label(24, 26, 'Blue hero idle · Gate A proof · not approved', 16, 700));
  for (const [i, gr] of grounds.entries()) {
    const x = 24 + i * cell;
    parts.push(`<rect x="${x}" y="40" width="${cell - 8}" height="176" fill="${gr.c}"/>`);
    parts.push(`<image x="${x + 6}" y="48" width="128" height="160" href="${uri(hero.display)}"/>`);
    parts.push(label(x, 232, gr.name, 11));
  }
  parts.push(label(24, 252, 'True size 128 x 160 (1:1 pixels).', 12));
  const bx = 24 + grounds.length * cell + 24;
  parts.push(`<rect x="${bx}" y="40" width="${big.w}" height="${big.h}" fill="${hex('panel')}"/>`);
  parts.push(`<image x="${bx}" y="40" width="${big.w}" height="${big.h}" href="${uri(big)}"/>`);
  parts.push(
    label(
      bx,
      40 + big.h + 18,
      'Large preview: the SVG drawn at 3x the art frame (not the true size).',
      12,
    ),
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#FFFFFF"/>${parts.join('')}</svg>`;
  const { Resvg } = await import('@resvg/resvg-js');
  writeFileSync(
    join(REVIEW_DIR, 'hero-preview.png'),
    new Resvg(svg, {
      fitTo: { mode: 'original' },
      font: { loadSystemFonts: true, defaultFontFamily: 'DejaVu Sans' },
    })
      .render()
      .asPng(),
  );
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
  const side = [
    await sample('Blue side idle', art.get('side-idle-blue.svg') ?? '', ANT_SIDE),
    await sample('Amber side idle', art.get('side-idle-amber.svg') ?? '', ANT_SIDE),
    await sample('Blue side aim', art.get('side-aim-blue.svg') ?? '', ANT_SIDE),
  ];
  const hero = await sample('Blue hero idle', art.get('hero-idle-blue.svg') ?? '', ANT_HERO);
  const live = await sample(
    'LIVE art today (side idle)',
    readFileSync(join(root, 'art', 'ants', 'side-idle-blue.svg'), 'utf8'),
    ANT_SIDE,
  );

  // The rendered PNG of every proof: the atlas frame (RASTER x), the display size and 48 px wide.
  mkdirSync(join(REVIEW_DIR, 'png'), { recursive: true });
  const named: [string, Sample, { w: number; h: number }][] = [
    ['side-idle-blue', side[0] as Sample, ANT_SIDE],
    ['side-idle-amber', side[1] as Sample, ANT_SIDE],
    ['side-aim-blue', side[2] as Sample, ANT_SIDE],
    ['hero-idle-blue', hero, ANT_HERO],
  ];
  for (const [n, s, size] of named) {
    writeFileSync(
      join(REVIEW_DIR, 'png', `${n}-atlas-${s.atlas.w}x${s.atlas.h}.png`),
      encodePng(s.atlas),
    );
    writeFileSync(join(REVIEW_DIR, 'png', `${n}-${size.w}x${size.h}.png`), encodePng(s.display));
    writeFileSync(join(REVIEW_DIR, 'png', `${n}-48x${s.small.h}.png`), encodePng(s.small));
  }
  // Colour-resolved copies for viewing outside the game; the editable source keeps var(--token).
  mkdirSync(join(REVIEW_DIR, 'svg'), { recursive: true });
  for (const [name, text] of art) {
    const title = `<title>ANTS! Little Adventurer 2.0 ant, ${name.replace('.svg', '')} (Gate A proof)</title>`;
    const viewable = substituteTokens(resolveAntV2(text), name).replace(
      /(<svg\b[^>]*>)/,
      `$1${title}`,
    );
    writeFileSync(join(REVIEW_DIR, 'svg', name), viewable);
  }
  await heroPreview(hero, hex, grounds);

  const W = 1280;
  const out: string[] = [];
  const text = (x: number, y: number, s: string, size = 13, weight = 400, fill = hex('ink')) => {
    out.push(
      `<text x="${x}" y="${y}" font-family="DejaVu Sans, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(s)}</text>`,
    );
  };
  const img = (x: number, y: number, r: Raster, scale = 1) => {
    out.push(
      `<image x="${x}" y="${y}" width="${r.w * scale}" height="${r.h * scale}" href="${uri(r)}"${scale > 1 ? ' image-rendering="optimizeSpeed"' : ''}/>`,
    );
  };
  let y = 34;
  text(
    20,
    y,
    'ANTS! Little Adventurer 2.0 · Gate A proof, revision 3 · NOT APPROVED (ANT_ART_APPROVED = false)',
    20,
    700,
  );
  y += 20;
  text(
    20,
    y,
    'Generated by tools/ant-proof-sheet.ts from art/ants-v2 (tools/draw-ants-v2.ts). True-size rows are 1:1 pixels: view this PNG at 100% zoom.',
    12,
  );
  y += 30;

  // 1. True size on grounds: 88x63 and 48 px for each side frame, plus the live art for comparison.
  text(
    20,
    y,
    '1 · TRUE SIZE in game: 88 x 63 (the in-game side size) and 48 px wide (smallest allowed), on light / mid / dark',
    15,
    700,
  );
  y += 14;
  const rows = [...side, live];
  const cellW = 268;
  for (const [gi, gr] of grounds.entries()) {
    const gx = 20 + gi * cellW;
    out.push(
      `<rect x="${gx}" y="${y}" width="${cellW - 10}" height="${rows.length * 74 + 10}" fill="${gr.c}"/>`,
    );
    text(gx + 6, y + rows.length * 74 + 26, gr.name, 11);
    rows.forEach((s, i) => {
      img(gx + 10, y + 8 + i * 74, s.display);
      img(gx + 120, y + 8 + i * 74 + (63 - s.small.h), s.small);
    });
  }
  for (const [i, s] of rows.entries()) {
    text(20 + 4 * cellW, y + 44 + i * 74, s.label, 12, s === live ? 400 : 700);
  }
  y += rows.length * 74 + 46;

  // 2. Hero at 128x160 on the same grounds.
  text(20, y, '2 · TRUE SIZE hero: 128 x 160 (Results screen size), and 48 px wide', 15, 700);
  y += 14;
  for (const [gi, gr] of grounds.entries()) {
    const gx = 20 + gi * cellW;
    out.push(`<rect x="${gx}" y="${y}" width="${cellW - 10}" height="176" fill="${gr.c}"/>`);
    img(gx + 10, y + 8, hero.display);
    img(gx + 160, y + 8 + 160 - hero.small.h, hero.small);
  }
  y += 200;

  // 3. Enlarged inspection copies of the small rasters (nearest neighbour).
  text(
    20,
    y,
    '3 · ENLARGED INSPECTION ONLY (nearest-neighbour x4 of the 48 px raster, x2 of 88 x 63): not the true size',
    15,
    700,
  );
  y += 12;
  let x = 20;
  for (const s of side) {
    out.push(
      `<rect x="${x}" y="${y}" width="${48 * 4}" height="${s.small.h * 4}" fill="${hex('panel')}"/>`,
    );
    img(x, y, s.small, 4);
    x += 48 * 4 + 12;
  }
  out.push(`<rect x="${x}" y="${y}" width="${88 * 2}" height="${63 * 2}" fill="${hex('panel')}"/>`);
  img(x, y, side[0]?.display ?? live.display, 2);
  y += Math.max(side[0]?.small.h ?? 0, 0) * 4 + 26;

  // 4. Bounds: the atlas frame (RASTER x display) with its outline, opaque box and foot line.
  text(
    20,
    y,
    '4 · BOUNDS at atlas resolution (RASTER x display): grey = frame, teal = opaque box, raspberry = frame bottom (foot line)',
    15,
    700,
  );
  y += 12;
  x = 20;
  const report: string[] = [];
  for (const s of [...side, hero]) {
    const b = alphaBounds(s.atlas);
    out.push(
      `<rect x="${x}" y="${y}" width="${s.atlas.w}" height="${s.atlas.h}" fill="${hex('panel')}" stroke="#999" stroke-dasharray="4 3"/>`,
    );
    img(x, y, s.atlas);
    out.push(
      `<rect x="${x + b.x0}" y="${y + b.y0}" width="${b.x1 - b.x0 + 1}" height="${b.y1 - b.y0 + 1}" fill="none" stroke="${hex('info')}" stroke-width="1"/>`,
    );
    out.push(
      `<line x1="${x}" x2="${x + s.atlas.w}" y1="${y + s.atlas.h - 0.5}" y2="${y + s.atlas.h - 0.5}" stroke="${hex('action')}"/>`,
    );
    const line = `${s.label}: ${s.atlas.w}x${s.atlas.h}, free px L${b.left} T${b.top} R${b.right} B${b.bottom}`;
    report.push(line);
    text(x, y + s.atlas.h + 16, `L${b.left} T${b.top} R${b.right} B${b.bottom}`, 11);
    x += s.atlas.w + 16;
  }
  y += hero.atlas.h + 36;
  text(
    20,
    y,
    'B0 = the feet touch the frame bottom (the sim puts the ant origin on the feet line, DR-027). L/T/R > 0 = nothing clipped.',
    12,
  );
  y += 24;

  // 5. Before / after: the published revision-2 PNGs (embedded unchanged) beside this revision, true size.
  const prevNames = ['side-idle-blue', 'side-idle-amber', 'side-aim-blue'];
  if (prevNames.every((n) => existsSync(join(PREVIOUS_PNG, `${n}-48x34.png`)))) {
    text(
      20,
      y,
      '5 · REVISION 2 (published 5393d32) vs REVISION 3 (this sheet), true size: 88 x 63 and 48 px',
      15,
      700,
    );
    y += 14;
    const filePng = (f: string) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
    const cmp = [grounds[3], grounds[2], grounds[0]].filter((gr) => gr !== undefined);
    const colW = 150;
    for (const [gi, gr] of cmp.entries()) {
      for (const [vi, label] of ['rev 2', 'rev 3'].entries()) {
        const gx = 20 + (gi * 2 + vi) * colW;
        out.push(
          `<rect x="${gx}" y="${y}" width="${colW - 6}" height="${prevNames.length * 72 + 8}" fill="${gr.c}"/>`,
        );
        for (const [ni, n] of prevNames.entries()) {
          const cur = side[ni];
          if (!cur) continue;
          const yy = y + 6 + ni * 72;
          if (vi === 0) {
            out.push(
              `<image x="${gx + 4}" y="${yy}" width="88" height="63" href="${filePng(join(PREVIOUS_PNG, `${n}-88x63.png`))}"/>`,
            );
            out.push(
              `<image x="${gx + 96}" y="${yy + 29}" width="48" height="34" href="${filePng(join(PREVIOUS_PNG, `${n}-48x34.png`))}"/>`,
            );
          } else {
            img(gx + 4, yy, cur.display);
            img(gx + 96, yy + 29, cur.small);
          }
        }
        text(
          gx + 4,
          y + prevNames.length * 72 + 24,
          `${label} · ${gr.name}`,
          11,
          vi === 1 ? 700 : 400,
        );
      }
    }
    y += prevNames.length * 72 + 44;
    text(
      20,
      y,
      'Rev 3: arms up at chest height, legs spread, thinner limb outline, thin ant2-rim cream edge; hero arm akimbo above the gaster.',
      12,
    );
    y += 24;
  }

  const H = y;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<rect width="${W}" height="${H}" fill="#FFFFFF"/>${out.join('')}</svg>`;
  const { Resvg } = await import('@resvg/resvg-js');
  const png = new Resvg(svg, {
    fitTo: { mode: 'original' },
    font: { loadSystemFonts: true, defaultFontFamily: 'DejaVu Sans' },
  })
    .render()
    .asPng();
  writeFileSync(SHEET_PATH, png);
  console.log(`ant v2 QA sheet: ${SHEET_PATH} (${W}x${H})`);
  for (const l of report) console.log(`  ${l}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
}
