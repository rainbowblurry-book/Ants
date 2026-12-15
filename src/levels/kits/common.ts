/**
 * Integer building blocks for the level kits (DR-025: "an integer-hash 1D
 * heightfield by preset"). Everything here is integer arithmetic (exact in
 * IEEE doubles, far below 2^53), `Math.imul` and shifts, so the compiled mask
 * bytes are the same on every engine. No Math.random, no trig, no sqrt.
 *
 * Pure: no Phaser.
 */
import { Material } from '../../sim/terrain.ts';
import type { StampPlacement } from '../schema.ts';

/** A mask being built: row-major material ids. */
export interface Canvas {
  w: number;
  h: number;
  cells: Uint8Array;
}

export function newCanvas(w: number, h: number): Canvas {
  return { w, h, cells: new Uint8Array(w * h) };
}

export function getCell(c: Canvas, x: number, y: number): number {
  if (x < 0 || x >= c.w || y < 0 || y >= c.h) return Material.EMPTY;
  return c.cells[y * c.w + x] as number;
}

export function setCell(c: Canvas, x: number, y: number, m: number): void {
  if (x < 0 || x >= c.w || y < 0 || y >= c.h) return;
  c.cells[y * c.w + x] = m;
}

/** Floor division of two integers. */
export function idiv(n: number, d: number): number {
  return Math.floor(n / d);
}

/** 32-bit integer hash of (seed, i): a murmur3-style finaliser. */
export function hash32(seed: number, i: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((i + 0x632be5ab) | 0, 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** An integer in [−amp, amp] from the hash. */
export function hashRange(seed: number, i: number, amp: number): number {
  if (amp <= 0) return 0;
  return (hash32(seed, i) % (2 * amp + 1)) - amp;
}

/**
 * 1D value noise: hashed integer knots every `span` px, joined by the
 * integer smoothstep a + (b − a)·t²(3s − 2t)/s³. Returns an integer.
 */
export function valueNoise(seed: number, x: number, span: number, amp: number): number {
  const k = idiv(x, span);
  const t = x - k * span;
  const a = hashRange(seed, k, amp);
  const b = hashRange(seed, k + 1, amp);
  return a + idiv((b - a) * t * t * (3 * span - 2 * t), span * span * span);
}

/** The first solid row from the top in column x, or c.h. */
export function surfaceAt(c: Canvas, x: number): number {
  for (let y = 0; y < c.h; y++) {
    const m = getCell(c, x, y);
    if (m !== Material.EMPTY && m !== Material.WATER) return y;
  }
  return c.h;
}

/** Fills EMPTY cells of column x from y down to the first non-empty cell with `m`. */
export function groundColumn(c: Canvas, x: number, y: number, m: number): void {
  for (let yy = y; yy < c.h; yy++) {
    if (getCell(c, x, yy) !== Material.EMPTY) return;
    setCell(c, x, yy, m);
  }
}

/** Integer disc of radius r (dx² + dy² ≤ r²). */
export function disc(c: Canvas, cx: number, cy: number, r: number, m: number): void {
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r) setCell(c, cx + dx, cy + dy, m);
    }
  }
}

/**
 * A rect [x0, x0+w) × [y0, y0+h) with its top corners (and optionally its
 * bottom corners) rounded at radius r. `paint(x, y)` is called per cell.
 */
export function roundedRect(
  x0: number,
  y0: number,
  w: number,
  h: number,
  r: number,
  roundBottom: boolean,
  paint: (x: number, y: number) => void,
): void {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const dx = x < x0 + r ? x0 + r - x : x >= x0 + w - r ? x - (x0 + w - r - 1) : 0;
      const top = y < y0 + r ? y0 + r - y : 0;
      const bot = roundBottom && y >= y0 + h - r ? y - (y0 + h - r - 1) : 0;
      const dy = Math.max(top, bot);
      if (dx > 0 && dy > 0 && dx * dx + dy * dy > r * r) continue;
      paint(x, y);
    }
  }
}

/** A stamp: draws itself on the canvas. */
export type StampFn = (c: Canvas, s: StampPlacement) => void;

/** A heightfield preset: the surface offset (px, + is lower) at x. */
export type PresetFn = (x: number, w: number, seed: number, amp: number, rough: number) => number;

export interface Kit {
  presets: Record<string, PresetFn>;
  stamps: Record<string, StampFn>;
  /** The base material of the heightfield. */
  ground: number;
}

/** Second octave: span/3 at amp·rough/1000 (rough is per mille). */
export function roughness(x: number, seed: number, span: number, amp: number, rough: number) {
  return valueNoise(seed ^ 0x5bd1e995, x, idiv(span, 3), idiv(amp * rough, 1000));
}
