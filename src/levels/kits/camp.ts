/**
 * The Camp kit (Biome 3; STORY: taut tent canvas that is bouncy, marshmallow mounds soft and
 * springy, tent pegs; a campfire smoke column that lifts shots, which is wind data, DR-032).
 *
 * Materials come from DR-022 only: tent canvas BOUNCY ("3 tent canvas"), marshmallow SOFT
 * ("3 marshmallow"), tent pegs ROCK ("3 tent pegs"), the camp ground SOIL. DR-022 lists no HARD
 * for Biome 3, but DR-053's fortress is "a hard outer shell plus a soft core", so Captain S'more's
 * marshmallow mountain is a HARD (toasted) shell around a SOFT marshmallow core (the builder's
 * pick). The heightfield presets are Jungle Home's; stamp shapes and sizes are level authoring.
 * Integer maths only.
 *
 * Stamps (x is the centre; y, w, h in px):
 * - `tent` BOUNCY: an A-frame, apex at (x, y), w wide at its base y + h, the apex blunted to
 *   TENT_TIP px so no part is under 6 px (DR-025); grounded below.
 * - `marshmallow` SOFT: a puffy block, top at y, w × h, corners rounded at a third of the smaller
 *   side; grounded below.
 * - `peg` ROCK: a tent peg standing w wide and h tall, top at y, rounded top corners, grounded.
 * - `sawdustPile` SOFT: The Clearing's sawdust pile (the B3 twist "soft sawdust piles (B2)").
 * - `pit` (carve): Jungle Home's pit.
 * - `smoreFort` (boss fortress, DR-053): the Jungle Home fort shape (HARD shell, SOFT core, a
 *   SOFT seam facing the player), here a toasted shell on a marshmallow core.
 */
import { Material } from '../../sim/terrain.ts';
import type { StampPlacement } from '../schema.ts';
import { CLEARING } from './clearing.ts';
import { type Canvas, groundColumn, idiv, type Kit, roundedRect, setCell } from './common.ts';
import { JUNGLE } from './jungle.ts';

/** The blunt apex of a tent: its narrowest row is this wide. */
export const TENT_TIP = 10;
const PEG_CORNER = 3;

function size(s: StampPlacement, w: number, h: number): { w: number; h: number } {
  return { w: s.w ?? w, h: s.h ?? h };
}

function tent(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 180, 110);
  const hw = idiv(w, 2);
  const tip = idiv(TENT_TIP, 2);
  for (let y = s.y; y < s.y + h; y++) {
    const half = Math.max(tip, idiv(hw * (y - s.y), h));
    for (let x = s.x - half; x < s.x + half; x++) setCell(c, x, y, Material.BOUNCY);
  }
  for (let x = s.x - hw; x < s.x + hw; x++) groundColumn(c, x, s.y + h, Material.SOIL);
}

function marshmallow(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 90, 70);
  const x0 = s.x - idiv(w, 2);
  const r = idiv(Math.min(w, h), 3);
  roundedRect(x0, s.y, w, h, r, false, (x, y) => setCell(c, x, y, Material.SOFT));
  for (let x = x0; x < x0 + w; x++) groundColumn(c, x, s.y + h, Material.SOIL);
}

function peg(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 12, 40);
  const x0 = s.x - idiv(w, 2);
  roundedRect(x0, s.y, w, h, PEG_CORNER, false, (x, y) => setCell(c, x, y, Material.ROCK));
  for (let x = x0; x < x0 + w; x++) groundColumn(c, x, s.y + h, Material.SOIL);
}

const J = JUNGLE.stamps;
type StampFn = Kit['stamps'][string];

export const CAMP: Kit = {
  presets: JUNGLE.presets,
  stamps: {
    tent,
    marshmallow,
    peg,
    sawdustPile: CLEARING.stamps.sawdustPile as StampFn,
    pit: J.pit as StampFn,
    smoreFort: J.leafFort as StampFn,
  },
  ground: Material.SOIL,
};
