/**
 * The Porch kit (Biome 7, and the Level 70 Preview, DR-070; STORY: welcome-mat bristles, soft and
 * shreddable; ceramic flower pots, hard; wooden planks with gaps). The screen door is wind data and
 * a render prop (DR-032, src/render/screenDoor.ts).
 *
 * Materials come from DR-022: pots HARD ("7 pots"), mat SOFT ("7 mat"). DR-022 names no material
 * for planks: SOIL (the builder's pick), so the deck craters like ordinary ground. The twist
 * levels' jelly (DR-051: Biome 6's idea) is Picnic Park's, BOUNCY. Integer maths only.
 *
 * Presets:
 * - `deck`: one flat deck (with `amp`, a slow warp).
 * - `steps`: porch steps, STEP_W px wide: level at both ends, one and then two steps of `amp` px
 *   lower toward the middle.
 *
 * Stamps (x is the centre; y, w, h in px):
 * - `plankGap` (carve): a gap between planks, w wide, from the deck top at y down h, with vertical
 *   walls. One that reaches the bottom of the world is a hole to fall through.
 * - `pot` HARD: a ceramic flower pot, a trapezoid w wide at the base and 3/4 of that at the top,
 *   h tall, top at y, grounded below (wider at the top would leave air under the rim).
 * - `mat` SOFT: a welcome-mat slab, h thick, w wide, top at y, grounded below.
 * - `jelly` BOUNCY: Picnic Park's jelly.
 * - `potFort` (boss fortress, DR-053): the Jungle Home fort shape (HARD shell, SOFT core, a SOFT
 *   seam facing the player), here one giant flower pot full of soft earth.
 */
import { Material } from '../../sim/terrain.ts';
import type { StampPlacement } from '../schema.ts';
import { type Canvas, groundColumn, idiv, type Kit, roughness, setCell } from './common.ts';
import { JUNGLE } from './jungle.ts';
import { blanket, jelly } from './picnic.ts';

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

/** How many steps down the deck is in each STEP_W px band, from the left edge. */
const STEPS = [0, 0, 1, 2, 2, 1, 0, 0] as const;
const STEP_W = 120;

type StampFn = Kit['stamps'][string];

export const PORCH: Kit = {
  presets: {
    deck: (x, _w, seed, amp, rough) => roughness(x, seed, 240, amp, rough),
    steps: (x, _w, _seed, amp) => amp * (STEPS[idiv(x, STEP_W)] ?? 0),
  },
  stamps: {
    plankGap,
    pot,
    // A picnic blanket's shape, thinner.
    mat: (c, s) => blanket(c, { ...s, w: s.w ?? 200, h: s.h ?? 12 }),
    jelly,
    potFort: JUNGLE.stamps.leafFort as StampFn,
  },
  ground: Material.SOIL,
};
