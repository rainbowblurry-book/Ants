/**
 * The Clearing kit (Biome 2; STORY: tree stumps with hard rings, sawdust piles that are very
 * soft with huge craters, hollow logs as tunnels; gusty open ground).
 *
 * Materials come from DR-022 only: stumps HARD ("2 stumps"), sawdust SOFT ("2 sawdust", a 1.5x
 * crater: the mega-crater), the ground SOIL. DR-022 names no material for a log; it is wood like
 * a stump, so HARD (the builder's pick). The heightfield presets are Jungle Home's (open ground,
 * the same integer noise); stamp shapes and sizes are level authoring. Integer maths only.
 *
 * Stamps (x is the centre; y, w, h in px):
 * - `stump` HARD: Jungle Home's stump (rect, top at y, rounded top corners, grounded).
 * - `sawdustPile` SOFT: a dome h tall, w wide, top at y, filled down to the ground below.
 * - `hollowLog` HARD: a log lying on its side, w long and h tall, top at y, with a LOG_SHELL
 *   shell top and bottom and an open tunnel through its whole length (h − 2·LOG_SHELL high, so
 *   h ≥ 48 + 2·LOG_SHELL keeps DR-025's 48 px tunnel rule). The tunnel is carved through any
 *   ground the log sits in (a half-buried log is a tunnel through a hill); soil is banked under it.
 * - `leafBridge` SOFT: Jungle Home's tearing leaf bridge (the B2 twist "tearing log bridge (B1)",
 *   DR-051: Biome 1's idea).
 * - `pit` (carve): Jungle Home's pit.
 * - `stumpFort` (boss fortress, DR-053): a HARD stump shell around a SOFT sawdust core with one
 *   SOFT weak seam on the side facing the player (left, or right if flip); the Jungle Home fort
 *   shape, which has exactly these materials.
 */
import { Material } from '../../sim/terrain.ts';
import type { StampPlacement } from '../schema.ts';
import { type Canvas, groundColumn, idiv, type Kit, roundedRect, setCell } from './common.ts';
import { JUNGLE } from './jungle.ts';

/** The log's shell thickness (≥ DR-025's 6 px). */
export const LOG_SHELL = 10;
const LOG_CORNER = 4;

function size(s: StampPlacement, w: number, h: number): { w: number; h: number } {
  return { w: s.w ?? w, h: s.h ?? h };
}

function sawdustPile(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 180, 50);
  const hw = idiv(w, 2);
  for (let dx = -hw; dx < hw; dx++) {
    const top = s.y + idiv(h * dx * dx, hw * hw);
    groundColumn(c, s.x + dx, top, Material.SOFT);
  }
}

function hollowLog(c: Canvas, s: StampPlacement): void {
  const { w, h } = size(s, 200, 76);
  const x0 = s.x - idiv(w, 2);
  roundedRect(x0, s.y, w, h, LOG_CORNER, true, (x, y) => setCell(c, x, y, Material.HARD));
  for (let x = x0; x < x0 + w; x++) {
    for (let y = s.y + LOG_SHELL; y < s.y + h - LOG_SHELL; y++) setCell(c, x, y, Material.EMPTY);
    groundColumn(c, x, s.y + h, Material.SOIL);
  }
}

const J = JUNGLE.stamps;

export const CLEARING: Kit = {
  presets: JUNGLE.presets,
  stamps: {
    stump: J.stump as Kit['stamps'][string],
    sawdustPile,
    hollowLog,
    leafBridge: J.leafBridge as Kit['stamps'][string],
    pit: J.pit as Kit['stamps'][string],
    stumpFort: J.leafFort as Kit['stamps'][string],
  },
  ground: Material.SOIL,
};
