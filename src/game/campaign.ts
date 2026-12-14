/**
 * The campaign level list before the level pipeline (stage 7; OVR-028).
 *
 * LEVELS ARRIVE IN STAGE 8. Until then Biome 1 has ten STAND-IN levels that
 * all play the stand-in Jungle Home arena (OVR-009) against a bot. Only what
 * the docs fix is used here: slot by number (DR-051), AI index = level, with
 * the rest level at level - 8 (DR-050), par = 2 x rival ants + 2 own turns and
 * 14 for a boss (DR-055 ruling J17), the 60 s relaxed timer on teach levels
 * (DR-043 ruling), the player first in the campaign (DR-041). Rival counts:
 * 1 in L1 and 2 after (DR-050: Biome 1 rivals 1 to 2); player ants 2 (J10).
 * No level content is invented: no names, taglines, hints or rewards.
 *
 * Pure: no Phaser.
 */
import type { MatchConfig } from '../sim/match.ts';
import { defaultAmmo } from '../sim/match.ts';
import type { BotConfig } from './botConfig.ts';
import { BOT_TEAM } from './botConfig.ts';
import { arenaAntsFor, jungleHomeWind, standInArena } from './twoPlayer.ts';

export const LEVELS_PER_BIOME = 10;
export const BIOME_COUNT = 10;
/** How many levels exist now. Stage 8 raises it to 11 (Level 0 aside) and stage 9 to 100. */
export const BUILT_LEVELS = 10;

export type Slot = 'teach' | 'test' | 'twist' | 'rest' | 'boss';

export interface LevelDef {
  /** 1 to 100. */
  id: number;
  /** 1 to 10. */
  biome: number;
  /** 1 to 10 inside its biome. */
  index: number;
  slot: Slot;
  /** The bot's level (DR-063). */
  ai: number;
  boss: boolean;
  playerAnts: number;
  rivalAnts: number;
  /** Turns for the third acorn (DR-055, J17). */
  par: number;
  /** The Move/Aim timer in seconds (DR-043). */
  timer: 30 | 60;
  /** The match seed: fixed per level, so a retry has "the same map, the same wind" (DR-140). */
  seed: number;
}

export function biomeOf(id: number): number {
  return Math.floor((id - 1) / LEVELS_PER_BIOME) + 1;
}

export function slotOf(index: number): Slot {
  if (index <= 3) return 'teach';
  if (index <= 6) return 'test';
  if (index <= 8) return 'twist';
  return index === 9 ? 'rest' : 'boss';
}

/** A level of the campaign, or null if it does not exist yet. */
export function levelDef(id: number): LevelDef | null {
  if (!Number.isInteger(id) || id < 1 || id > BUILT_LEVELS) return null;
  const index = ((id - 1) % LEVELS_PER_BIOME) + 1;
  const slot = slotOf(index);
  const boss = slot === 'boss';
  const rivalAnts = id === 1 ? 1 : 2;
  return {
    id,
    biome: biomeOf(id),
    index,
    slot,
    ai: slot === 'rest' ? id - 8 : id,
    boss,
    playerAnts: 2,
    rivalAnts,
    par: boss ? 14 : 2 * rivalAnts + 2,
    timer: slot === 'teach' ? 60 : 30,
    seed: id,
  };
}

export function exists(id: number): boolean {
  return levelDef(id) !== null;
}

/** The bot of a level (DR-063). */
export function botOf(level: LevelDef): BotConfig {
  return { team: BOT_TEAM, level: level.ai, boss: level.boss };
}

export const CAMPAIGN_LEVEL_PREFIX = 'level-';

/** The match of a level: the player (Blue) first, Amber is the bot (DR-041). */
export function campaignMatch(
  level: LevelDef,
  relaxed: boolean,
  seed: number | string = level.seed,
): MatchConfig {
  const terrain = standInArena();
  return {
    seed,
    levelId: `${CAMPAIGN_LEVEL_PREFIX}${level.id}`,
    terrain,
    wind: jungleHomeWind(),
    ants: arenaAntsFor(terrain, level.playerAnts, level.rivalAnts),
    ammo: [defaultAmmo(), defaultAmmo()],
    friendlyFire: true,
    rules: {
      gate: false,
      timerOnInput: false,
      firstTeam: 0,
      turnTicks: (relaxed ? 60 : level.timer) * 60,
    },
  };
}
