/**
 * The Picnic Park kit (Biome 6; STORY: a picnic blanket, flat and soft; sandwich towers of soft
 * bread and hard crust layers; jelly puddles that bounce). The kite is wind data and a render prop
 * (DR-032, src/render/kite.ts).
 *
 * Materials come from DR-022: blanket and bread SOFT ("6 blanket and bread"), crust HARD ("6
 * crust"), jelly BOUNCY ("6 jelly"), the park ground SOIL. The heightfield presets are Jungle
 * Home's; stamp shapes and sizes are level authoring. Integer maths only.
 *
 * Stamps (x is the centre; y, w, h in px):
 * - `blanket` SOFT: a flat slab h thick, w wide, top at y, grounded below.
 * - `sandwich`: a tower w × h, top at y, straight sides, grounded below. From the top down it is
 *   CRUST px of crust (HARD), then BREAD px of bread (SOFT), and so on; the last layer is never
 *   thinner than 6 px (DR-025): a thinner rest joins the layer above it.
 * - `jelly` BOUNCY: a round-topped blob of jelly, top at y, w × h, grounded below.
 * - `pit` (carve): Jungle Home's pit.
 * - `sandwichFort` (boss fortress, DR-053): the Jungle Home fort shape (HARD shell, SOFT core, a
 *   SOFT seam facing the player), here a huge crusty sandwich.
 */
import { Material } from '../../sim/terrain.ts';
import type { StampPlacement } from '../schema.ts';
import { type Canvas, groundColumn, idiv, type Kit, setCell } from './common.ts';
import { JUNGLE } from './jungle.ts';

export const CRUST = 10;
export const BREAD = 24;
const MIN_LAYER = 6;

function size(s: StampPlacement, w: number, h: number): { w: number; h: number } {
  return { w: s.w ?? w, h: s.h ?? h };
}

export function blanket(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 200, 14);
  const x0 = s.x - idiv(w, 2);
  for (let x = x0; x < x0 + w; x++) {
    for (let y = s.y; y < s.y + h; y++) setCell(c, x, y, Material.SOFT);
    groundColumn(c, x, s.y + h, Material.SOIL);
  }
}

/** The material of a sandwich h px tall, dy px below its top. */
export function sandwichLayer(dy: number, h: number): number {
  const pair = CRUST + BREAD;
  const at = (d: number) => (d % pair < CRUST ? Material.HARD : Material.SOFT);
  // Where the layer holding dy starts; a rest under MIN_LAYER at the bottom joins the one above.
  const d = dy % pair;
  const start = dy - (d < CRUST ? d : d - CRUST);
  return start > 0 && h - start < MIN_LAYER ? at(start - 1) : at(dy);
}

function sandwich(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 80, 102);
  const x0 = s.x - idiv(w, 2);
  for (let x = x0; x < x0 + w; x++) {
    for (let dy = 0; dy < h; dy++) setCell(c, x, s.y + dy, sandwichLayer(dy, h));
    groundColumn(c, x, s.y + h, Material.SOIL);
  }
}

export function jelly(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 110, 40);
  const hw = idiv(w, 2);
  // The top half of an ellipse, in integers: |dx/hw|² + |dy/h|² ≤ 1.
  for (let dx = -hw; dx < hw; dx++) {
    const u = 2 * dx + 1;
    for (let y = s.y; y < s.y + h; y++) {
      const dy = s.y + h - y;
      if (u * u * h * h + 4 * hw * hw * dy * dy <= 4 * hw * hw * h * h)
        setCell(c, s.x + dx, y, Material.BOUNCY);
    }
    groundColumn(c, s.x + dx, s.y + h, Material.SOIL);
  }
}

type StampFn = Kit['stamps'][string];

export const PICNIC: Kit = {
  presets: JUNGLE.presets,
  stamps: {
    blanket,
    sandwich,
    jelly,
    pit: JUNGLE.stamps.pit as StampFn,
    sandwichFort: JUNGLE.stamps.leafFort as StampFn,
  },
  ground: Material.SOIL,
};
