/**
 * The Village Garden kit (Biome 5; STORY: raised vegetable beds of soft soil, giant carrots and
 * radishes as pillars, rain from a watering can; sunflowers show the next wind, which is wind
 * data and a render prop, DR-032 and src/render/sunflower.ts).
 *
 * Materials come from DR-022: raised beds SOFT ("5 beds"), the garden ground SOIL. DR-022 names
 * no material for a vegetable; a carrot or radish is a firm pillar, so HARD (the builder's pick).
 * The twist levels' "puddle rain" (DR-051: Biome 4's idea) is The Trail's puddle, lying in the
 * level from the start (OVR-051). The heightfield presets are Jungle Home's; stamp shapes and
 * sizes are level authoring. Integer maths only.
 *
 * Stamps (x is the centre; y, w, h in px):
 * - `bed` SOFT: a raised bed, top at y, w × h, small rounded top corners, grounded below.
 * - `carrot` HARD: a carrot standing in the ground, top at y: w × h with rounded shoulders,
 *   straight sides (a taper would leave gaps under 48 px beside it, DR-025), grounded below.
 * - `radish` HARD: a round radish, top at y, w × h, grounded below.
 * - `puddle` WATER: The Trail's puddle.
 * - `pit` (carve): Jungle Home's pit.
 * - `pumpkinFort` (boss fortress, DR-053): the Jungle Home fort shape, here a hollow pumpkin.
 */
import { Material } from '../../sim/terrain.ts';
import type { StampPlacement } from '../schema.ts';
import { type Canvas, groundColumn, idiv, type Kit, roundedRect, setCell } from './common.ts';
import { JUNGLE } from './jungle.ts';
import { TRAIL } from './trail.ts';

const BED_CORNER = 6;

function size(s: StampPlacement, w: number, h: number): { w: number; h: number } {
  return { w: s.w ?? w, h: s.h ?? h };
}

function bed(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 160, 44);
  const x0 = s.x - idiv(w, 2);
  roundedRect(x0, s.y, w, h, BED_CORNER, false, (x, y) => setCell(c, x, y, Material.SOFT));
  for (let x = x0; x < x0 + w; x++) groundColumn(c, x, s.y + h, Material.SOIL);
}

function carrot(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 36, 100);
  const x0 = s.x - idiv(w, 2);
  roundedRect(x0, s.y, w, h, idiv(w, 3), false, (x, y) => setCell(c, x, y, Material.HARD));
  for (let x = x0; x < x0 + w; x++) groundColumn(c, x, s.y + h, Material.SOIL);
}

function radish(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 64, 64);
  const x0 = s.x - idiv(w, 2);
  roundedRect(x0, s.y, w, h, idiv(Math.min(w, h), 2), false, (x, y) =>
    setCell(c, x, y, Material.HARD),
  );
  for (let x = x0; x < x0 + w; x++) groundColumn(c, x, s.y + h, Material.SOIL);
}

type StampFn = Kit['stamps'][string];

export const GARDEN: Kit = {
  presets: JUNGLE.presets,
  stamps: {
    bed,
    carrot,
    radish,
    puddle: TRAIL.stamps.puddle as StampFn,
    pit: JUNGLE.stamps.pit as StampFn,
    pumpkinFort: JUNGLE.stamps.leafFort as StampFn,
  },
  ground: Material.SOIL,
};
