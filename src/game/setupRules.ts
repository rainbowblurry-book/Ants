/**
 * Two-player Setup rules (DR-180 to DR-182, J44, J45). Pure: no Phaser.
 */
import { defaultTwoPlayer, type TwoPlayerSetup } from '../save/schema.ts';

/** 10 arenas plus Random (DR-181). */
export const ARENA_COUNT = 11;
export const ARENA_RANDOM = 10;
/** The ants-per-team range (DR-180). */
export const ANTS_MIN = 2;
export const ANTS_MAX = 4;
/** The 12 name presets, as `setup.name.N` keys (J44: "Pip" is "Peanut"). */
export const NAME_PRESETS = 12;
/** A random-arena seed is shown as 0..9999 (DR-181). */
export const RANDOM_SEEDS = 10000;

/** The map picker wraps both ways (DR-181). */
export function stepArena(arena: number, dir: 1 | -1): number {
  return (arena + dir + ARENA_COUNT) % ARENA_COUNT;
}

/** The Ants stepper stops at 2 and 4 (DR-180). */
export function stepAnts(n: number, dir: 1 | -1): number {
  return Math.max(ANTS_MIN, Math.min(ANTS_MAX, n + dir));
}

/** Equal names get " 2" on the second team (DR-180). */
export function distinctNames(names: [string, string]): [string, string] {
  return names[0] === names[1] ? [names[0], `${names[1]} 2`] : names;
}

/**
 * The Setup a Start writes (DR-182): names made distinct, the rest as chosen.
 * Rematch reuses it and only draws a new match seed.
 */
export function startSetup(s: TwoPlayerSetup): TwoPlayerSetup {
  return { ...s, names: distinctNames(s.names) };
}

/** Which team's default name a team has, for the picker's "Default" tile. */
export function defaultNameOf(team: 0 | 1): string {
  return defaultTwoPlayer().names[team];
}

/** The match seed of a fresh Start or Rematch (render-side randomness, DR-182). */
export function newMatchSeed(rand: () => number): number {
  return Math.floor(rand() * 0x7fffffff);
}
