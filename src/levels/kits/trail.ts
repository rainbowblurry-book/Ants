/**
 * The Trail kit (Biome 4; STORY: tire ruts as deep valleys, pebbles as indestructible boulders,
 * puddles).
 *
 * Materials come from DR-022 only: the packed trail and its ruts SOIL ("all: loam, ruts, beds"),
 * pebbles ROCK ("4 pebbles", a 0x crater), puddles WATER ("4 puddles"). The twist levels' bouncy
 * ramps (DR-051: Biome 3's idea) are The Camp's tent canvas, BOUNCY. The heightfield presets are
 * Jungle Home's; stamp shapes and sizes are level authoring. Integer maths only.
 *
 * Stamps (x is the centre; y, w, h in px):
 * - `rut` (carve): a tire rut, a smooth valley w wide whose bed lies at y + h in the middle and
 *   rises to y at both ends. Everything above the bed is removed.
 * - `pebble` ROCK: a round-topped boulder, top at y, w × h, grounded below.
 * - `puddle` WATER: a basin like the rut, filled to y. The ground beside it is banked up to
 *   PUDDLE_LIP px over the water line, PUDDLE_BANK px wide, so it never starts with an open side.
 * - `ramp` BOUNCY: The Camp's tent.
 * - `pit` (carve): Jungle Home's pit.
 * - `bootFort` (boss fortress, DR-053): the Jungle Home fort shape (HARD shell, SOFT core, a SOFT
 *   seam facing the player), here an old boot.
 */
import { Material } from '../../sim/terrain.ts';
import type { StampPlacement } from '../schema.ts';
import { CAMP } from './camp.ts';
import { type Canvas, getCell, groundColumn, idiv, type Kit, setCell } from './common.ts';
import { JUNGLE } from './jungle.ts';

export const PUDDLE_BANK = 14;
export const PUDDLE_LIP = 3;

function size(s: StampPlacement, w: number, h: number): { w: number; h: number } {
  return { w: s.w ?? w, h: s.h ?? h };
}

/** Removes everything in column x above row y. */
function clearAbove(c: Canvas, x: number, y: number): void {
  for (let yy = 0; yy < y; yy++) setCell(c, x, yy, Material.EMPTY);
}

/** The bed of a w × h basin with its lips at y, at dx from the centre. */
function bed(y: number, h: number, hw: number, dx: number): number {
  return y + h - idiv(h * dx * dx, hw * hw);
}

export function rut(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 160, 40);
  const hw = idiv(w, 2);
  for (let dx = -hw; dx <= hw; dx++) clearAbove(c, s.x + dx, bed(s.y, h, hw, dx));
}

export function puddle(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 110, 26);
  const hw = idiv(w, 2);
  for (let dx = -hw - PUDDLE_BANK; dx <= hw + PUDDLE_BANK; dx++) {
    const x = s.x + dx;
    if (dx < -hw || dx > hw) {
      groundColumn(c, x, s.y - PUDDLE_LIP, Material.SOIL);
      continue;
    }
    const floor = bed(s.y, h, hw, dx);
    clearAbove(c, x, floor);
    for (let y = s.y; y < floor; y++) setCell(c, x, y, Material.WATER);
    if (getCell(c, x, floor) === Material.EMPTY) groundColumn(c, x, floor, Material.SOIL);
  }
}

function pebble(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 80, 60);
  const hw = idiv(w, 2);
  // An ellipse's top half over a straight foot: |dx/hw|² + |dy/h|² ≤ 1, in integers.
  for (let dx = -hw; dx < hw; dx++) {
    for (let y = s.y; y < s.y + h; y++) {
      const dy = s.y + h - y;
      const u = 2 * dx + 1;
      if (u * u * h * h + 4 * hw * hw * dy * dy <= 4 * hw * hw * h * h)
        setCell(c, s.x + dx, y, Material.ROCK);
    }
    groundColumn(c, s.x + dx, s.y + h, Material.SOIL);
  }
}

type StampFn = Kit['stamps'][string];

export const TRAIL: Kit = {
  presets: JUNGLE.presets,
  stamps: {
    rut,
    pebble,
    puddle,
    ramp: CAMP.stamps.tent as StampFn,
    pit: JUNGLE.stamps.pit as StampFn,
    bootFort: JUNGLE.stamps.leafFort as StampFn,
  },
  ground: Material.SOIL,
};
