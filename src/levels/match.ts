/**
 * A match from a level file (PLAN §8; DR-025 spawns by ground scan, DR-026
 * bottom, DR-032 wind, DR-043 timer, DR-044 dew, DR-048 pickups, DR-052 /
 * DR-072 kit and ammo, DR-053 boss and its loop, DR-070 Level 0 overrides, DR-071
 * fast TurnStart in L1–10).
 *
 * The match is a pure function of (level file, mask, seed, relaxed), so a
 * saved match resumes from its levelId and seed (DR-047).
 *
 * Pure: no Phaser.
 */
import { bossDef } from '../sim/boss.ts';
import type { MatchConfig } from '../sim/match.ts';
import { type Ant, createAnt } from '../sim/movement.ts';
import { ANT_CAPSULE } from '../sim/physics.ts';
import type { Ammo, Pickup } from '../sim/pickups.ts';
import { decodeRle, TerrainGrid } from '../sim/terrain.ts';
import {
  type Drop,
  dropLandingY,
  SD_DEW_ROUND_BOSS,
  SD_WARN_BEFORE,
  TURN_START_TICKS_EARLY,
  type TurnRules,
} from '../sim/turn.ts';
import { WEAPON_IDS } from '../sim/weapons/types.ts';
import { LEVEL_SIZE, type LevelFile, type PracticeRules } from './schema.ts';
import type { LoadedLevel } from './store.ts';
import { levelWind } from './wind.ts';

/** DR-071: TurnStart is 600 ms and skippable through L10. */
export const FAST_START_LAST_LEVEL = 10;

/** A fresh grid decoded from the level's RLE mask (the store keeps only the RLE bytes). */
export function levelGrid(level: LoadedLevel): TerrainGrid {
  const [w, h] = LEVEL_SIZE;
  return new TerrainGrid(w, h, level.file.bottom, decodeRle(level.mask, w * h));
}

/** DR-025 ground scan: the first solid cell from the top at x (the feet line), or the grid height. */
export function groundY(g: TerrainGrid, x: number): number {
  for (let y = 0; y < g.h; y++) if (g.solidAt(x, y)) return y;
  return g.h;
}

/** The team ammo pools: kit weapons only; Seed and "inf" are unlimited (DR-052). */
export function levelAmmo(file: LevelFile): Ammo[] {
  const pool = {} as Ammo;
  for (const id of WEAPON_IDS) {
    const v = file.ammo[id];
    const inKit = file.kit.includes(id);
    if (!inKit) pool[id] = 0;
    else if (id === 'seed' || v === 'inf') pool[id] = Number.POSITIVE_INFINITY;
    else pool[id] = v ?? 0;
  }
  // DR-072 (a): rivals use the same kit and ammo.
  return [{ ...pool }, { ...pool }];
}

/** Starting HP of a spawn: the boss table, then the Level 0 team override, else 100. */
export function spawnHp(file: LevelFile, team: 0 | 1, boss: boolean): number | null {
  const def = boss && file.boss ? bossDef(file.boss.id) : null;
  if (def) return def.hp;
  return file.teamHp?.[team] ?? null;
}

/** The boss of a boss level: its table id and the index of its ant (the marked spawn), or null. */
export function levelBoss(file: LevelFile): MatchConfig['boss'] {
  if (!file.boss) return null;
  const ant = file.spawns.findIndex((s) => s.boss === true);
  return ant < 0 ? null : { id: file.boss.id, ant };
}

/** The ants, in file order: team 0 faces right, team 1 left, feet on the ground scan. */
export function levelAnts(file: LevelFile, grid: TerrainGrid): Ant[] {
  return file.spawns.map((s, i) => {
    const ant = createAnt(i, s.team, s.x, groundY(grid, s.x), s.team === 0 ? 1 : -1);
    const hp = spawnHp(file, s.team, s.boss === true);
    if (hp !== null) ant.hp = hp;
    return ant;
  });
}

/** Pickups lying on the map from the start, at hurtbox height like a drop (turn.ts). */
export function levelPickups(file: LevelFile, grid: TerrainGrid): Pickup[] {
  const out: Pickup[] = [];
  for (const p of file.pickups) {
    if (p.round !== undefined) continue;
    const y = dropLandingY(grid, p.x);
    if (y !== null) out.push({ kind: p.kind, x: p.x, y: y - ANT_CAPSULE.centreUp });
  }
  return out;
}

export function levelDrops(file: LevelFile): Drop[] {
  return file.pickups
    .filter((p) => p.round !== undefined)
    .map((p) => ({ round: p.round as number, kind: p.kind, x: p.x }));
}

/** Turn rules from the level: timer, first team, TurnStart, dew, drops. */
export function levelRules(file: LevelFile, relaxed: boolean): Partial<TurnRules> {
  const rules: Partial<TurnRules> = {
    gate: false,
    timerOnInput: false,
    // DR-041: the player moves first in the campaign.
    firstTeam: 0,
    // DR-043: Relaxed turns give 60 s; no timer stays no timer (Level 0 practice).
    turnTicks: file.timer === null ? null : (relaxed ? 60 : file.timer) * 60,
    drops: levelDrops(file),
  };
  if (file.id >= 1 && file.id <= FAST_START_LAST_LEVEL) {
    rules.turnStartTicks = TURN_START_TICKS_EARLY;
    rules.skippableStart = true;
  }
  if (file.boss) {
    rules.dewFromRound = SD_DEW_ROUND_BOSS;
    rules.warnRound = SD_DEW_ROUND_BOSS - SD_WARN_BEFORE;
  }
  if (file.suddenDeath) {
    rules.dewFromRound = file.suddenDeath.dewFromRound;
    rules.warnRound = file.suddenDeath.warnRound;
  }
  // J20: the dew rises from the water line on a water level.
  if (file.bottom === 'water' && file.waterY !== null) rules.dewBaseY = file.waterY;
  const p = file.practice;
  if (p) Object.assign(rules, practiceRules(p));
  return rules;
}

/**
 * Level 0 Part 1 (DR-058, DR-070): it never ends by itself and the player can't lose, so there
 * is no dew and no round cap (Part 1 ends on Next); knocked-out sparring rivals pop back up at
 * `rivalPopHp`; the Sneak Shot ammo (one each, for the player's team, DR-152) arrives at the
 * TurnEnd of the player's `nextAfterTurn`-th turn, when the Dot card offers it.
 */
export function practiceRules(p: PracticeRules): Partial<TurnRules> {
  return {
    dewFromRound: Number.POSITIVE_INFINITY,
    warnRound: Number.POSITIVE_INFINITY,
    capRound: Number.POSITIVE_INFINITY,
    popBack: { team: 1, hp: p.rivalPopHp },
    bonusAmmo: { team: 0, afterTurn: p.nextAfterTurn, ammo: { ...p.sneakShots } },
  };
}

/** Level 0 Practice: the player's ants stop at `playerFloorHp` (DR-058); null elsewhere. */
export function levelHpFloor(file: LevelFile): (number | null)[] | null {
  return file.practice ? [file.practice.playerFloorHp, null] : null;
}

export interface LevelMatchOptions {
  levelId: string;
  seed: number | string;
  relaxed: boolean;
}

export function levelMatchConfig(level: LoadedLevel, opts: LevelMatchOptions): MatchConfig {
  const file = level.file;
  const terrain = levelGrid(level);
  const floor = levelHpFloor(file);
  return {
    kit: file.kit.slice(),
    ...(floor ? { hpFloor: floor } : {}),
    boss: levelBoss(file),
    seed: opts.seed,
    levelId: opts.levelId,
    terrain,
    wind: levelWind(file.wind),
    ants: levelAnts(file, terrain),
    pickups: levelPickups(file, terrain),
    ammo: levelAmmo(file),
    friendlyFire: true,
    rules: levelRules(file, opts.relaxed),
  };
}
