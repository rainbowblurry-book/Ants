/**
 * Level contact sheet (DR-025, PLAN §8: "a contact sheet per biome supports
 * review").
 *
 *   node tools/contact-sheet.ts [out.png] [--biomes 2,3]   (npm run levels:sheet)
 *
 * Draws every catalog level from its checked-in mask: each material in its
 * placeholder terrain palette fill (no surface band or outline),
 * the DR-120 HUD hit rects at W 960 (both hands) as dark outlines, and each
 * spawn as a marker in its team colour (a taller one for a boss) with the
 * hurtbox-sized box above the feet. Two columns at half size, in catalog order
 * (Level 0 practice, preview, then L1 on). `--biomes` keeps only the campaign
 * levels of those biomes (one sheet per biome batch, DR-197). Writes to
 * `contact-sheets/` (gitignored) unless a path is given.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { TERRAIN_PALETTE_PLACEHOLDER } from '../src/assets/manifest.ts';
import { hudLayout } from '../src/hud/layout.ts';
import { groundY, levelGrid } from '../src/levels/match.ts';
import { color } from '../src/ui/theme.ts';
import { loadAllLevels, ROOT } from './levelFiles.ts';

const SCALE = 2;
const COLS = 2;
const PAD = 8;

function crcTable(): Uint32Array {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
}
const CRC = crcTable();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = (CRC[(c ^ (buf[i] as number)) & 255] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  Buffer.from(data).copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** A minimal RGB PNG encoder (filter 0 rows, zlib). */
export function encodePng(w: number, h: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    Buffer.from(rgb.subarray(y * w * 3, (y + 1) * w * 3)).copy(raw, y * (w * 3 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array(0)),
  ]);
}

export function renderSheet(biomes: readonly number[] | null = null): {
  w: number;
  h: number;
  rgb: Uint8Array;
} {
  const levels = loadAllLevels().filter(
    (l) => biomes === null || (l.file.id > 0 && biomes.includes(l.file.biome)),
  );
  const tw = 960 / SCALE;
  const th = 540 / SCALE;
  const rows = Math.ceil(levels.length / COLS);
  const W = COLS * tw + (COLS + 1) * PAD;
  const H = rows * th + (rows + 1) * PAD;
  const rgb = new Uint8Array(W * H * 3);
  const put = (x: number, y: number, c: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    rgb[i] = (c >> 16) & 255;
    rgb[i + 1] = (c >> 8) & 255;
    rgb[i + 2] = c & 255;
  };
  for (let i = 0; i < W * H; i++) put(i % W, Math.floor(i / W), color.ink);
  const hud = (['right', 'left'] as const).flatMap((hand) => {
    const l = hudLayout({ top: 16, right: 16, bottom: 16, left: 16 }, hand, { weapons: 6 });
    return l.controls.map((id) => l.rects[id]).filter((r) => r !== undefined);
  });
  levels.forEach((level, n) => {
    const ox = PAD + (n % COLS) * (tw + PAD);
    const oy = PAD + Math.floor(n / COLS) * (th + PAD);
    const grid = levelGrid(level);
    const pal = TERRAIN_PALETTE_PLACEHOLDER;
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const m = grid.materialAt(x * SCALE, y * SCALE);
        put(ox + x, oy + y, pal.fill[m] ?? pal.sky);
      }
    }
    for (const r of hud) {
      for (let x = r.x; x <= r.x + r.w; x += SCALE) {
        put(ox + Math.floor(x / SCALE), oy + Math.floor(r.y / SCALE), color.ink);
        put(ox + Math.floor(x / SCALE), oy + Math.floor((r.y + r.h) / SCALE), color.ink);
      }
      for (let y = r.y; y <= r.y + r.h; y += SCALE) {
        put(ox + Math.floor(r.x / SCALE), oy + Math.floor(y / SCALE), color.ink);
        put(ox + Math.floor((r.x + r.w) / SCALE), oy + Math.floor(y / SCALE), color.ink);
      }
    }
    for (const s of level.file.spawns) {
      const fy = groundY(grid, s.x);
      const c = s.team === 0 ? color['team-a'] : color['team-b'];
      const hgt = s.boss ? 50 : 32;
      for (let y = fy - hgt; y < fy; y++)
        for (let x = s.x - 14; x <= s.x + 14; x++)
          put(ox + Math.floor(x / SCALE), oy + Math.floor(y / SCALE), c);
    }
  });
  return { w: W, h: H, rgb };
}

function main(): void {
  const args = process.argv.slice(2);
  const at = args.indexOf('--biomes');
  const biomes = at >= 0 ? (args[at + 1] ?? '').split(',').map(Number) : null;
  const rest = args.filter((_, i) => at < 0 || (i !== at && i !== at + 1));
  const name = biomes ? `biomes-${biomes.join('-')}.png` : 'levels.png';
  const out = rest[0] ?? join(ROOT, 'contact-sheets', name);
  const { w, h, rgb } = renderSheet(biomes);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, encodePng(w, h, rgb));
  console.log(`contact sheet: ${out} (${w}x${h})`);
}

main();
