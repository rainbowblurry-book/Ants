/**
 * What the screens hand each other (DR-012 flow): the data that starts a
 * Battle and the data a Results screen shows. Plain data, no Phaser.
 */
import type { Level0Part } from '../levels/schema.ts';
import type { TwoPlayerSetup } from '../save/schema.ts';
import type { Match } from '../sim/match.ts';
import type { WeaponId } from '../sim/weapons/types.ts';
import type { ComicMode } from './comic.ts';
import type { Grant } from './rewards.ts';

/** Scene keys of the screens (DR-012). `SceneKey` in nav.ts is the history name of the same. */
export const SCENE = {
  boot: 'boot',
  preload: 'preload',
  title: 'title',
  levelSelect: 'levelSelect',
  twoPlayerSetup: 'twoPlayerSetup',
  battle: 'battle',
  results: 'results',
  comic: 'comic',
  album: 'album',
  wardrobe: 'wardrobe',
} as const;

/** The scene a Battle came from, and goes back to on Quit and from Results. */
export type Origin = 'levelSelect' | 'twoPlayerSetup' | 'title';

export interface BattleCampaign {
  kind: 'campaign';
  level: number;
  /** "Retry with a hint": the aim preview stays on for this attempt (DR-104). */
  hint?: boolean;
  /** "Try it" on the weapon card (DR-142): the tray slot to pre-select. Battle may ignore it until it reads it. */
  weapon?: WeaponId;
  /** A match rebuilt from a saved slot (DR-047), and the bot's memory from it (OVR-029). */
  resumed?: {
    match: Match;
    botMemory?: Record<string, number | boolean>;
    /** Relaxed turns was on when the match began, so the slot keeps saying so. */
    relaxed?: boolean;
  };
}

export interface BattleVersus {
  kind: 'versus';
  setup: TwoPlayerSetup;
  /** Rematch gives a fresh one; the first start picks one (DR-182). */
  matchSeed?: number;
  resumed?: { match: Match };
}

/** Level 0 (DR-070, DR-150): Part 1 Practice or Part 2 the Level 70 Preview. */
export interface BattleLevel0 {
  kind: 'level0';
  part: Level0Part;
  /** A Preview match rebuilt from its slot (DR-070: Quit and Resume keep the same match). */
  resumed?: {
    match: Match;
    botMemory?: Record<string, number | boolean>;
    relaxed?: boolean;
  };
}

export type BattleStart = BattleCampaign | BattleVersus | BattleLevel0;

export interface CampaignResult {
  kind: 'campaign';
  level: number;
  won: boolean;
  /** A draw counts as a loss (DR-044). */
  draw: boolean;
  /** Goal bits of this match (`Goal`, J48). */
  goals: number;
  acorns: number;
  ownKo: number;
  ownTurns: number;
  par: number;
  boss: boolean;
  /** The level was already cleared before this match: a loss offers no skip (DR-143). */
  wasDone: boolean;
  /** Losses in a row on this level after this match. */
  losses: number;
  /** After this match: the best acorns and fewest turns, and whether this beat them (DR-140). */
  bestAcorns: number;
  bestTurns: number;
  newBest: boolean;
  /** What this win newly earned (DR-071, DR-141), already written to the save. Empty on a loss or a replay. */
  rewards?: Grant[];
}

/**
 * Start data of the Comic scene (DR-110). `level` is the Battle a first play goes on to, and
 * `weapon` the tray slot that Battle pre-selects (the Pollen card's "Try it" into L11, DR-142).
 */
export interface ComicData {
  biome: number;
  mode: ComicMode;
  level?: number;
  weapon?: WeaponId;
}

/** Start data of the Album: the page to open ("See in album"), and the screen it came from (history depth). */
export interface AlbumData {
  page?: number;
  from?: 'levelSelect' | 'results';
}

export interface VersusResult {
  kind: 'versus';
  setup: TwoPlayerSetup;
  names: [string, string];
  /** Winning team, or null for a draw (DR-044). */
  winner: number | null;
  hp: number[];
  round: number;
  /** Your own turns taken and ants knocked out, per team (the stats row, DR-145). */
  turns: number[];
  ko: number[];
  matchSeed: number;
}

/** Level 0 Part 1 is over (Next, or every Sneak Shot tried): the Ready card (DR-153). */
export interface PracticeResult {
  kind: 'practice';
}

/** The Level 70 Preview card (DR-154). */
export interface PreviewResultData {
  kind: 'preview';
  won: boolean;
  /** A result was already saved: "Already collected", Back to map / Play again; nothing saved. */
  replay: boolean;
  /** The reward newly earned (empty on a replay). */
  rewards: Grant[];
}

export type ResultData = CampaignResult | VersusResult | PracticeResult | PreviewResultData;
