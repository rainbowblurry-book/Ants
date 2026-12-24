/**
 * The campaign levels, from the level files (stage 8; PLAN §6, §8).
 *
 * Each level is a file in `public/levels/` (src/levels/catalog.ts), loaded
 * into the level store at Preload (the game) or from disk (tests). The match
 * is built from the file: terrain from the compiled mask, spawns by ground
 * scan, bottom, wind, kit and ammo, timer, dew, pickups and the boss HP
 * (src/levels/match.ts). A level's seed is fixed in its file, so a retry is
 * "the same map, the same wind" (DR-140), and a saved match rebuilds from its
 * levelId and seed (DR-047).
 *
 * Biomes 1 to 3 (L1–L30) and Level 0 (Practice, Level 70 Preview) exist now;
 * biomes 4–10 arrive in later stage 9 batches. Names: the docs give none for
 * L1–L30, so `name` is null there.
 *
 * Pure: no Phaser.
 */
import { effectiveLevel } from '../ai/botParams.ts';
import type { StringKey } from '../i18n/index.ts';
import { levelKey } from '../levels/catalog.ts';
import { levelMatchConfig } from '../levels/match.ts';
import type { Level0Part, LevelFile, LevelSlot } from '../levels/schema.ts';
import { type LoadedLevel, loadedLevel } from '../levels/store.ts';
import type { MatchConfig } from '../sim/match.ts';
import type { BotConfig } from './botConfig.ts';
import { BOT_TEAM } from './botConfig.ts';

export const LEVELS_PER_BIOME = 10;
export const BIOME_COUNT = 10;
/** How many campaign levels exist now (Biomes 1 to 7). Level 0 is apart. Stage 9 raises it to 100. */
export const BUILT_LEVELS = 70;

export type Slot = 'teach' | 'test' | 'twist' | 'rest' | 'boss';

export interface LevelDef {
  /** 1 to 100. */
  id: number;
  /** 1 to 10. */
  biome: number;
  /** 1 to 10 inside its biome. */
  index: number;
  slot: Slot;
  /** The AI index (DR-050, DR-063): the level, L − 8 on rest levels, min(100, L + 5) on bosses. */
  ai: number;
  boss: boolean;
  playerAnts: number;
  rivalAnts: number;
  /** Turns for the third acorn (DR-055, J17). */
  par: number;
  /** The Move/Aim timer in seconds (DR-043). */
  timer: number;
  /** The match seed, fixed per level (DR-140). */
  seed: number;
  /** Only a name the docs give; null for L1–L30. */
  name: string | null;
  /** The level file key (src/levels/catalog.ts). */
  key: string;
}

export function biomeOf(id: number): number {
  return Math.floor((id - 1) / LEVELS_PER_BIOME) + 1;
}

/** The wind line of the level card: the biome's (STORY), or the level's own where that is not true. */
export function windHintKey(id: number): StringKey {
  if (id === 57 || id === 58) return 'windHint.kiteSwirl';
  if (id === 70) return 'windHint.latch';
  return `windHint.${biomeOf(id) - 1}` as StringKey;
}

export function slotOf(index: number): Slot {
  if (index <= 3) return 'teach';
  if (index <= 6) return 'test';
  if (index <= 8) return 'twist';
  return index === 9 ? 'rest' : 'boss';
}

function teamCount(file: LevelFile, team: 0 | 1): number {
  return file.spawns.filter((s) => s.team === team).length;
}

/** A level of the campaign, or null if it does not exist (yet) or its file is not loaded. */
export function levelDef(id: number): LevelDef | null {
  if (!Number.isInteger(id) || id < 1 || id > BUILT_LEVELS) return null;
  const loaded = loadedLevel(levelKey(id));
  if (!loaded) return null;
  const f = loaded.file;
  return {
    id,
    biome: f.biome,
    index: ((id - 1) % LEVELS_PER_BIOME) + 1,
    slot: f.slot as Slot,
    ai: f.rival.ai,
    boss: f.boss !== null,
    playerAnts: teamCount(f, 0),
    rivalAnts: teamCount(f, 1),
    par: f.par ?? 0,
    timer: f.timer ?? 0,
    seed: f.seed,
    name: f.name,
    key: loaded.key,
  };
}

export function exists(id: number): boolean {
  return levelDef(id) !== null;
}

/**
 * The bot of a level (DR-063). A boss level passes the campaign level and the
 * boss flag, and `botParams` makes it min(100, L + 5) with the true wind; the
 * level file's AI index says the same number (checked by tests/levels.test.ts).
 * The escort shares the boss team's bot (stage 9 may split them).
 */
export function botOf(level: LevelDef): BotConfig {
  return { team: BOT_TEAM, level: level.boss ? level.id : level.ai, boss: level.boss };
}

/** True when a bot config gives a level's AI index (DR-063). */
export function botMatchesIndex(level: LevelDef): boolean {
  const b = botOf(level);
  return effectiveLevel(b.level, b.boss) === level.ai;
}

export const CAMPAIGN_LEVEL_PREFIX = 'level-';

function mustLoad(key: string): LoadedLevel {
  const l = loadedLevel(key);
  if (!l) throw new Error(`campaign: level file ${key} is not loaded`);
  return l;
}

/** The match of a level: the player (Blue) first, Amber is the bot (DR-041). */
export function campaignMatch(
  level: LevelDef,
  relaxed: boolean,
  seed: number | string = level.seed,
): MatchConfig {
  return levelMatchConfig(mustLoad(level.key), {
    levelId: `${CAMPAIGN_LEVEL_PREFIX}${level.id}`,
    seed,
    relaxed,
  });
}

// ------------------------------------------------------------- Level 0 (DR-070)

export const LEVEL0_PREFIX = 'level-0-';
export const LEVEL0_PARTS: readonly Level0Part[] = ['practice', 'preview'];

export interface Level0Def {
  part: Level0Part;
  /** The bot's AI index: 0 for Practice, 70 for the Preview (DR-070). */
  ai: number;
  playerAnts: number;
  rivalAnts: number;
  /** Seconds, or null (Practice has no timer). */
  timer: number | null;
  /** 1 for the Preview: no Restart (DR-070). */
  maxAttempts: number | null;
  seed: number;
  slot: LevelSlot;
  file: LevelFile;
}

export function level0Def(part: Level0Part): Level0Def | null {
  const loaded = loadedLevel(levelKey(0, part));
  if (!loaded) return null;
  const f = loaded.file;
  return {
    part,
    ai: f.rival.ai,
    playerAnts: teamCount(f, 0),
    rivalAnts: teamCount(f, 1),
    timer: f.timer,
    maxAttempts: f.maxAttempts,
    seed: f.seed,
    slot: f.slot,
    file: f,
  };
}

/** Level 0's bot: AI index 0 (Practice) or 70 (Preview), same kit as the player (DR-070). */
export function level0Bot(def: Level0Def): BotConfig {
  return { team: BOT_TEAM, level: def.ai, boss: false };
}

/**
 * A Level 0 match (DR-070). The Practice rule hooks (rivals pop back up at
 * 50 HP, player ants stop at 1 HP, "Next" after turn 3, Sneak Shots) are in
 * `file.practice` for the Level 0 screens (DR-150 to DR-154); the sim match
 * here is the plain fight on that arena with its scripted wind and no timer.
 */
export function level0Match(
  part: Level0Part,
  relaxed: boolean,
  seed: number | string = level0Def(part)?.seed ?? 0,
): MatchConfig {
  return levelMatchConfig(mustLoad(levelKey(0, part)), {
    levelId: `${LEVEL0_PREFIX}${part}`,
    seed,
    relaxed,
  });
}

/** The Level 0 part of a levelId, or null. */
export function level0PartOf(levelId: string): Level0Part | null {
  if (!levelId.startsWith(LEVEL0_PREFIX)) return null;
  const p = levelId.slice(LEVEL0_PREFIX.length) as Level0Part;
  return LEVEL0_PARTS.includes(p) ? p : null;
}
