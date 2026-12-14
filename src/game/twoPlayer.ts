/**
 * Minimal two-player setup for the M1 hot-seat slice (HANDOFF §3 stage 5).
 *
 * Builds a versus `MatchConfig` from a `TwoPlayerSetup` (DR-182 defaults with
 * J45 names): coin flip for the first team, the tap gate every TurnStart only
 * with "Pass the phone" (DR-045, DR-183, OVR-014; without it the timer waits
 * for the first input), "Hit own team" (OVR-015), the 30 s or 60 s timer
 * (DR-043), the two-player ammo row
 * (DR-034, J24) and the Jungle Home wind field (PLAN §4: Level max 2, step 1,
 * every turn). The full Setup screen is stage 7.
 *
 * ARENA (OVR-009): the real Jungle Home arena comes out of the level pipeline
 * (stage 8 and 9). Until then this is a STAND-IN: the dev arena's left half,
 * raised 80 px so the ants stand in the clear zone, mirrored so both sides are
 * the same (DR-057 arenas are mirrored). Pure: no Phaser.
 */

import type { TwoPlayerSetup } from '../save/schema.ts';
import { devArenaGrid } from '../scenes/devArena.ts';
import { defaultAmmo, type MatchConfig } from '../sim/match.ts';
import { type Ant, createAnt } from '../sim/movement.ts';
import { Rng, streamSeed } from '../sim/rng.ts';
import { Material, TerrainGrid } from '../sim/terrain.ts';
import type { Drop } from '../sim/turn.ts';
import { LevelWind } from '../sim/wind.ts';

export const ARENA_LEVEL_ID = 'arena-1';
/** How far the stand-in raises the dev arena (OVR-009). */
const RAISE = 80;
/** Spawn x for team 0 (team 1 is mirrored), in the order ants are added. */
export const SPAWN_X = [100, 330, 210, 450] as const;

export function standInArena(): TerrainGrid {
  const src = devArenaGrid();
  const g = new TerrainGrid(src.w, src.h, 'void');
  const half = src.w / 2;
  for (let x = 0; x < half; x++) {
    for (let y = 0; y < g.h; y++) {
      const sy = y + RAISE;
      const m = sy < src.h ? src.materialAt(x, sy) : Material.SOIL;
      if (m === Material.EMPTY) continue;
      g.set(x, y, m);
      g.set(src.w - 1 - x, y, m);
    }
  }
  g.drainDirty();
  return g;
}

/** First solid cell from the top at x (the feet line). */
export function feetAt(g: TerrainGrid, x: number): number {
  for (let y = 0; y < g.h; y++) if (g.solidAt(x, y)) return y;
  return g.h;
}

export function arenaAnts(g: TerrainGrid, perTeam: number): Ant[] {
  const n = Math.max(2, Math.min(4, perTeam));
  return arenaAntsFor(g, n, n);
}

/** Team 0 (Blue) on the left, team 1 (Amber) mirrored on the right; 1 to 4 ants a side. */
export function arenaAntsFor(g: TerrainGrid, blue: number, amber: number): Ant[] {
  const a = Math.max(1, Math.min(4, blue));
  const b = Math.max(1, Math.min(4, amber));
  const ants: Ant[] = [];
  for (let i = 0; i < a; i++) {
    const x = SPAWN_X[i] as number;
    ants.push(createAnt(ants.length, 0, x, feetAt(g, x), 1));
  }
  for (let i = 0; i < b; i++) {
    const x = g.w - 1 - (SPAWN_X[i] as number);
    ants.push(createAnt(ants.length, 1, x, feetAt(g, x), -1));
  }
  return ants;
}

/** OVR-028: where a pickup may land, between the two teams (x range of the stand-in arena). */
export const DROP_X = { min: 350, max: 610 } as const;
/** DR-048, J11: one drop at the end of every 3rd round, up to the round cap (DR-044). */
export const DROP_EVERY = 3;

/**
 * The pickup list of a two-player match with "Pickups" on (OVR-008, OVR-028):
 * rounds 3, 6, 9 ... alternate Honey Drop and Seed Bundle, Honey first. The x of each
 * is drawn from the match seed on its own stream, so a replay or a resume rebuilds the
 * same list. Pure.
 */
export function pickupDrops(seed: number | string, cap: number = 40): Drop[] {
  const rng = Rng.fromString(`${streamSeed(seed, ARENA_LEVEL_ID, 'terrain')}:drops`);
  const out: Drop[] = [];
  for (let round = DROP_EVERY, i = 0; round <= cap; round += DROP_EVERY, i++) {
    out.push({
      round,
      kind: i % 2 === 0 ? 'honey' : 'seeds',
      x: rng.int(DROP_X.min, DROP_X.max),
    });
  }
  return out;
}

/** Jungle Home wind (PLAN §4, DR-032): Level max 2, step 1, every turn. */
export function jungleHomeWind(): LevelWind {
  return new LevelWind({ maxAbs: 2, maxStep: 1, everyNTurns: 1 });
}

/** A versus match from a setup and a fresh match seed (DR-182). */
export function versusMatch(setup: TwoPlayerSetup, seed: number | string): MatchConfig {
  const terrain = standInArena();
  const ammo = [defaultAmmo(), defaultAmmo()];
  if (setup.starter) {
    // "Starter kit only" greys out slots 4-6 (DR-180, UI.md §4.11).
    for (const a of ammo) {
      a.grub = 0;
      a.roller = 0;
      a.plop = 0;
    }
  }
  return {
    seed,
    levelId: ARENA_LEVEL_ID,
    terrain,
    wind: jungleHomeWind(),
    ants: arenaAnts(terrain, setup.ants),
    ammo,
    friendlyFire: setup.hitOwnTeam,
    rules: {
      gate: setup.passPhone,
      timerOnInput: !setup.passPhone,
      firstTeam: 'coin',
      turnTicks: setup.timer * 60,
      ...(setup.pickups ? { drops: pickupDrops(seed) } : {}),
    },
  };
}
