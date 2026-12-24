/**
 * The level file (PLAN §8 merged schema; DR-020, DR-025, DR-026, DR-050,
 * DR-052, DR-055, DR-056, DR-070, DR-072).
 *
 * One JSON file per level in `public/levels/` holds both the recipe (the
 * `terrain` block, compiled at build time by `tools/mask-compiler.ts`) and the
 * play data. The compiled RLE mask sits next to it (`mask`), and `checksum` is
 * the FNV-1a of the mask bytes, written by the compiler and checked by the
 * validator and at load.
 *
 * Builder additions to the PLAN §8 example, all optional or null-able:
 * - `part`: Level 0 is two files, "practice" and "preview" (DR-070).
 * - stamp `w` / `h`: a stamp's size (the docs give stamp ids and positions only).
 * - `ammo` values may be "inf" (JSON has no Infinity; Level 0 practice).
 * - `pickups[].round`: a pickup that falls in at the end of that round (the
 *   DR-048 drop) instead of lying on the map from the start.
 * - `suddenDeath`: per-level dew rounds (the Level 70 Preview, DR-070).
 * - `practice`: the Level 0 Part 1 rule data (DR-070).
 * - `notes`: authoring notes (stage hand-offs).
 * - `tagline`, `windHint`, `hint`: the J48 locale keys (optional; null where the docs give no text).
 * - wind `gust` fields and `flipRound` (CP1 review A5; see src/levels/wind.ts).
 * - wind `column` fields: the DR-032 Column (The Camp's smoke updraft), at an authored x.
 * - `boss`: just `{ "id": "boss.biomeN" }` (stage 9): the PLAN §8 block's numbers (hp, phases,
 *   loop, trick, cue, cluster, escorts) live once, in the boss table of src/sim/boss.ts.
 *
 * Pure: no Phaser.
 */
import { type BossId, bossDef, isBossId } from '../sim/boss.ts';
import type { Bottom } from '../sim/terrain.ts';
import type { WeaponId } from '../sim/weapons/types.ts';

/** DR-020: every v1 level is one 960x540 screen. */
export const LEVEL_SIZE = [960, 540] as const;

export type LevelSlot = 'teach' | 'test' | 'twist' | 'rest' | 'boss' | 'practice' | 'preview';
export type KitId = 'jungle' | 'clearing' | 'camp' | 'trail' | 'garden' | 'picnic' | 'porch';
export type Level0Part = 'practice' | 'preview';

/** A stamp placed on the base terrain (DR-025). x, y, w, h in world px. */
export interface StampPlacement {
  id: string;
  x: number;
  y: number;
  flip: boolean;
  w?: number;
  h?: number;
}

/** The integer heightfield base (DR-025). `rough` is per mille (0..1000): no floats in the compiler. */
export interface BaseRecipe {
  preset: string;
  baseY: number;
  amp: number;
  rough: number;
}

export interface TerrainRecipe {
  kit: KitId;
  base: BaseRecipe;
  stamps: StampPlacement[];
}

/** A spawn: x only, y comes from a ground scan (DR-025). Ants are added in file order. */
export interface SpawnDef {
  team: 0 | 1;
  x: number;
  /** The boss ant of a boss level (DR-053). */
  boss?: boolean;
}

/**
 * Wind fields (DR-032). `level` is the DR-031 Level field; `script` is the
 * Level 0 practice wind (DR-070: 0 → 2 → 4 → ±4).
 */
export type WindFieldSpec =
  | {
      type: 'level';
      max: number;
      step: number;
      every: number;
      min?: number;
      fixedSign?: 1 | -1;
      start?: number;
    }
  | { type: 'script'; levels: number[]; thenAbs: number }
  /**
   * A DR-032 gust turn: `chancePct`% of turns blow ±`abs` for the whole turn, always toward
   * `fixedSign` if it is set (The Trail's bell gust, along the trail's wind).
   */
  | { type: 'gust'; chancePct: number; abs: number; fixedSign?: 1 | -1; apart?: boolean }
  /** The Garden's swirl (DR-032): `magnitude`, turning 45° clockwise a turn from `start` (0..7, 0 = right). */
  | { type: 'swirl'; magnitude: number; start: number }
  /**
   * A DR-032 Column (J9 smoothstep falloff): a vertical pull of `strength` px/s² (weapon factor 1)
   * centred on `x`, falling to 0 at ±`halfWidth`; `dir` −1 pulls up (an updraft). Active on 1 turn
   * in `every` (default 1 = always), on the turns where turn % every = `phase` (default 0).
   */
  | {
      type: 'column';
      x: number;
      halfWidth: number;
      strength: number;
      dir: 1 | -1;
      every?: number;
      phase?: number;
    };

export interface LevelWindSpec {
  fields: WindFieldSpec[];
  /** DR-051 twist "one mid-level wind flip": the wind blows the other way from this round on. */
  flipRound?: number;
}

/** Ammo per team pool (DR-052, DR-072). Absent weapons are 0; "inf" is unlimited. */
export type AmmoSpec = Partial<Record<WeaponId, number | 'inf'>>;

export interface PickupSpec {
  kind: 'honey' | 'seeds';
  x: number;
  /** Falls in at the end of this round (DR-048 drop). Without it the pickup lies on the map. */
  round?: number;
}

/**
 * A boss level's boss (DR-053, DR-056 "boss files"): only the boss table id. HP, phases, loop,
 * trick, cue, cluster and escorts come from the table in src/sim/boss.ts (`bossDef(id)`), so
 * they live in one place. The boss ant is the team 1 spawn marked `boss: true`.
 */
export interface BossBlock {
  id: BossId;
}

/** Level 0 Part 1 rules (DR-070). Data only in stage 8; see the notes in the file. */
export interface PracticeRules {
  /** Sparring rivals pop back up with this HP at TurnEnd. */
  rivalPopHp: number;
  /** Player ants stop at this HP (can't lose). */
  playerFloorHp: number;
  /** "Next" shows after this player turn. */
  nextAfterTurn: number;
  /** Sneak Shot: one trial shot each, per team (DR-152, J39). */
  sneakShots: Partial<Record<WeaponId, number>>;
  /** The greyed chips' unlock levels (DR-070 ruling: 14 / 24 / 34). */
  sneakUnlocks: Partial<Record<WeaponId, number>>;
}

export interface LevelFile {
  /** 1..100, or 0 for Level 0 (both parts). */
  id: number;
  part?: Level0Part;
  biome: number;
  slot: LevelSlot;
  /** Only names the docs give; the stage 8 levels have none, so null. */
  name: string | null;
  /**
   * J48 locale keys (DR-102, DR-104): the info card's tagline and wind hint, and the hint shown
   * as a turn-1 Dot card on "Retry with a hint" (J41). Optional: absent or null when the docs
   * give no text for the level.
   */
  tagline?: string | null;
  windHint?: string | null;
  hint?: string | null;
  seed: number;
  size: [number, number];
  /** Mask path, relative to `public/`. */
  mask: string;
  /** FNV-1a 32 of the mask bytes, 8 hex digits. */
  checksum: string;
  terrain: TerrainRecipe;
  bottom: Bottom;
  waterY: number | null;
  spawns: SpawnDef[];
  rival: { colony: string | null; ai: number };
  wind: LevelWindSpec;
  zones: unknown[];
  ammo: AmmoSpec;
  pickups: PickupSpec[];
  objectives: { type: 'eliminate' }[];
  par: number | null;
  /** Move/Aim timer in seconds; null for no timer (Level 0 practice). */
  timer: number | null;
  comic: string | null;
  kit: WeaponId[];
  reward: string | null;
  /** Per-team starting HP override (Level 0 only, DR-070): [team 0, team 1], null = 100. */
  teamHp: [number | null, number | null] | null;
  maxAttempts: number | null;
  boss: BossBlock | null;
  suddenDeath?: { warnRound: number; dewFromRound: number } | null;
  practice?: PracticeRules | null;
  notes?: string[];
}

const SLOTS: readonly LevelSlot[] = [
  'teach',
  'test',
  'twist',
  'rest',
  'boss',
  'practice',
  'preview',
];
const BOTTOMS: readonly Bottom[] = ['void', 'water', 'floor'];

/**
 * Shape check of a parsed level file. Returns a list of problems (empty when
 * it is fine). The rule checks (thickness, spawns, reachability) are the
 * validator's (`tools/validate-levels.ts`).
 */
export function shapeErrors(raw: unknown): string[] {
  const out: string[] = [];
  if (typeof raw !== 'object' || raw === null) return ['not an object'];
  const l = raw as Record<string, unknown>;
  const int = (k: string) => {
    if (!Number.isInteger(l[k])) out.push(`${k}: not an integer`);
  };
  int('id');
  int('biome');
  int('seed');
  if (!SLOTS.includes(l.slot as LevelSlot)) out.push(`slot: ${String(l.slot)}`);
  if (!BOTTOMS.includes(l.bottom as Bottom)) out.push(`bottom: ${String(l.bottom)}`);
  if (typeof l.mask !== 'string') out.push('mask: not a string');
  if (typeof l.checksum !== 'string' || !/^[0-9a-f]{8}$/.test(l.checksum))
    out.push('checksum: not 8 hex digits');
  const t = l.terrain as TerrainRecipe | undefined;
  if (!t || typeof t !== 'object' || !t.base || !Array.isArray(t.stamps))
    out.push('terrain: missing base or stamps');
  else {
    for (const k of ['baseY', 'amp', 'rough'] as const)
      if (!Number.isInteger(t.base[k])) out.push(`terrain.base.${k}: not an integer`);
    for (const s of t.stamps)
      for (const k of ['x', 'y', 'w', 'h'] as const)
        if (s[k] !== undefined && !Number.isInteger(s[k]))
          out.push(`stamp ${s.id}.${k}: not an integer`);
  }
  if (!Array.isArray(l.spawns) || l.spawns.length === 0) out.push('spawns: empty');
  if (!Array.isArray(l.kit) || l.kit.length === 0) out.push('kit: empty');
  for (const k of ['tagline', 'windHint', 'hint'] as const)
    if (l[k] !== undefined && l[k] !== null && typeof l[k] !== 'string')
      out.push(`${k}: not a string`);
  const w = l.wind as LevelWindSpec | undefined;
  if (!w || !Array.isArray(w.fields)) out.push('wind: no fields');
  out.push(...bossErrors(l.boss, l.spawns));
  return out;
}

/**
 * The boss block and the boss spawns (DR-053, J10): null with no `boss: true` spawn, or
 * `{ "id": <a boss table id> }` with exactly one team 1 boss spawn and the row's escort count.
 */
export function bossErrors(boss: unknown, spawns: unknown): string[] {
  const list = Array.isArray(spawns) ? (spawns as SpawnDef[]) : [];
  const marked = list.filter((s) => s.boss === true);
  if (boss === null || boss === undefined) {
    return marked.length > 0 ? ['spawns: a boss spawn on a level with no boss block'] : [];
  }
  if (typeof boss !== 'object') return ['boss: not an object'];
  const b = boss as Record<string, unknown>;
  const out: string[] = [];
  for (const k of Object.keys(b))
    if (k !== 'id')
      out.push(`boss.${k}: comes from the boss table (src/sim/boss.ts), not the file`);
  if (!isBossId(b.id)) {
    out.push(`boss.id: ${String(b.id)} is not a boss id`);
    return out;
  }
  const def = bossDef(b.id);
  if (marked.length !== 1 || marked[0]?.team !== 1) out.push('spawns: need one team 1 boss spawn');
  const escorts = list.filter((s) => s.team === 1 && s.boss !== true).length;
  if (def && escorts !== def.escorts)
    out.push(`spawns: ${escorts} escorts, the boss table says ${def.escorts}`);
  return out;
}
