/**
 * A STAND-IN Porch kit for the Level 70 Preview only (DR-070 "the Porch test
 * layout (L64), door shut"). The real Porch kit (Biome 7) arrives in stage 9;
 * until then this is the least the Preview needs, from DR-022 materials:
 *
 * - The deck (wooden planks) is SOIL. DR-022 names no material for planks;
 *   the builder's pick, so the Preview craters like ordinary ground.
 * - `plankGap` (carve): a gap between planks, w wide, from the deck top at y
 *   down h, vertical walls (STORY: "wooden planks with gaps").
 * - `pot` HARD: a ceramic flower pot (DR-022 HARD lists 7 pots), a
 *   trapezoid w wide at the base and 3/4 of that at the top, h tall, top at y,
 *   grounded below (wider at the top would leave air under the rim).
 * - `mat` SOFT: a welcome-mat slab (DR-022 SOFT lists 7 mat), h thick, w
 *   wide, top at y, grounded below.
 *
 * No door, no Lady Latch (DR-070). Integer maths only.
 */
import { Material } from '../../sim/terrain.ts';
import type { StampPlacement } from '../schema.ts';
import { type Canvas, groundColumn, idiv, type Kit, roughness, setCell } from './common.ts';

function plankGap(c: Canvas, s: StampPlacement): void {
  const w = s.w ?? 16;
  const h = s.h ?? 56;
  const x0 = s.x - idiv(w, 2);
  for (let x = x0; x < x0 + w; x++) for (let y = 0; y < s.y + h; y++) setCell(c, x, y, 0);
}

function pot(c: Canvas, s: StampPlacement): void {
  const w = s.w ?? 96;
  const h = s.h ?? 110;
  // The top is 3/4 of the base: each side steps in w/8 over the height.
  const inset = idiv(w, 8);
  for (let y = s.y; y < s.y + h; y++) {
    const d = idiv(inset * (s.y + h - y), h);
    for (let x = s.x - idiv(w, 2) + d; x < s.x + idiv(w, 2) - d; x++)
      setCell(c, x, y, Material.HARD);
  }
  for (let x = s.x - idiv(w, 2); x < s.x + idiv(w, 2); x++)
    groundColumn(c, x, s.y + h, Material.SOIL);
}

function mat(c: Canvas, s: StampPlacement): void {
  const w = s.w ?? 200;
  const h = s.h ?? 12;
  const x0 = s.x - idiv(w, 2);
  for (let x = x0; x < x0 + w; x++) {
    for (let y = s.y; y < s.y + h; y++) setCell(c, x, y, Material.SOFT);
    groundColumn(c, x, s.y + h, Material.SOIL);
  }
}

export const PORCH_STANDIN: Kit = {
  presets: {
    deck: (x, _w, seed, amp, rough) => roughness(x, seed, 240, amp, rough),
  },
  stamps: { plankGap, pot, mat },
  ground: Material.SOIL,
};
