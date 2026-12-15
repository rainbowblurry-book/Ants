/**
 * Jungle Home kit (Biome 1; STORY: soft loam, big roots half-hard, giant
 * leaves as bridges that tear when shot, gentle steady breeze).
 *
 * Materials come from DR-022 only: loam = SOIL, roots and stumps = HARD,
 * leaves = SOFT (the builder's pick: a 1.5x crater is "tears when shot").
 * The heightfield presets and stamp shapes are level authoring (builder
 * choices, listed in the stage 8 report). Integer maths only (common.ts).
 *
 * Presets (surface offset at x, + is lower):
 * - `rolling`: value noise, knots every 160 px.
 * - `hills`: value noise, knots every 240 px (broader).
 * - `bowl`: a valley in the middle (an integer parabola) plus noise.
 * - `ridge`: a hill in the middle plus noise.
 * - `flat`: noise only.
 *
 * Stamps (x is the centre unless noted; y, w, h in px):
 * - `stump` HARD: rect, top at y, w × h, top corners rounded; grounded below.
 * - `root` HARD: a 14 px thick root from (x, y) running w across (left if
 *   flip) and h down; soil is banked under it, so it never overhangs.
 * - `leafBridge` SOFT: an 8 px (h) leaf slab, top at y, w wide, sagging up to
 *   4 px in the middle. Where ground lies within 32 px under it (its ends),
 *   the gap is filled with leaf, so no thin air pocket is left under it.
 * - `loamMound` SOIL: a dome h tall, w wide, top at y; filled down to the
 *   ground below.
 * - `pit` (carve): removes ground in [x − w/2, x + w/2) from y down to y + h
 *   with vertical walls and a rounded floor (a gap).
 * - `leafFort` (boss fortress, DR-053): a HARD shell 12 px thick around a SOFT
 *   leaf-pile core, top at y, w × h; one weak seam (the shell is SOFT there)
 *   on the side facing the player: the left side, or the right if flip.
 */
import { Material } from '../../sim/terrain.ts';
import type { StampPlacement } from '../schema.ts';
import {
  type Canvas,
  disc,
  getCell,
  groundColumn,
  idiv,
  type Kit,
  type PresetFn,
  roughness,
  roundedRect,
  setCell,
  valueNoise,
} from './common.ts';

const ROOT_R = 7;
const LEAF_H = 8;
const LEAF_SAG = 4;
/** Air under a leaf this shallow is filled (no pockets at the bridge ends). */
const LEAF_FILL = 32;
const STUMP_CORNER = 8;
const PIT_CORNER = 12;
const FORT_SHELL = 12;
const FORT_CORNER = 24;

function bowl(x: number, w: number, amp: number): number {
  const hw = idiv(w, 2);
  const dx = x - hw;
  return idiv(amp * (hw * hw - dx * dx), hw * hw);
}

const presets: Record<string, PresetFn> = {
  rolling: (x, _w, seed, amp, rough) =>
    valueNoise(seed, x, 160, amp) + roughness(x, seed, 160, amp, rough),
  hills: (x, _w, seed, amp, rough) =>
    valueNoise(seed, x, 240, amp) + roughness(x, seed, 240, amp, rough),
  bowl: (x, w, seed, amp, rough) => bowl(x, w, amp) + roughness(x, seed, 240, amp, rough),
  ridge: (x, w, seed, amp, rough) => -bowl(x, w, amp) + roughness(x, seed, 240, amp, rough),
  flat: (x, _w, seed, amp, rough) => roughness(x, seed, 240, amp, rough),
};

function size(s: StampPlacement, w: number, h: number): { w: number; h: number } {
  return { w: s.w ?? w, h: s.h ?? h };
}

function stump(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 64, 120);
  const x0 = s.x - idiv(w, 2);
  roundedRect(x0, s.y, w, h, STUMP_CORNER, false, (x, y) => setCell(c, x, y, Material.HARD));
  for (let x = x0; x < x0 + w; x++) groundColumn(c, x, s.y + h, Material.SOIL);
}

function root(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 160, 40);
  const dir = s.flip ? -1 : 1;
  const n = Math.max(w, h);
  for (let i = 0; i <= n; i++) {
    const cx = s.x + dir * idiv(w * i, n);
    const cy = s.y + idiv(h * i, n);
    disc(c, cx, cy, ROOT_R, Material.HARD);
  }
  // Bank soil under the root, so no air pocket sits under it.
  const lo = Math.min(s.x, s.x + dir * w) - ROOT_R;
  const hi = Math.max(s.x, s.x + dir * w) + ROOT_R;
  for (let x = lo; x <= hi; x++) {
    let low = -1;
    for (let y = c.h - 1; y >= 0; y--) {
      if (getCell(c, x, y) === Material.HARD) {
        low = y;
        break;
      }
    }
    if (low >= 0) groundColumn(c, x, low + 1, Material.SOIL);
  }
}

function leafBridge(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 200, LEAF_H);
  const x0 = s.x - idiv(w, 2);
  const hw = idiv(w, 2);
  for (let x = x0; x < x0 + w; x++) {
    const u = x - x0 - hw;
    const sag = idiv(LEAF_SAG * (hw * hw - u * u), hw * hw);
    for (let y = s.y + sag; y < s.y + sag + h; y++) setCell(c, x, y, Material.SOFT);
    const under = s.y + sag + h;
    let k = 0;
    while (k < LEAF_FILL && getCell(c, x, under + k) === Material.EMPTY) k++;
    if (k < LEAF_FILL && under + k < c.h)
      for (let y = under; y < under + k; y++) setCell(c, x, y, Material.SOFT);
  }
}

function loamMound(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 200, 60);
  const hw = idiv(w, 2);
  for (let dx = -hw; dx < hw; dx++) {
    const top = s.y + idiv(h * dx * dx, hw * hw);
    groundColumn(c, s.x + dx, top, Material.SOIL);
  }
}

function pit(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 80, 80);
  roundedRect(s.x - idiv(w, 2), 0, w, s.y + h, PIT_CORNER, true, (x, y) =>
    setCell(c, x, y, Material.EMPTY),
  );
}

function leafFort(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 220, 140);
  const x0 = s.x - idiv(w, 2);
  const seamY0 = s.y + idiv(h, 3);
  const seamY1 = s.y + idiv(2 * h, 3);
  // Shell first, then carve the core back to SOFT.
  roundedRect(x0, s.y, w, h, FORT_CORNER, false, (x, y) => setCell(c, x, y, Material.HARD));
  roundedRect(
    x0 + FORT_SHELL,
    s.y + FORT_SHELL,
    w - 2 * FORT_SHELL,
    h - FORT_SHELL,
    FORT_CORNER - FORT_SHELL,
    false,
    (x, y) => setCell(c, x, y, Material.SOFT),
  );
  // The weak seam: the shell on the player's side is SOFT between h/3 and 2h/3.
  const sx0 = s.flip ? x0 + w - FORT_SHELL : x0;
  for (let y = seamY0; y < seamY1; y++)
    for (let x = sx0; x < sx0 + FORT_SHELL; x++) setCell(c, x, y, Material.SOFT);
  for (let x = x0; x < x0 + w; x++) groundColumn(c, x, s.y + h, Material.SOIL);
}

export const JUNGLE: Kit = {
  presets,
  stamps: { stump, root, leafBridge, loamMound, pit, leafFort },
  ground: Material.SOIL,
};
