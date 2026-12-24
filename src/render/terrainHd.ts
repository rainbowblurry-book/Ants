/**
 * The ground of a biome with 3D art (OVR-059). Pure, so node tests can check it.
 *
 * The sim's mask stays one cell per logical px. The picture is painted at `k` px per logical px
 * (2 on most screens), from Blender textures:
 * - The edge comes from the blurred mask S (terrainPixels), read between cells, so it is a smooth
 *   anti-aliased line at any zoom, with a thin ink line inside it.
 * - A second, wider blur is the ground's relief: edges that face the light (top left) are lit and
 *   the others shaded, so hills, stumps and craters look round.
 * - Turf hangs over the edge of the FIRST surface only (DR-021: it never regrows). Every turf pixel
 *   belongs to the surface cell it grows from, and goes when a blast takes that cell.
 */
import { isSolidMaterial, Material, type Rect, type TerrainGrid } from '../sim/terrain';
import { blurSolid, clampRect } from './terrainPixels';

/** A picture as RGBA32 pixels (little-endian, 0xAABBGGRR). */
export interface Pixels {
  w: number;
  h: number;
  px: Uint32Array;
}

export interface GroundArt {
  /** Repeating textures by material; one that is missing is the soil tinted with its flat colour. */
  tiles: Partial<Record<number, Pixels>> & { [Material.SOIL]: Pixels };
  /** The grass edge: repeats sideways, with the ground line TURF_LINE px below its top. */
  turf: Pixels;
  /** 0xRRGGBB per material id, for a material with no texture. */
  flat: readonly (number | null)[];
  ink: number;
}

/** Texture px per logical px, for every ground texture. */
export const TEX_K = 2;
/** The turf picture's ground line, in texture px from its top. */
export const TURF_LINE = 32;
/** A texture's average brightness when it tints a flat colour. */
const SOIL_MEAN = 118;
/** The relief blur: radius in half-resolution px, two passes. */
const RELIEF_R = 4;
/** The light comes from the top left, as in the renders. */
const LIGHT = { x: -0.5, y: -0.87 };
/** How far a change of the mask can change the picture, in logical px. */
export const HD_REACH = { side: RELIEF_R * 4 + 2, up: 16, down: 34 } as const;

export interface GroundBake {
  k: number;
  w: number;
  h: number;
  /** The ground's colour at every px, also under air: Mound Plop can fill it later. */
  base: Uint32Array;
  /** Turf colour and alpha at every px. */
  turf: Uint32Array;
  /** The surface cell (y) that the turf at a cell grows from, or −1. */
  root: Int16Array;
  /** Where a hole shows earth behind it: 1 = only a shadow at its rim, up to 255 = a dark back wall. */
  dug: Uint8Array;
  /** Puddles, 0xRRGGBB. */
  water: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : Math.min(v, 1));

/** The share of each cell's solid neighbourhood that is material `m`: 0 to 1, over the whole grid. */
function share(grid: TerrainGrid, m: number): Float32Array | null {
  const { w, h, cells } = grid;
  if (!cells.includes(m)) return null;
  const a = new Float32Array(w * h);
  const b = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let hit = 0;
      let all = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const c = grid.cells[
            Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))
          ] as number;
          if (!isSolidMaterial(c)) continue;
          all++;
          if (c === m) hit++;
        }
      a[y * w + x] = hit;
      b[y * w + x] = all;
    }
  for (let i = 0; i < a.length; i++) a[i] = b[i] ? (a[i] as number) / (b[i] as number) : 0;
  return a;
}

/** Reads a w-wide field between its cell centres. */
function between(f: ArrayLike<number>, w: number, h: number, x: number, y: number): number {
  const cx = x < 0 ? 0 : Math.min(x, w - 1);
  const cy = y < 0 ? 0 : Math.min(y, h - 1);
  const x0 = cx | 0;
  const y0 = cy | 0;
  const x1 = x0 < w - 1 ? x0 + 1 : x0;
  const y1 = y0 < h - 1 ? y0 + 1 : y0;
  const fx = cx - x0;
  const fy = cy - y0;
  const a = (f[y0 * w + x0] as number) * (1 - fx) + (f[y0 * w + x1] as number) * fx;
  const b = (f[y1 * w + x0] as number) * (1 - fx) + (f[y1 * w + x1] as number) * fx;
  return a * (1 - fy) + b * fy;
}

/** Paints the ground's colours once, from the level's whole ground. `pits` are its carved holes. */
export function bakeGround(
  grid: TerrainGrid,
  art: GroundArt,
  k: number,
  pits: readonly Rect[] = [],
): GroundBake {
  const { w, h, cells } = grid;
  const W = w * k;
  const H = h * k;
  const base = new Uint32Array(W * H);
  const step = TEX_K / k;
  const soil = art.tiles[Material.SOIL];
  // The other materials, softest edge last; each blends into the soil over about one px.
  const others: { f: Float32Array; tile: Pixels | undefined; flat: number }[] = [];
  for (const m of [Material.SOFT, Material.BOUNCY, Material.HARD, Material.ROCK, Material.SLICK]) {
    const f = share(grid, m);
    if (f) others.push({ f, tile: art.tiles[m], flat: art.flat[m] ?? 0 });
  }
  for (let y = 0; y < H; y++) {
    const ly = (y + 0.5) / k - 0.5;
    const ty = (y * step) | 0;
    // Deeper ground is darker: it also keeps the controls easy to see.
    const deep = 1 - 0.3 * clamp01((ly - h * 0.5) / (h * 0.5));
    for (let x = 0; x < W; x++) {
      const tx = (x * step) | 0;
      const s = soil.px[(ty % soil.h) * soil.w + (tx % soil.w)] as number;
      let r = s & 255;
      let g = (s >> 8) & 255;
      let b = (s >> 16) & 255;
      const grain = (r + g + b) / 3 / SOIL_MEAN;
      let edge = 0;
      if (others.length) {
        const lx = (x + 0.5) / k - 0.5;
        for (const o of others) {
          const v = between(o.f, w, h, lx, ly);
          if (v <= 0.3) continue;
          const t = clamp01((v - 0.5) * 4 + 0.5);
          let q: number;
          if (o.tile) {
            q = o.tile.px[(ty % o.tile.h) * o.tile.w + (tx % o.tile.w)] as number;
            r += ((q & 255) - r) * t;
            g += (((q >> 8) & 255) - g) * t;
            b += (((q >> 16) & 255) - b) * t;
          } else {
            q = o.flat;
            const n = 0.6 + 0.4 * grain;
            r += (Math.min(255, ((q >> 16) & 255) * n) - r) * t;
            g += (Math.min(255, ((q >> 8) & 255) * n) - g) * t;
            b += (Math.min(255, (q & 255) * n) - b) * t;
          }
          edge = Math.max(edge, 1 - Math.abs(v - 0.5) * 3.2);
        }
      }
      const d = deep * (1 - 0.45 * clamp01(edge));
      base[y * W + x] =
        ((255 << 24) | ((b * d) << 16) | (((g * d) & 255) << 8) | ((r * d) & 255)) >>> 0;
    }
  }

  const dug = new Uint8Array(w * h);
  for (let i = 0; i < dug.length; i++) dug[i] = isSolidMaterial(cells[i] as number) ? 1 : 0;
  // A pit is part of the level: earth closes it off behind, darker with depth.
  for (const p of pits) {
    const c = clampRect(p, w, h);
    for (let y = c.y; y < c.y + c.h; y++)
      dug.fill(1 + Math.round(254 * clamp01((y - c.y) / 44)), y * w + c.x, y * w + c.x + c.w);
  }
  const turf = new Uint32Array(W * H);
  const root = new Int16Array(w * h).fill(-1);
  const strip = art.turf;
  // Every soil surface under open air, one cell per column.
  const topAt = (x: number, near: number): number => {
    for (let d = 0; d <= 3; d++)
      for (const y of d ? [near - d, near + d] : [near]) {
        if (x < 0 || x >= w || y < 1 || y >= h) continue;
        if (cells[y * w + x] === Material.SOIL && cells[(y - 1) * w + x] === Material.EMPTY)
          return y;
      }
    return -1;
  };
  for (let x = 0; x < w; x++) {
    for (let y = 1; y < h; y++) {
      if (cells[y * w + x] !== Material.SOIL || cells[(y - 1) * w + x] !== Material.EMPTY) continue;
      const prev = topAt(x - 1, y);
      const next = topAt(x + 1, y);
      const l = prev < 0 ? y : prev;
      const n = next < 0 ? y : next;
      for (let yy = Math.max(0, y - HD_REACH.up); yy < Math.min(h, y + HD_REACH.down); yy++) {
        // An upper surface keeps its own turf.
        if ((root[yy * w + x] as number) < 0) root[yy * w + x] = y;
      }
      for (let i = 0; i < k; i++) {
        const f = (i + 0.5) / k - 0.5;
        const line = Math.round((y + (f < 0 ? (l - y) * -f : (n - y) * f)) * k);
        const sx = ((x * k + i) * step) | 0;
        for (let j = 0; j < strip.h / step; j++) {
          const py = line - TURF_LINE / step + j;
          if (py < 0 || py >= H || root[((py / k) | 0) * w + x] !== y) continue;
          turf[py * W + x * k + i] = strip.px[
            ((j * step) | 0) * strip.w + (sx % strip.w)
          ] as number;
        }
      }
    }
  }
  return { k, w, h, base, turf, root, dug, water: art.flat[Material.WATER] ?? 0 };
}

interface Field {
  f: Float32Array;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The wide blur for the relief, over a rect, at half resolution. */
function relief(grid: TerrainGrid, r: Rect): Field {
  // Two passes, the slope and the reading between cells each look a little further out.
  const m = RELIEF_R * 2 + 3;
  const x0 = Math.floor(r.x / 2) - m;
  const y0 = Math.floor(r.y / 2) - m;
  const w = Math.ceil((r.x + r.w) / 2) + m - x0;
  const h = Math.ceil((r.y + r.h) / 2) + m - y0;
  let a = new Float32Array(w * h);
  let b = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const gy = Math.min(grid.h - 1, Math.max(0, (y0 + y) * 2)) * grid.w;
    for (let x = 0; x < w; x++) {
      const gx = Math.min(grid.w - 1, Math.max(0, (x0 + x) * 2));
      a[y * w + x] = isSolidMaterial(grid.cells[gy + gx] as number) ? 1 : 0;
    }
  }
  const n = RELIEF_R * 2 + 1;
  // Running sums: the cost does not grow with the radius.
  const line = (from: number, by: number, len: number) => {
    const at = (i: number) => a[from + Math.min(len - 1, Math.max(0, i)) * by] as number;
    let sum = 0;
    for (let i = -RELIEF_R; i <= RELIEF_R; i++) sum += at(i);
    for (let i = 0; i < len; i++) {
      b[from + i * by] = sum / n;
      sum += at(i + RELIEF_R + 1) - at(i - RELIEF_R);
    }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) line(y * w, 1, w);
    [a, b] = [b, a];
    for (let x = 0; x < w; x++) line(x, w, h);
    [a, b] = [b, a];
  }
  return { f: a, x: x0, y: y0, w, h };
}

/**
 * Paints `rect` (logical px) into `out`, an RGBA32 buffer `outW` px wide whose top left is the
 * logical point (ox, oy).
 */
export function composeGround(
  grid: TerrainGrid,
  bake: GroundBake,
  ink: number,
  rect: Rect,
  out: Uint32Array,
  outW: number,
  ox: number,
  oy: number,
): void {
  const { k, w } = bake;
  const r = clampRect(rect, grid.w, grid.h);
  if (r.w <= 0 || r.h <= 0) return;
  const pad = clampRect({ x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + 2 }, grid.w, grid.h);
  const s = blurSolid(grid, pad);
  const rel = relief(grid, r);
  // Light on the relief, once per half-resolution cell.
  const lit = new Float32Array(rel.w * rel.h);
  for (let y = 1; y < rel.h - 1; y++)
    for (let x = 1; x < rel.w - 1; x++) {
      const i = y * rel.w + x;
      const gx = (rel.f[i + 1] as number) - (rel.f[i - 1] as number);
      const gy = (rel.f[i + rel.w] as number) - (rel.f[i - rel.w] as number);
      lit[i] = -(gx * LIGHT.x + gy * LIGHT.y) * 1.9;
    }
  const ir = (ink >> 16) & 255;
  const ig = (ink >> 8) & 255;
  const ib = ink & 255;
  const W = w * k;
  for (let y = r.y * k; y < (r.y + r.h) * k; y++) {
    const ly = (y + 0.5) / k - 0.5;
    const row = (y - oy * k) * outW - ox * k;
    const cy = (y / k) | 0;
    for (let x = r.x * k; x < (r.x + r.w) * k; x++) {
      const lx = (x + 0.5) / k - 0.5;
      const u = between(s, pad.w, pad.h, lx - pad.x, ly - pad.y) / 255;
      let a = clamp01((u - 0.5) * 9 + 0.5);
      let cr = 0;
      let cg = 0;
      let cb = 0;
      const i = y * W + x;
      if (a > 0) {
        const c = bake.base[i] as number;
        const l = 1 + between(lit, rel.w, rel.h, lx / 2 - rel.x, ly / 2 - rel.y);
        const t = 0.86 * clamp01((0.86 - u) / 0.16);
        cr = Math.min(255, (c & 255) * l) * (1 - t) + ir * t;
        cg = Math.min(255, ((c >> 8) & 255) * l) * (1 - t) + ig * t;
        cb = Math.min(255, ((c >> 16) & 255) * l) * (1 - t) + ib * t;
      }
      const dug = bake.dug[cy * w + ((x / k) | 0)] as number;
      if (a < 1 && dug) {
        // A crater's inner wall: soil in shadow, strongest at the rim that hides it from the light.
        const e = between(rel.f, rel.w, rel.h, lx / 2 - rel.x, ly / 2 - rel.y);
        const l = between(lit, rel.w, rel.h, lx / 2 - rel.x, ly / 2 - rel.y);
        const t = Math.max(clamp01(e * 2.1 - 0.12 - l * 0.8), ((dug - 1) / 254) * 0.94);
        const n = a + t * (1 - a);
        if (n > 0) {
          const c = bake.base[i] as number;
          const v = (t * (1 - a) * (0.46 - 0.2 * e)) / n;
          cr = (cr * a) / n + (c & 255) * v;
          cg = (cg * a) / n + ((c >> 8) & 255) * v;
          cb = (cb * a) / n + ((c >> 16) & 255) * v;
          a = n;
        }
      }
      if (a < 1 && grid.cells[cy * w + ((x / k) | 0)] === Material.WATER) {
        const q = bake.water;
        cr = cr * a + ((q >> 16) & 255) * (1 - a);
        cg = cg * a + ((q >> 8) & 255) * (1 - a);
        cb = cb * a + (q & 255) * (1 - a);
        a = 1;
      }
      const g = bake.turf[i] as number;
      const ga = g >>> 24;
      if (ga > 0) {
        const cx = (x / k) | 0;
        const from = bake.root[cy * w + cx] as number;
        // Turf grows while its own cell stands; the part that hangs down needs ground behind it.
        if (from >= 0 && isSolidMaterial(grid.cells[from * w + cx] as number)) {
          const t = (ga / 255) * (cy > from + 2 ? a : 1);
          const n = t + a * (1 - t);
          if (n > 0) {
            cr = ((g & 255) * t + cr * a * (1 - t)) / n;
            cg = (((g >> 8) & 255) * t + cg * a * (1 - t)) / n;
            cb = (((g >> 16) & 255) * t + cb * a * (1 - t)) / n;
            a = n;
          }
        }
      }
      out[row + x] =
        ((Math.round(a * 255) << 24) | (cb << 16) | ((cg & 255) << 8) | (cr & 255)) >>> 0;
    }
  }
}
