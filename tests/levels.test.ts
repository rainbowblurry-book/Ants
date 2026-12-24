/**
 * The `levels` test (PLAN §10; DR-025, DR-056, DR-058, DR-070, DR-072, J50).
 *
 * Every catalog level passes the validator (tools/validate-levels.ts: size,
 * checksum and stale mask, 6 px features, 48 px tunnels, spawns, the J50 HUD
 * rule, solver reachability), its data matches the PLAN §6 tables, the
 * compiler is deterministic, and the match builder turns the file into the
 * right match. The validator itself is mutation-tested: each broken level
 * below must fail its rule. The Level 70 Preview odds (ai-cap assert 9) are
 * tests/preview-odds.test.ts.
 */

import { describe, expect, it } from 'vitest';
import { effectiveLevel } from '../src/ai/botParams.ts';
import {
  BUILT_LEVELS,
  botMatchesIndex,
  botOf,
  campaignMatch,
  level0Def,
  level0Match,
  level0PartOf,
  levelDef,
} from '../src/game/campaign.ts';
import { configFromSlot } from '../src/game/resume.ts';
import { LEVEL_KEYS, levelKey } from '../src/levels/catalog.ts';
import { compileCells, compileMask, maskChecksum } from '../src/levels/compile.ts';
import { groundY, levelGrid } from '../src/levels/match.ts';
import { type LevelFile, shapeErrors } from '../src/levels/schema.ts';
import { type LoadedLevel, loadedLevel, registerLevel } from '../src/levels/store.ts';
import { maxWindAbs, ScriptedWind } from '../src/levels/wind.ts';
import { slotOf as matchSlotOf } from '../src/save/matchSlot.ts';
import { bossDef } from '../src/sim/boss.ts';
import { Match } from '../src/sim/match.ts';
import { WIND_K } from '../src/sim/physics.ts';
import { Rng } from '../src/sim/rng.ts';
import { decodeRle, encodeRle, Material } from '../src/sim/terrain.ts';
import { dropLandingY, roundOfTurn, TURN_START_TICKS_EARLY } from '../src/sim/turn.ts';
import { catalogMismatch, readMask } from '../tools/levelFiles.ts';
import {
  checksumProblems,
  HUD_BOTTOM_MARGINS,
  HUD_SIDE_MARGINS,
  hudEnvelope,
  hudProblems,
  reachProblems,
  spawnProblems,
  thinProblems,
  tunnelProblems,
  validateLevel,
} from '../tools/validate-levels.ts';

const W = 960;
const H = 540;

function level(key: string): LoadedLevel {
  return loadedLevel(key) as LoadedLevel;
}

type Mutant = LoadedLevel & { cells: Uint8Array };

/** A level whose cells can be edited in place: its mask is the RLE of the cells as they are now. */
function mutant(key: string, file: LevelFile, cells: Uint8Array): Mutant {
  return {
    key,
    file,
    cells,
    get mask() {
      return encodeRle(this.cells);
    },
  };
}

/** A copy of a loaded level with its own file and cells, to break. */
function copy(l: LoadedLevel, edit: (f: LevelFile) => void = () => {}): Mutant {
  const file = structuredClone(l.file);
  edit(file);
  return mutant(`${l.key}-mutant`, file, levelGrid(l).cells);
}

/** A copy whose cells are recompiled from an edited recipe. */
function recompiled(l: LoadedLevel, edit: (f: LevelFile) => void): Mutant {
  const m = copy(l, edit);
  return mutant(m.key, m.file, compileCells(m.file));
}

describe('levels: every catalog level passes the validator', () => {
  it('the catalog lists exactly the files in public/levels', () => {
    expect(catalogMismatch()).toEqual([]);
    expect(LEVEL_KEYS).toHaveLength(2 + BUILT_LEVELS);
  });

  for (const key of LEVEL_KEYS) {
    it(`${key}: no rule breaks`, () => {
      const l = level(key);
      expect(l).toBeTruthy();
      expect(validateLevel(l, readMask(key))).toEqual([]);
    });
  }
});

describe('levels: the compiler', () => {
  it('is deterministic: the same recipe gives the same bytes and checksum', () => {
    for (const key of LEVEL_KEYS) {
      const f = level(key).file;
      const a = compileMask(f);
      const b = compileMask(structuredClone(f));
      expect(a).toEqual(b);
      expect(maskChecksum(a)).toBe(f.checksum);
    }
  });

  it('masks round-trip through the RLE codec and stay small', () => {
    for (const key of LEVEL_KEYS) {
      const mask = readMask(key);
      expect(encodeRle(decodeRle(mask, W * H))).toEqual(mask);
      expect(mask.length).toBeLessThan(15_000);
    }
  });

  it('the store keeps only the RLE bytes; every levelGrid() is a fresh, exact decode (C5)', () => {
    let kept = 0;
    for (const key of LEVEL_KEYS) {
      const l = level(key);
      // No decoded 518 kB cell array per level: only the key, the file and the mask bytes.
      expect(Object.keys(l).sort()).toEqual(['file', 'key', 'mask']);
      expect(l.mask).toEqual(readMask(key));
      kept += l.mask.length;
      const want = Buffer.from(compileCells(l.file));
      const a = levelGrid(l);
      expect(Buffer.from(a.cells).equals(want)).toBe(true);
      // A match may dig its grid; the next grid is still the level as compiled.
      a.cells.fill(Material.EMPTY);
      expect(Buffer.from(levelGrid(l).cells).equals(want)).toBe(true);
    }
    expect(kept).toBeLessThan(LEVEL_KEYS.length * 15_000);
  });

  it('a different seed changes a heightfield level', () => {
    const f = level(levelKey(1)).file;
    expect(maskChecksum(compileMask({ ...f, seed: f.seed + 1 }))).not.toBe(f.checksum);
  });
});

/**
 * PLAN §6 "All 100 levels", rows 1–50, and the slot table (timer 60 on teach, DR-043 ruling).
 * Ammo is Dewdrop / Pollen / Grub / Roller / Plop; null is "not unlocked yet" (not in the kit).
 */
type Row = {
  slot: string;
  you: number;
  rivals: number;
  ai: number;
  ammo: [number | null, number | null, number | null, number | null, (number | null)?];
  par: number;
};
const n = null;
const TABLE: Record<number, Row> = {
  1: { slot: 'teach', you: 2, rivals: 1, ai: 1, ammo: [n, n, n, n], par: 4 },
  2: { slot: 'teach', you: 2, rivals: 1, ai: 2, ammo: [n, n, n, n], par: 4 },
  3: { slot: 'teach', you: 2, rivals: 2, ai: 3, ammo: [n, n, n, n], par: 6 },
  4: { slot: 'test', you: 2, rivals: 2, ai: 4, ammo: [4, n, n, n], par: 6 },
  5: { slot: 'test', you: 2, rivals: 2, ai: 5, ammo: [4, n, n, n], par: 6 },
  6: { slot: 'test', you: 2, rivals: 2, ai: 6, ammo: [4, n, n, n], par: 6 },
  7: { slot: 'twist', you: 2, rivals: 2, ai: 7, ammo: [3, n, n, n], par: 6 },
  8: { slot: 'twist', you: 2, rivals: 2, ai: 8, ammo: [3, n, n, n], par: 6 },
  9: { slot: 'rest', you: 2, rivals: 2, ai: 1, ammo: [9, n, n, n], par: 6 },
  10: { slot: 'boss', you: 2, rivals: 2, ai: 15, ammo: [4, n, n, n], par: 14 },
  11: { slot: 'teach', you: 2, rivals: 2, ai: 11, ammo: [5, 3, n, n], par: 6 },
  12: { slot: 'teach', you: 2, rivals: 2, ai: 12, ammo: [5, 3, n, n], par: 6 },
  13: { slot: 'teach', you: 2, rivals: 2, ai: 13, ammo: [5, 3, n, n], par: 6 },
  14: { slot: 'test', you: 2, rivals: 3, ai: 14, ammo: [4, 3, 3, n], par: 8 },
  15: { slot: 'test', you: 2, rivals: 3, ai: 15, ammo: [4, 3, 3, n], par: 8 },
  16: { slot: 'test', you: 2, rivals: 3, ai: 16, ammo: [4, 3, 3, n], par: 8 },
  17: { slot: 'twist', you: 2, rivals: 3, ai: 17, ammo: [3, 2, 2, n], par: 8 },
  18: { slot: 'twist', you: 2, rivals: 3, ai: 18, ammo: [3, 2, 2, n], par: 8 },
  19: { slot: 'rest', you: 2, rivals: 2, ai: 11, ammo: [9, 6, 5, n], par: 6 },
  20: { slot: 'boss', you: 2, rivals: 2, ai: 25, ammo: [4, 3, 3, n], par: 14 },
  21: { slot: 'teach', you: 3, rivals: 2, ai: 21, ammo: [5, 3, 3, n], par: 6 },
  22: { slot: 'teach', you: 3, rivals: 2, ai: 22, ammo: [5, 3, 3, n], par: 6 },
  23: { slot: 'teach', you: 3, rivals: 3, ai: 23, ammo: [5, 3, 3, n], par: 8 },
  24: { slot: 'test', you: 3, rivals: 3, ai: 24, ammo: [4, 3, 3, 4], par: 8 },
  25: { slot: 'test', you: 3, rivals: 3, ai: 25, ammo: [4, 3, 3, 3], par: 8 },
  26: { slot: 'test', you: 3, rivals: 3, ai: 26, ammo: [4, 3, 3, 3], par: 8 },
  27: { slot: 'twist', you: 3, rivals: 3, ai: 27, ammo: [3, 2, 2, 2], par: 8 },
  28: { slot: 'twist', you: 3, rivals: 3, ai: 28, ammo: [3, 2, 2, 2], par: 8 },
  29: { slot: 'rest', you: 3, rivals: 2, ai: 21, ammo: [9, 6, 5, 6], par: 6 },
  30: { slot: 'boss', you: 3, rivals: 3, ai: 35, ammo: [4, 3, 3, 3], par: 14 },
  31: { slot: 'teach', you: 3, rivals: 3, ai: 31, ammo: [5, 3, 3, 4], par: 8 },
  32: { slot: 'teach', you: 3, rivals: 3, ai: 32, ammo: [5, 3, 3, 4], par: 8 },
  33: { slot: 'teach', you: 3, rivals: 3, ai: 33, ammo: [5, 3, 3, 4], par: 8 },
  34: { slot: 'test', you: 3, rivals: 3, ai: 34, ammo: [4, 3, 3, 3, 5], par: 8 },
  35: { slot: 'test', you: 3, rivals: 3, ai: 35, ammo: [4, 3, 3, 3, 4], par: 8 },
  36: { slot: 'test', you: 3, rivals: 3, ai: 36, ammo: [4, 3, 3, 3, 4], par: 8 },
  37: { slot: 'twist', you: 3, rivals: 3, ai: 37, ammo: [3, 2, 2, 2, 4], par: 8 },
  38: { slot: 'twist', you: 3, rivals: 3, ai: 38, ammo: [3, 2, 2, 2, 4], par: 8 },
  39: { slot: 'rest', you: 3, rivals: 2, ai: 31, ammo: [9, 6, 5, 6, 8], par: 6 },
  40: { slot: 'boss', you: 3, rivals: 3, ai: 45, ammo: [4, 3, 3, 3, 4], par: 14 },
  41: { slot: 'teach', you: 3, rivals: 3, ai: 41, ammo: [5, 3, 3, 4, 5], par: 8 },
  42: { slot: 'teach', you: 3, rivals: 3, ai: 42, ammo: [5, 3, 3, 4, 5], par: 8 },
  43: { slot: 'teach', you: 3, rivals: 3, ai: 43, ammo: [5, 3, 3, 4, 5], par: 8 },
  44: { slot: 'test', you: 3, rivals: 4, ai: 44, ammo: [4, 3, 3, 3, 4], par: 10 },
  45: { slot: 'test', you: 3, rivals: 4, ai: 45, ammo: [4, 3, 3, 3, 4], par: 10 },
  46: { slot: 'test', you: 3, rivals: 4, ai: 46, ammo: [4, 3, 3, 3, 4], par: 10 },
  47: { slot: 'twist', you: 3, rivals: 4, ai: 47, ammo: [3, 2, 2, 2, 4], par: 10 },
  48: { slot: 'twist', you: 3, rivals: 4, ai: 48, ammo: [3, 2, 2, 2, 4], par: 10 },
  49: { slot: 'rest', you: 3, rivals: 2, ai: 41, ammo: [9, 6, 5, 6, 8], par: 6 },
  50: { slot: 'boss', you: 3, rivals: 3, ai: 55, ammo: [4, 3, 3, 3, 4], par: 14 },
  51: { slot: 'teach', you: 4, rivals: 3, ai: 51, ammo: [5, 3, 3, 4, 5], par: 8 },
  52: { slot: 'teach', you: 4, rivals: 3, ai: 52, ammo: [5, 3, 3, 4, 5], par: 8 },
  53: { slot: 'teach', you: 4, rivals: 4, ai: 53, ammo: [5, 3, 3, 4, 5], par: 10 },
  54: { slot: 'test', you: 4, rivals: 4, ai: 54, ammo: [4, 3, 3, 3, 4], par: 10 },
  55: { slot: 'test', you: 4, rivals: 4, ai: 55, ammo: [4, 3, 3, 3, 4], par: 10 },
  56: { slot: 'test', you: 4, rivals: 4, ai: 56, ammo: [4, 3, 3, 3, 4], par: 10 },
  57: { slot: 'twist', you: 4, rivals: 4, ai: 57, ammo: [3, 2, 2, 2, 4], par: 10 },
  58: { slot: 'twist', you: 4, rivals: 4, ai: 58, ammo: [3, 2, 2, 2, 4], par: 10 },
  59: { slot: 'rest', you: 4, rivals: 2, ai: 51, ammo: [9, 6, 5, 6, 8], par: 6 },
  60: { slot: 'boss', you: 4, rivals: 3, ai: 65, ammo: [4, 3, 3, 3, 4], par: 14 },
  61: { slot: 'teach', you: 4, rivals: 3, ai: 61, ammo: [5, 3, 3, 4, 5], par: 8 },
  62: { slot: 'teach', you: 4, rivals: 3, ai: 62, ammo: [5, 3, 3, 4, 5], par: 8 },
  63: { slot: 'teach', you: 4, rivals: 4, ai: 63, ammo: [5, 3, 3, 4, 5], par: 10 },
  64: { slot: 'test', you: 4, rivals: 4, ai: 64, ammo: [4, 3, 3, 3, 4], par: 10 },
  65: { slot: 'test', you: 4, rivals: 4, ai: 65, ammo: [4, 3, 3, 3, 4], par: 10 },
  66: { slot: 'test', you: 4, rivals: 4, ai: 66, ammo: [4, 3, 3, 3, 4], par: 10 },
  67: { slot: 'twist', you: 4, rivals: 4, ai: 67, ammo: [3, 2, 2, 2, 4], par: 10 },
  68: { slot: 'twist', you: 4, rivals: 4, ai: 68, ammo: [3, 2, 2, 2, 4], par: 10 },
  69: { slot: 'rest', you: 4, rivals: 2, ai: 61, ammo: [9, 6, 5, 6, 8], par: 6 },
  70: { slot: 'boss', you: 4, rivals: 4, ai: 75, ammo: [4, 3, 3, 3, 4], par: 14 },
};

/** The kit by level number (DR-052, DR-072, DR-009): Dewdrop L4, Pollen L11, Grub L14, Roller L24, Plop L34. */
function kitAt(id: number): string[] {
  const unlocks: [string, number][] = [
    ['seed', 1],
    ['dewdrop', 4],
    ['pollen', 11],
    ['grub', 14],
    ['roller', 24],
    ['plop', 34],
  ];
  return unlocks.filter(([, at]) => id >= at).map(([w]) => w);
}

/** The biome kits and rival colonies (STORY biome table). */
const BIOME = {
  1: { kit: 'jungle', colony: 'leafcutter-louts' },
  2: { kit: 'clearing', colony: 'sawdust-sappers' },
  3: { kit: 'camp', colony: 'marshmallow-marauders' },
  4: { kit: 'trail', colony: 'pebble-punchers' },
  5: { kit: 'garden', colony: 'aphid-ranchers' },
  6: { kit: 'picnic', colony: 'crumb-bandits' },
  7: { kit: 'porch', colony: 'doorstep-dandies' },
} as const;

const PICKED_SEEDS: Readonly<Record<number, number>> = { 57: 10, 61: 12, 62: 5, 65: 11, 68: 5 };

describe('levels: Biomes 1 to 7 data match PLAN §6', () => {
  it('every built level has a row', () => {
    expect(BUILT_LEVELS).toBe(70);
    for (let id = 1; id <= BUILT_LEVELS; id++) expect(TABLE[id]).toBeDefined();
  });

  for (let id = 1; id <= BUILT_LEVELS; id++) {
    it(`L${id}`, () => {
      const row = TABLE[id] as Row;
      const def = levelDef(id);
      expect(def).not.toBeNull();
      const d = def as NonNullable<typeof def>;
      const f = level(levelKey(id)).file;
      const biome = Math.ceil(id / 10) as keyof typeof BIOME;
      expect(f.id).toBe(id);
      expect(f.biome).toBe(biome);
      // The seed is the level number, or one picked for a wind that teaches (OVR-056).
      expect(f.seed).toBe(PICKED_SEEDS[id] ?? id);
      expect(f.terrain.kit).toBe(BIOME[biome].kit);
      expect(f.rival.colony).toBe(BIOME[biome].colony);
      expect(d.slot).toBe(row.slot);
      expect([d.playerAnts, d.rivalAnts]).toEqual([row.you, row.rivals]);
      expect(d.ai).toBe(row.ai);
      expect(d.par).toBe(row.par);
      expect(d.timer).toBe(row.slot === 'teach' ? 60 : 30);
      // Kit by level number (DR-052, DR-072, DR-009).
      expect(f.kit).toEqual(kitAt(id));
      const [dew, pollen, grub, roller, plop] = row.ammo;
      expect(f.ammo.dewdrop ?? null).toBe(dew);
      expect(f.ammo.pollen ?? null).toBe(pollen);
      expect(f.ammo.grub ?? null).toBe(grub);
      expect(f.ammo.roller ?? null).toBe(roller);
      expect(f.ammo.plop ?? null).toBe(plop ?? null);
      // Every limited kit weapon has an ammo count; Seed is unlimited.
      expect(f.ammo.seed).toBe('inf');
      for (const w of f.kit) if (w !== 'seed') expect(f.ammo[w]).toBeGreaterThan(0);
      expect(f.name).toBeNull();
      expect(f.size).toEqual([W, H]);
      // DR-050, DR-063: the bot plays at the level's AI index.
      expect(botMatchesIndex(d)).toBe(true);
      expect(effectiveLevel(botOf(d).level, botOf(d).boss)).toBe(row.ai);
      // A boss level has a boss spawn on the rival team; no other level has one.
      const bosses = f.spawns.filter((s) => s.boss);
      expect(bosses.map((s) => s.team)).toEqual(row.slot === 'boss' ? [1] : []);
    });
  }

  for (const [id, first] of [
    [7, 1],
    [8, -1],
  ] as const) {
    it(`L${id} twist: the wind flips once, at the start of round 4 (DR-051, A5)`, () => {
      const m = campaignMatch(levelDef(id) as NonNullable<ReturnType<typeof levelDef>>, false);
      const w = m.wind;
      const rng = Rng.fromString(`flip${id}`);
      const seen: number[] = [];
      const told: (number | undefined)[] = [];
      for (let t = 0; t < 30; t++) {
        w.onTurnStart(t, rng);
        seen.push(w.gauge().level);
        told.push(w.gauge().next);
        expect(w.accel(100, 100, 0).x).toBe(w.accel(800, 300, 500).x);
      }
      // Rounds 1–3 (turns 0–5) blow one way, every later round the other; never calm.
      for (const [t, v] of seen.entries()) {
        expect(Math.abs(v)).toBeGreaterThanOrEqual(1);
        expect(Math.abs(v)).toBeLessThanOrEqual(2);
        expect(Math.sign(v)).toBe(roundOfTurn(t) < 4 ? first : -first);
      }
      // The gauge shows the flip a turn ahead.
      expect(told.slice(0, -1)).toEqual(seen.slice(1));
      expect(Math.sign(told[5] as number)).toBe(-first);
    });
  }

  it('L9 rest: 3 Seed Bundles (DR-051 coconut crates) and 3 Honey Drops (DR-048) fall in', () => {
    const m = campaignMatch(levelDef(9) as NonNullable<ReturnType<typeof levelDef>>, false);
    const drops = m.rules?.drops ?? [];
    expect(drops.filter((d) => d.kind === 'seeds')).toHaveLength(3);
    // DR-048: "L9 rest levels get 3" Honey Drops.
    expect(drops.filter((d) => d.kind === 'honey').map((d) => d.round)).toEqual([2, 5, 8]);
    // Each lands on dry ground (none is lost on the way down).
    for (const d of drops) expect(dropLandingY(m.terrain, d.x)).not.toBeNull();
  });

  it('L10 boss: Big Mama Leafy has 300 HP and 1 escort; a Seed Bundle every 3rd round', () => {
    const f = level(levelKey(10)).file;
    expect(f.boss).toEqual({ id: 'boss.biome1' });
    const def = bossDef(f.boss?.id ?? '');
    expect(def?.hp).toBe(300);
    expect(def?.escorts).toBe(1);
    expect(def?.cluster).toMatchObject({ count: 5, dmg: 8 });
    const m = campaignMatch(levelDef(10) as NonNullable<ReturnType<typeof levelDef>>, false);
    const rivals = m.ants.filter((a) => a.team === 1).map((a) => a.hp);
    expect(rivals.sort((a, b) => a - b)).toEqual([100, 300]);
    const drops = m.rules?.drops ?? [];
    expect(drops.map((d) => d.round)).toEqual(drops.map((_, i) => 3 * (i + 1)));
    expect(m.rules?.dewFromRound).toBe(30);
  });

  const def = (id: number) => levelDef(id) as NonNullable<ReturnType<typeof levelDef>>;

  it('The Clearing wind (DR-032): Level max 4, step 3, a new wind every 2 turns', () => {
    for (let id = 11; id <= 20; id++) {
      const f = level(levelKey(id)).file;
      expect(f.wind).toEqual({ fields: [{ type: 'level', max: 4, step: 3, every: 2 }] });
      expect(maxWindAbs(f.wind)).toBe(4);
    }
    const w = campaignMatch(def(15), false).wind;
    const rng = Rng.fromString('b2');
    const seen: number[] = [];
    for (let t = 0; t < 400; t++) {
      w.onTurnStart(t, rng);
      seen.push(w.gauge().level);
      expect(w.accel(100, 100, 0)).toEqual(w.accel(800, 300, 999));
    }
    // A round (one turn each) shares one wind; it never steps more than 3 or passes 4.
    for (let t = 0; t + 1 < seen.length; t += 2) expect(seen[t + 1]).toBe(seen[t]);
    for (let t = 2; t < seen.length; t++)
      expect(Math.abs((seen[t] as number) - (seen[t - 1] as number))).toBeLessThanOrEqual(3);
    expect(Math.max(...seen.map(Math.abs))).toBe(4);
  });

  it('The Camp wind (DR-032): Level max 1 plus a 500 px/s² smoke updraft, half-width 70', () => {
    for (let id = 21; id <= 30; id++) {
      const f = level(levelKey(id)).file;
      const col = f.wind.fields.find((x) => x.type === 'column');
      expect(col).toMatchObject({ type: 'column', halfWidth: 70, strength: 500, dir: -1 });
      expect(f.wind.fields[0]).toEqual({ type: 'level', max: 1, step: 1, every: 1 });
      expect(maxWindAbs(f.wind)).toBe(1);
      const cx = (col as { x: number }).x;
      const w = campaignMatch(def(id), false).wind;
      const rng = Rng.fromString(`b3-${id}`);
      for (let t = 0; t < 40; t++) {
        w.onTurnStart(t, rng);
        expect(Math.abs(w.gauge().level)).toBeLessThanOrEqual(1);
        // Full lift on the column's centre line, none 70 px or more away (smoothstep, J9).
        expect(w.accel(cx, 200, t * 50).y).toBe(-500);
        expect(w.accel(cx + 70, 200, 0).y).toBe(0);
        expect(w.accel(cx - 200, 200, 0).y).toBe(0);
        const half = w.accel(cx + 35, 200, 0).y;
        expect(half).toBeLessThan(0);
        expect(half).toBeGreaterThan(-500);
      }
      // The smoke rises between the teams, not over a spawn.
      for (const s of f.spawns) expect(Math.abs(s.x - cx)).toBeGreaterThanOrEqual(70);
    }
  });

  it('kits: Clearing stumps HARD, sawdust SOFT, hollow-log tunnels; Camp tents BOUNCY, marshmallow SOFT, pegs ROCK', () => {
    // The kits themselves: each recipe compiled afresh (the checked-in masks are the checksum test's).
    const cells = new Map<number, Uint8Array>();
    const at = (id: number, x: number, y: number) => {
      if (!cells.has(id)) cells.set(id, compileCells(level(levelKey(id)).file));
      return (cells.get(id) as Uint8Array)[y * W + x];
    };
    const stamp = (id: number, sid: string) => {
      const s = level(levelKey(id)).file.terrain.stamps.find((t) => t.id === sid);
      expect(s, `L${id} ${sid}`).toBeDefined();
      return s as { x: number; y: number; w: number; h: number };
    };
    const st = stamp(11, 'stump');
    expect(at(11, st.x, st.y + 10)).toBe(Material.HARD);
    const pile = stamp(11, 'sawdustPile');
    expect(at(11, pile.x, pile.y + 4)).toBe(Material.SOFT);
    // The log: a HARD shell, then a tunnel at least 48 px high (DR-025), then the shell again.
    const log = stamp(12, 'hollowLog');
    expect(at(12, log.x, log.y + 2)).toBe(Material.HARD);
    let air = 0;
    for (let y = log.y; y < log.y + log.h; y++) if (at(12, log.x, y) === Material.EMPTY) air++;
    expect(air).toBeGreaterThanOrEqual(48);
    expect(at(12, log.x, log.y + log.h - 2)).toBe(Material.HARD);
    const tent = stamp(21, 'tent');
    expect(at(21, tent.x, tent.y + 4)).toBe(Material.BOUNCY);
    expect(at(21, tent.x - tent.w / 2 + 6, tent.y + tent.h - 2)).toBe(Material.BOUNCY);
    const mm = stamp(21, 'marshmallow');
    expect(at(21, mm.x, mm.y + 4)).toBe(Material.SOFT);
    const peg = stamp(22, 'peg');
    expect(at(22, peg.x, peg.y + 4)).toBe(Material.ROCK);
    // DR-051 twists: B2 adds Biome 1's tearing bridge, B3 adds Biome 2's sawdust piles.
    for (const id of [17, 18])
      expect(at(id, stamp(id, 'leafBridge').x, stamp(id, 'leafBridge').y + 6)).toBe(Material.SOFT);
    for (const id of [27, 28]) {
      expect(stamp(id, 'tent')).toBeDefined();
      const p = stamp(id, 'sawdustPile');
      expect(at(id, p.x, p.y + 4)).toBe(Material.SOFT);
    }
  });

  for (const id of [19, 29, 39, 49, 59, 69]) {
    it(`L${id} rest: 3 Seed Bundles and 3 Honey Drops fall in (DR-048, DR-051)`, () => {
      const m = campaignMatch(def(id), false);
      const drops = m.rules?.drops ?? [];
      expect(drops.filter((d) => d.kind === 'seeds').map((d) => d.round)).toEqual([3, 6, 9]);
      expect(drops.filter((d) => d.kind === 'honey').map((d) => d.round)).toEqual([2, 5, 8]);
      for (const d of drops) expect(dropLandingY(m.terrain, d.x)).not.toBeNull();
    });
  }

  for (const [id, b] of [
    [
      20,
      { id: 'boss.biome2', hp: 330, phases: 1, escorts: 1, count: 5, dmg: 8, flavour: 'wood-chip' },
    ],
    [30, { id: 'boss.biome3', hp: 360, phases: 2, escorts: 2, count: 5, dmg: 9, flavour: 'puff' }],
    [
      40,
      {
        id: 'boss.biome4',
        hp: 390,
        phases: 2,
        escorts: 2,
        count: 6,
        dmg: 9,
        flavour: 'gravel',
        wind: 0.4,
      },
    ],
    [
      50,
      {
        id: 'boss.biome5',
        hp: 420,
        phases: 2,
        escorts: 2,
        count: 6,
        dmg: 10,
        flavour: 'pea',
        wind: 0.8,
      },
    ],
    [
      60,
      {
        id: 'boss.biome6',
        hp: 450,
        phases: 2,
        escorts: 2,
        count: 8,
        dmg: 8,
        flavour: 'sesame',
        wind: 0.8,
        r: 14,
      },
    ],
    [
      70,
      {
        id: 'boss.biome7',
        hp: 480,
        phases: 2,
        escorts: 3,
        count: 7,
        dmg: 11,
        flavour: 'button',
        wind: 0.8,
      },
    ],
  ] as const) {
    it(`L${id} boss (DR-053, DR-037, PLAN §7): ${b.id}, ${b.hp} HP, ${b.escorts} escort(s)`, () => {
      const f = level(levelKey(id)).file;
      // The file names the boss; its numbers live once, in the boss table (src/sim/boss.ts).
      expect(f.boss).toEqual({ id: b.id });
      const d = bossDef(b.id);
      expect(d).toMatchObject({ hp: b.hp, escorts: b.escorts });
      expect(d?.phases.length).toBe(b.phases);
      expect(d?.phases[0]?.loop).toEqual(['plain', 'telegraph', 'trick', 'cluster']);
      expect(d?.flavour).toBe(b.flavour);
      expect(d?.cluster).toMatchObject({ count: b.count, dmg: b.dmg, r: 'r' in b ? b.r : 20 });
      // DR-037: 0.8, ×1.2 for wood chips and puffs, ×0.5 for gravel, ×1 for peas, sesame and buttons.
      expect(d?.cluster.windFactor).toBeCloseTo('wind' in b ? b.wind : 0.96, 10);
      expect(d?.cluster.speedMul).toBe(0.7);
      const m = campaignMatch(def(id), false);
      expect(m.boss?.id).toBe(b.id);
      const rivals = m.ants.filter((a) => a.team === 1).map((a) => a.hp);
      expect(rivals.sort((a, c) => a - c)).toEqual([...Array(b.escorts).fill(100), b.hp]);
      // The boss and its escorts stand on the fortress, whose shell is HARD around a SOFT core.
      const fort = f.terrain.stamps.find((s) => s.id.endsWith('Fort')) as { x: number; y: number };
      expect(levelGrid(level(levelKey(id))).materialAt(fort.x, fort.y + 4)).toBe(Material.HARD);
      expect(levelGrid(level(levelKey(id))).materialAt(fort.x, fort.y + 60)).toBe(Material.SOFT);
      // No gap behind it: a knocked ant fell into a 16 px slot at the world's edge and shot the
      // ally standing on the same spot (CP2 review). The roof carries on to the ant wall.
      const g = levelGrid(level(levelKey(id)));
      for (let x = 900; x < 960; x += 4) {
        let y = 0;
        while (g.materialAt(x, y) === Material.EMPTY) y++;
        expect(y, `x ${x}`).toBeLessThan(fort.y + 40);
      }
      const drops = m.rules?.drops ?? [];
      expect(drops.every((d) => d.kind === 'seeds')).toBe(true);
      expect(drops.map((d) => d.round)).toEqual(drops.map((_, i) => 3 * (i + 1)));
      expect(m.rules?.dewFromRound).toBe(30);
    });
  }

  it('The Trail wind (DR-032, OVR-051): Level 3 to 4 one way for the whole level, a bell gust of +2, no bell on L40', () => {
    for (let id = 31; id <= 40; id++) {
      const f = level(levelKey(id)).file;
      const lv = f.wind.fields[0] as { fixedSign: 1 | -1 };
      expect(f.wind.fields[0]).toMatchObject({ type: 'level', min: 3, max: 4, step: 1, every: 1 });
      const sign = lv.fixedSign;
      expect(Math.abs(sign)).toBe(1);
      expect(f.wind.fields.slice(1)).toEqual(
        id === 40 ? [] : [{ type: 'gust', chancePct: 25, abs: 2, fixedSign: sign }],
      );
      const w = campaignMatch(def(id), false).wind;
      const rng = Rng.fromString(`b4-${id}`);
      let gusts = 0;
      let told: number | undefined;
      for (let t = 0; t < 400; t++) {
        w.onTurnStart(t, rng);
        const g = w.gauge();
        if (told !== undefined) expect(g.level).toBe(told);
        told = g.next;
        expect(Math.sign(g.level)).toBe(sign);
        // DR-032: the total clamps at ±5, on the gauge and in the air.
        if (g.gust) expect(Math.abs(g.level)).toBe(5);
        else expect([3, 4]).toContain(Math.abs(g.level));
        expect(w.accel(300, 200, 0).x).toBe(g.level * WIND_K);
        if (g.gust) gusts++;
      }
      if (id === 40) expect(gusts).toBe(0);
      else {
        expect(gusts).toBeGreaterThan(70);
        expect(gusts).toBeLessThan(130);
      }
    }
  });

  it('the Garden wind (DR-032): the swirl turns 45° clockwise a turn, up and down included, told exactly', () => {
    const ROUND = [
      [3, 0],
      [2, 2],
      [0, 3],
      [-2, 2],
      [-3, 0],
      [-2, -2],
      [0, -3],
      [2, -2],
    ];
    for (let id = 41; id <= 50; id++) {
      const f = level(levelKey(id)).file;
      expect(f.wind.fields).toHaveLength(1);
      const spec = f.wind.fields[0] as { type: string; magnitude: number; start: number };
      expect([spec.type, spec.magnitude]).toEqual(['swirl', 3]);
      const w = campaignMatch(def(id), false).wind;
      const rng = Rng.fromString('b5');
      for (let t = 0; t < 20; t++) {
        w.onTurnStart(t, rng);
        const [x, y] = ROUND[(spec.start + t) % 8] as [number, number];
        const [nx, ny] = ROUND[(spec.start + t + 1) % 8] as [number, number];
        // y is down the screen in the air and up on the gauge.
        expect(w.accel(300, 200, 7)).toEqual({ x: x * WIND_K, y: y * WIND_K });
        expect(w.gauge()).toEqual({
          level: x,
          vertical: 0 - y,
          gust: false,
          next: nx,
          nextVertical: 0 - ny,
        });
      }
    }
  });

  /** The gauge over many turns; checks the telegraph and that the air matches the gauge. */
  const windRun = (id: number, turns = 400) => {
    const w = campaignMatch(def(id), false).wind;
    const rng = Rng.fromString(`wind-${id}`);
    const out: { level: number; vertical: number; gust: boolean }[] = [];
    let told: number | undefined;
    let toldGust: boolean | undefined;
    for (let t = 0; t < turns; t++) {
      w.onTurnStart(t, rng);
      const g = w.gauge();
      if (t > 0) expect([g.level, g.gust], `L${id} turn ${t}`).toEqual([told, toldGust ?? false]);
      told = g.next;
      toldGust = g.nextGust;
      expect(w.accel(300, 200, 0).x).toBe(g.level * WIND_K);
      out.push(g);
    }
    return out;
  };

  it('Picnic Park wind (DR-032): Level max 1 plus a kite gust of ±3 on 35% of turns; its twists swirl', () => {
    for (let id = 51; id <= 60; id++) {
      const f = level(levelKey(id)).file.wind.fields;
      const twist = id === 57 || id === 58;
      expect(f[1]).toEqual({ type: 'gust', chancePct: 35, abs: 3 });
      if (twist) expect(f[0]).toMatchObject({ type: 'swirl', magnitude: 3 });
      else expect(f[0]).toEqual({ type: 'level', max: 1, step: 1, every: 1 });
      const run = windRun(id);
      const gusts = run.filter((g) => g.gust);
      expect(gusts.length).toBeGreaterThan(105);
      expect(gusts.length).toBeLessThan(175);
      expect(run.some((g) => g.vertical !== 0)).toBe(twist);
      if (twist) continue;
      for (const g of run) {
        const lv = Math.abs(g.level);
        if (g.gust) expect(lv >= 2 && lv <= 4).toBe(true);
        else expect(lv).toBeLessThanOrEqual(1);
      }
      for (const s of [-1, 1]) expect(gusts.some((g) => Math.sign(g.level) === s)).toBe(true);
    }
  });

  it('Porch wind (DR-032): calm, a door gust of ±5 on half the turns after a calm one, and no door gust on L70', () => {
    const calm = { type: 'level', max: 0, step: 0, every: 1 };
    for (let id = 61; id <= 70; id++) {
      const f = level(levelKey(id)).file.wind.fields;
      expect(f).toEqual(
        id === 70 ? [calm] : [calm, { type: 'gust', chancePct: 50, abs: 5, apart: true }],
      );
      const run = windRun(id);
      const gusts = run.filter((g) => g.gust);
      expect(new Set(run.filter((g) => !g.gust).map((g) => g.level))).toEqual(new Set([0]));
      if (id === 70) {
        expect(gusts).toEqual([]);
        continue;
      }
      expect(new Set(gusts.map((g) => g.level))).toEqual(new Set([-5, 5]));
      expect(gusts.length).toBeGreaterThan(105);
      expect(gusts.length).toBeLessThan(175);
    }
  });

  it('L64 is the Level 70 Preview layout, stamp for stamp (DR-070)', () => {
    const [a, b] = [level(levelKey(64)), level(levelKey(0, 'preview'))];
    expect(a.file.terrain).toEqual(b.file.terrain);
    expect(Buffer.from(a.mask).equals(Buffer.from(b.mask))).toBe(true);
  });

  it('kits: sandwiches are HARD crust and SOFT bread in layers, blankets SOFT, jelly BOUNCY; Porch pots HARD, mats SOFT, plank gaps open', () => {
    const cells = new Map<number, Uint8Array>();
    const at = (id: number, x: number, y: number) => {
      if (!cells.has(id)) cells.set(id, compileCells(level(levelKey(id)).file));
      return (cells.get(id) as Uint8Array)[y * W + x];
    };
    const each = (id: number, sid: string) => {
      const list = level(levelKey(id)).file.terrain.stamps.filter((t) => t.id === sid);
      expect(list.length, `L${id} ${sid}`).toBeGreaterThan(0);
      return list as { x: number; y: number; w: number; h: number }[];
    };
    for (const id of [51, 52, 53, 54, 55, 56, 57, 58, 60])
      for (const s of each(id, 'sandwich')) {
        const layers: [number, number][] = [];
        for (let y = s.y; y < s.y + s.h; y++) {
          const m = at(id, s.x, y) as number;
          const last = layers.at(-1);
          if (last && last[0] === m) last[1]++;
          else layers.push([m, 1]);
        }
        // Crust first, then bread, and so on; nothing thinner than 6 px (DR-025).
        for (const [i, [m, n]] of layers.entries()) {
          expect(m, `L${id} layer ${i}`).toBe(i % 2 === 0 ? Material.HARD : Material.SOFT);
          expect(n, `L${id} layer ${i}`).toBeGreaterThanOrEqual(6);
        }
        expect(layers.length).toBeGreaterThanOrEqual(5);
      }
    for (const s of each(51, 'blanket')) expect(at(51, s.x, s.y + 4)).toBe(Material.SOFT);
    // DR-051: the rest level is all jelly, and the Porch twists bring the jelly back.
    for (const id of [52, 59, 67, 68, 69])
      for (const s of each(id, 'jelly')) expect(at(id, s.x, s.y + 4)).toBe(Material.BOUNCY);
    for (const s of each(51, 'jelly')) expect(at(51, s.x, s.y + 4)).toBe(Material.BOUNCY);
    for (const s of each(65, 'plankGap')) expect(at(65, s.x, s.y + 20)).toBe(Material.EMPTY);
    for (const id of [61, 63, 65, 67])
      for (const s of each(id, 'pot')) expect(at(id, s.x, s.y + 4)).toBe(Material.HARD);
    for (const id of [61, 65, 69])
      for (const s of each(id, 'mat')) expect(at(id, s.x - 40, s.y + s.h - 2)).toBe(Material.SOFT);
    for (const s of each(61, 'plankGap')) {
      expect(at(61, s.x, s.y + 30)).toBe(Material.EMPTY);
      expect(at(61, s.x, s.y + s.h + 4)).toBe(Material.SOIL);
    }
    // A missing plank is a hole to the bottom of the world.
    for (const id of [63, 66, 68])
      for (const s of each(id, 'plankGap')) expect(at(id, s.x, H - 1)).toBe(Material.EMPTY);
  });

  it('kits: Trail pebbles ROCK, puddles WATER with dry banks, ramps BOUNCY; Garden beds SOFT, carrots and radishes HARD', () => {
    const cellsOf = (id: number) => compileCells(level(levelKey(id)).file);
    const stamps = (id: number, sid: string) => {
      const list = level(levelKey(id)).file.terrain.stamps.filter((t) => t.id === sid);
      expect(list.length, `L${id} ${sid}`).toBeGreaterThan(0);
      return list as { x: number; y: number; w: number; h: number }[];
    };
    const want: [number, string, number][] = [
      [31, 'pebble', Material.ROCK],
      [37, 'ramp', Material.BOUNCY],
      [38, 'ramp', Material.BOUNCY],
      [41, 'bed', Material.SOFT],
      [41, 'carrot', Material.HARD],
      [42, 'radish', Material.HARD],
    ];
    for (const [id, sid, m] of want) {
      const c = cellsOf(id);
      for (const s of stamps(id, sid)) expect(c[(s.y + 4) * W + s.x], `L${id} ${sid}`).toBe(m);
    }
    // Every puddle holds water, and no water cell of any level has air beside or under it.
    for (let id = 31; id <= 50; id++) {
      const f = level(levelKey(id)).file;
      const c = cellsOf(id);
      for (const s of f.terrain.stamps.filter((t) => t.id === 'puddle'))
        expect(c[(s.y + 4) * W + s.x], `L${id} puddle`).toBe(Material.WATER);
      for (let i = 0; i < c.length; i++) {
        if (c[i] !== Material.WATER) continue;
        expect([c[i - 1], c[i + 1], c[i + W]], `L${id} cell ${i}`).not.toContain(Material.EMPTY);
      }
    }
  });

  it('a boss id must name a biome boss (schema)', () => {
    const f = structuredClone(level(levelKey(20)).file);
    expect(shapeErrors(f)).toEqual([]);
    (f.boss as { id: string }).id = 'boss.foreman';
    expect(shapeErrors(f).join()).toMatch(/boss\.id/);
    (f.boss as { id: string }).id = 'boss.biome11';
    expect(shapeErrors(f).join()).toMatch(/boss\.id/);
  });
});

describe('levels: Level 0 data (DR-070)', () => {
  it('Practice: 2 v 2 Louts at AI 0, Seed/Dew/Pollen unlimited, no timer, scripted wind', () => {
    const d = level0Def('practice');
    expect(d).not.toBeNull();
    const p = d as NonNullable<typeof d>;
    expect([p.playerAnts, p.rivalAnts, p.ai, p.timer]).toEqual([2, 2, 0, null]);
    expect(p.file.practice).toMatchObject({ rivalPopHp: 50, playerFloorHp: 1, nextAfterTurn: 3 });
    expect(p.file.practice?.sneakUnlocks).toEqual({ grub: 14, roller: 24, plop: 34 });
    const m = level0Match('practice', false);
    expect(m.rules?.turnTicks).toBeNull();
    expect(m.terrain.bottom).toBe('floor');
    const a = m.ammo?.[0];
    expect(a).toMatchObject({ seed: Infinity, dewdrop: Infinity, pollen: Infinity });
    expect(a).toMatchObject({ grub: 0, roller: 0, plop: 0 });
    // A HARD stump, a slope and a gap (DR-009 judge ruling).
    const g = m.terrain;
    expect(g.cells.includes(Material.HARD)).toBe(true);
    const ys = Array.from({ length: 200 }, (_, i) => groundY(g, 700 + i));
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(40);
    const gap = level(levelKey(0, 'practice')).file.terrain.stamps.find((s) => s.id === 'pit');
    expect(gap).toBeDefined();
  });

  it('Practice wind: 0 → 2 → 4, then ±4 per round', () => {
    const w = new ScriptedWind([0, 2, 4], 4);
    const rng = Rng.fromString('t');
    const seen: number[] = [];
    const told: (number | undefined)[] = [];
    for (let t = 0; t < 12; t++) {
      w.onTurnStart(t, rng);
      seen.push(w.gauge().level);
      told.push(w.gauge().next);
    }
    // The telegraph is exact: each turn's "next" is the following turn's wind.
    expect(told.slice(0, -1)).toEqual(seen.slice(1));
    expect(seen.slice(0, 6)).toEqual([0, 0, 2, 2, 4, 4]);
    for (const v of seen.slice(6)) expect(Math.abs(v)).toBe(4);
    expect(seen[6]).toBe(seen[7]);
  });

  it('Practice: the match wind is the file ScriptedWind, 0 → 2 → 4 then ±4 (C4)', () => {
    const w = level0Match('practice', false).wind;
    expect(w).toBeInstanceOf(ScriptedWind);
    const sw = w as ScriptedWind;
    expect([sw.levels, sw.thenAbs]).toEqual([[0, 2, 4], 4]);
    const rng = Rng.fromString('c4');
    const seen: number[] = [];
    for (let t = 0; t < 10; t++) {
      w.onTurnStart(t, rng);
      seen.push(w.gauge().level);
    }
    expect(seen.slice(0, 6)).toEqual([0, 0, 2, 2, 4, 4]);
    for (const v of seen.slice(6)) expect(Math.abs(v)).toBe(4);
  });

  it('Preview wind: Level 0 + a door-gust turn of ±3 on 35% of turns, telegraphed (A5, DR-070 cap)', () => {
    const w = level0Match('preview', false).wind;
    const rng = Rng.fromString('gust');
    const seen: number[] = [];
    const told: (number | undefined)[] = [];
    const TURNS = 2000;
    for (let t = 0; t < TURNS; t++) {
      w.onTurnStart(t, rng);
      const g = w.gauge();
      seen.push(g.level);
      told.push(g.next);
      expect(g.gust).toBe(g.level !== 0);
      // Constant within the turn: the bot's plan holds whenever it fires (OVR-021).
      expect(w.accel(300, 200, 0).x).toBe(w.accel(700, 100, 999).x);
    }
    expect(told.slice(0, -1)).toEqual(seen.slice(1));
    expect(new Set(seen)).toEqual(new Set([-3, 0, 3]));
    const gusts = seen.filter((v) => v !== 0).length / TURNS;
    expect(gusts).toBeGreaterThan(0.31);
    expect(gusts).toBeLessThan(0.39);
    expect(maxWindAbs(level(levelKey(0, 'preview')).file.wind)).toBe(3);
  });

  it('Preview: 3 v 2 Porch Scouts at 60 HP, AI 70, all 6 weapons, 45 s, one attempt, dew round 10', () => {
    const d = level0Def('preview') as NonNullable<ReturnType<typeof level0Def>>;
    expect([d.playerAnts, d.rivalAnts, d.ai, d.timer, d.maxAttempts]).toEqual([3, 2, 70, 45, 1]);
    const m = level0Match('preview', false);
    expect(m.ants.filter((a) => a.team === 1).map((a) => a.hp)).toEqual([60, 60]);
    expect(m.ants.filter((a) => a.team === 0).map((a) => a.hp)).toEqual([100, 100, 100]);
    expect(m.ammo?.[0]).toEqual({
      seed: Infinity,
      dewdrop: 4,
      pollen: 3,
      grub: 3,
      roller: 3,
      plop: 4,
    });
    expect(m.ammo?.[1]).toEqual(m.ammo?.[0]);
    expect(m.rules?.turnTicks).toBe(45 * 60);
    expect([m.rules?.warnRound, m.rules?.dewFromRound]).toEqual([8, 10]);
    expect(m.rules?.drops).toEqual([{ round: 4, kind: 'honey', x: 250 }]);
    expect(level0PartOf(m.levelId)).toBe('preview');
  });
});

/**
 * Assert 9 pin (CP1 review A7/C2). The 200-seed Level 70 Preview odds (tests/preview-odds.test.ts)
 * are too slow for the default suite, so the Preview data they were measured on is pinned here.
 * Re-run PREVIEW_ODDS=1 when this changes:
 * (CP4 only renamed the terrain kit, 'porch-standin' to 'porch': the same mask, the same match.)
 *   PREVIEW_ODDS=1 npx vitest run tests/preview-odds.test.ts
 * then update the numbers in that file's header and these two values.
 */
const PREVIEW_PIN = { mask: 'adf38cbe', play: '3d406671' };

/** FNV-1a of the Preview fields the odds depend on (terrain recipe, ants, bot, wind, kit, rules). */
function previewPlayHash(f: LevelFile): string {
  const play = {
    terrain: f.terrain,
    seed: f.seed,
    bottom: f.bottom,
    waterY: f.waterY,
    spawns: f.spawns,
    rival: f.rival,
    wind: f.wind,
    ammo: f.ammo,
    pickups: f.pickups,
    timer: f.timer,
    kit: f.kit,
    teamHp: f.teamHp,
    suddenDeath: f.suddenDeath,
  };
  return maskChecksum(new TextEncoder().encode(JSON.stringify(play)));
}

describe('levels: the Level 70 Preview data is pinned for assert 9 (A7/C2)', () => {
  it('re-run PREVIEW_ODDS=1 when this changes', () => {
    const f = level(levelKey(0, 'preview')).file;
    expect(f.checksum).toBe(PREVIEW_PIN.mask);
    expect(previewPlayHash(f)).toBe(PREVIEW_PIN.play);
  });
});

describe('levels: the match from a level file', () => {
  const L1 = levelDef(1) as NonNullable<ReturnType<typeof levelDef>>;

  it('terrain is the mask, ants stand on the ground scan, the player first', () => {
    const m = campaignMatch(L1, false);
    const mask = Buffer.from(decodeRle(level(L1.key).mask, W * H));
    expect(Buffer.from(m.terrain.cells).equals(mask)).toBe(true);
    expect(m.terrain.cells).not.toBe(campaignMatch(L1, false).terrain.cells);
    for (const a of m.ants) expect(a.y).toBe(groundY(m.terrain, a.x));
    expect(m.ants.map((a) => a.team)).toEqual([0, 0, 1]);
    expect(m.rules?.firstTeam).toBe(0);
    expect(m.ammo?.[0]).toMatchObject({ seed: Infinity, dewdrop: 0, pollen: 0 });
  }, 20_000);

  it('timer: 60 on teach, 30 otherwise, Relaxed gives 60; L1–10 TurnStart 600 ms, skippable', () => {
    expect(campaignMatch(L1, false).rules?.turnTicks).toBe(3600);
    const L4 = levelDef(4) as NonNullable<ReturnType<typeof levelDef>>;
    expect(campaignMatch(L4, false).rules?.turnTicks).toBe(1800);
    expect(campaignMatch(L4, true).rules?.turnTicks).toBe(3600);
    expect(campaignMatch(L4, false).rules?.turnStartTicks).toBe(TURN_START_TICKS_EARLY);
    expect(campaignMatch(L4, false).rules?.skippableStart).toBe(true);
  });

  it('a saved match rebuilds the same match from its levelId and seed (DR-047)', () => {
    for (const [cfg, levelId] of [
      [campaignMatch(levelDef(3) as NonNullable<ReturnType<typeof levelDef>>, false), '3'],
      [level0Match('preview', false), 'level-0-preview'],
    ] as const) {
      const m = new Match(cfg);
      m.push({ kind: 'fire', weapon: 'seed', angleDeci: 450, powerMille: 600 });
      for (let i = 0; i < 900; i++) m.step();
      const slot = matchSlotOf(m, 'b1', { mode: 'campaign', levelId });
      const again = configFromSlot(slot);
      expect(again).not.toBeNull();
      const r = new Match(again as NonNullable<typeof again>);
      for (const c of m.log) {
        while (r.tick + 1 < c.tick) r.step();
        r.push(c);
      }
      while (r.tick < m.tick) r.step();
      expect(r.stateHash()).toBe(m.stateHash());
    }
  });

  it('the store refuses a mask whose checksum does not match', () => {
    const f = structuredClone(level(L1.key).file);
    const mask = readMask(L1.key);
    expect(() => registerLevel('mutant', { ...f, checksum: 'deadbeef' }, mask)).toThrow(/checksum/);
    expect(() => registerLevel('mutant', { ...f, size: [1920, 720] }, mask)).toThrow(/960x540/);
  });
});

describe('levels: the validator catches broken levels (mutation checks)', () => {
  const L1 = level(levelKey(1));
  const L2 = level(levelKey(2));

  it('a corrupted checksum and a stale mask', () => {
    const bad = copy(L1, (f) => {
      f.checksum = 'deadbeef';
    });
    expect(checksumProblems(bad, readMask(L1.key)).join()).toMatch(/checksum/);
    const mask = readMask(L1.key).slice();
    mask[0] = (mask[0] as number) === 0 ? 1 : 0;
    expect(checksumProblems(L1, mask).length).toBe(2);
    const edited = copy(L1, (f) => {
      f.terrain.base.baseY += 4;
    });
    expect(checksumProblems(edited, readMask(L1.key)).join()).toMatch(/different bytes/);
  });

  it('a wrong size', () => {
    const bad = copy(L1, (f) => {
      f.size = [1920, 720];
    });
    expect(validateLevel(bad, readMask(L1.key), { reach: false }).map((p) => p.rule)).toContain(
      'size',
    );
  });

  it('a 4 px leaf bridge is a thin feature (6 px minimum)', () => {
    const bad = recompiled(L2, (f) => {
      const leaf = f.terrain.stamps.find((s) => s.id === 'leafBridge');
      if (leaf) leaf.h = 4;
    });
    expect(thinProblems(levelGrid(bad)).length).toBeGreaterThan(0);
    // The real 8 px bridge passes.
    expect(thinProblems(levelGrid(L2))).toEqual([]);
  });

  it('a 4 px wall standing on the ground is a thin feature', () => {
    const bad = copy(L1);
    for (let y = 200; y < 300; y++) for (let x = 600; x < 604; x++) bad.cells[y * W + x] = 3;
    expect(thinProblems(levelGrid(bad)).join()).toMatch(/near \(600/);
  });

  it('a tunnel under 48 px', () => {
    const bad = copy(L1);
    const top = groundY(levelGrid(L1), 400);
    // An 8 px slab 20 px above the ground, spanning x 360..440.
    for (let y = top - 28; y < top - 20; y++)
      for (let x = 360; x < 440; x++) bad.cells[y * W + x] = 1;
    expect(tunnelProblems(levelGrid(bad)).join()).toMatch(/tunnel/);
    expect(tunnelProblems(levelGrid(L1))).toEqual([]);
  });

  it('a spawn embedded in solid, with no ground, or on a slope edge', () => {
    const buried = copy(L1);
    const x0 = L1.file.spawns[0]?.x as number;
    const y0 = groundY(levelGrid(L1), x0);
    // A 40 px slot between two walls: the ground scan still finds the floor, but the
    // ant's body overlaps both walls.
    for (let y = y0 - 60; y < y0; y++)
      for (let x = x0 - 44; x < x0 + 44; x++)
        if (Math.abs(x - x0) >= 20) buried.cells[y * W + x] = 3;
    expect(spawnProblems(buried).join()).toMatch(/embedded/);
    const air = copy(L1, (f) => {
      (f.spawns[0] as { x: number }).x = 480;
    });
    for (let y = 0; y < H; y++) for (let x = 400; x < 560; x++) air.cells[y * W + x] = 0;
    expect(spawnProblems(air).join()).toMatch(/no ground/);
    const edge = copy(L1);
    for (let y = y0 - 40; y < y0; y++)
      for (let x = x0 + 8; x < x0 + 60; x++) edge.cells[y * W + x] = 1;
    expect(spawnProblems(edge).length).toBeGreaterThan(0);
    const close = copy(L1, (f) => {
      (f.spawns[1] as { x: number }).x = x0 + 30;
    });
    expect(spawnProblems(close).join()).toMatch(/apart/);
  });

  it('J50: spawn feet under a HUD control (moved down into the left pad)', () => {
    // Lower the whole terrain by 120 px: the left ants' feet land in Hop/Flip (y ≥ 372).
    const low = copy(L1);
    low.cells.fill(0);
    for (let y = 120; y < H; y++)
      low.cells.set(levelGrid(L1).cells.subarray((y - 120) * W, (y - 119) * W), y * W);
    const p = hudProblems(low);
    expect(p.join()).toMatch(/under the HUD/);
    expect(p.join()).toMatch(/right-handed/);
    // A spawn moved under FIRE on the right side, feet at the same lowered ground.
    const fire = copy(low, (f) => {
      (f.spawns[2] as { x: number }).x = 880;
    });
    expect(hudProblems(fire).join()).toMatch(/fire \(right-handed/);
    // Left-handed only: the mirrored pad covers x 792..944.
    const left = copy(low, (f) => {
      (f.spawns[2] as { x: number }).x = 820;
    });
    expect(hudProblems(left).join()).toMatch(/left-handed/);
    expect(hudProblems(L1)).toEqual([]);
  });

  /** L1 on flat SOIL with its top at y `top`, rival moved to `rivalX` (the player ants stay). */
  function flatL1(top: number, rivalX: number) {
    const m = copy(L1, (f) => {
      (f.spawns[2] as { x: number }).x = rivalX;
    });
    m.cells.fill(Material.EMPTY);
    m.cells.fill(Material.SOIL, top * W);
    return m;
  }
  const rivalHit = (m: LoadedLevel, x: number) =>
    hudProblems(m).find((p) => p.startsWith(`spawn team 1 x ${x},`)) ?? '';

  it('J50 envelope (CP1 A2): the DR-085 margins, the notch phone, and all three feet', () => {
    // The envelope: every side margin 16..80 and bottom 16..48, plus the real notch maths.
    const env = hudEnvelope();
    expect(env.some((e) => e.m.left === 80 && e.m.bottom === 48 && e.W === 1260)).toBe(true);
    const notch = env.find((e) => e.label.startsWith('notch')) as (typeof env)[number];
    expect(notch.W).toBe(1168);
    expect(notch.m.left).toBeCloseTo(72.8, 1);
    expect(notch.m.right).toBeCloseTo(72.8, 1);
    expect(notch.m.bottom).toBeCloseTo(37.1, 1);
    expect(HUD_SIDE_MARGINS.at(-1)).toBe(80);
    expect(HUD_BOTTOM_MARGINS.at(-1)).toBe(48);
    // Ground at y 304: only a 48 bottom margin lifts the narrow power slider (y 332 at M 16) to it.
    expect(rivalHit(flatL1(304, 700), 700)).toMatch(
      /under the HUD power \(right-handed, .*bottom 48\)/,
    );
    // x 600: the slider reaches it only with a side margin of 48 or more.
    expect(rivalHit(flatL1(310, 600), 600)).toMatch(/power .*margins side (4[89]|[5-8]\d)/);
    // x 820: the ant's centre is right of every slider position (its right edge is at most
    // world x 807); its left foot (804) is not.
    expect(rivalHit(flatL1(310, 820), 820)).toMatch(/foot x 804 under the HUD power/);
    // The same ground 12 px higher is clear.
    expect(rivalHit(flatL1(298, 820), 820)).toBe('');
  });

  it('J50 envelope: the spawns the CP1 review found fail before the lift (A2)', () => {
    const lowered = (key: string, d: number) =>
      recompiled(level(key), (f) => {
        f.terrain.base.baseY += d;
        for (const st of f.terrain.stamps) st.y += d;
      });
    const l7 = hudProblems(lowered(levelKey(7), 26)).join('\n');
    expect(l7).toMatch(/team 0 x 210,.*left-handed/);
    expect(l7).toMatch(/team 1 x 780,.*right-handed/);
    expect(hudProblems(lowered(levelKey(6), 30)).join()).toMatch(/team 1 x 760,.*right-handed/);
    expect(hudProblems(lowered(levelKey(3), 16)).join()).toMatch(/team 0 x 210,.*left-handed/);
    for (const key of [levelKey(0, 'practice'), levelKey(2), levelKey(9)])
      expect(hudProblems(lowered(key, 4)).join()).toMatch(/bottom 48/);
    for (const key of LEVEL_KEYS) expect(hudProblems(level(key))).toEqual([]);
  });

  it("reach counts the level's Column: a strong down-pull between the teams blocks every shot", () => {
    const L21 = level(levelKey(21));
    expect(reachProblems(L21)).toEqual([]);
    // The same terrain with the smoke column turned into a wide 3000 px/s² down-pull in the middle.
    const down = copy(L21, (f) => {
      f.wind.fields = [
        { type: 'level', max: 1, step: 1, every: 1 },
        { type: 'column', x: 480, halfWidth: 300, strength: 3000, dir: 1 },
      ];
    });
    expect(reachProblems(down).join()).toMatch(/cannot be reached/);
  });

  it('a rival boxed in under a roof cannot be reached by the solver', () => {
    // The ground scan stands an ant on the topmost solid in its own column, so the
    // HARD box keeps a 2 px slit there; the walls and the 30 px roof stop every shot.
    const box = copy(L1);
    const rx = L1.file.spawns[2]?.x as number;
    const ry = groundY(levelGrid(L1), rx);
    for (let y = ry - 110; y < ry; y++)
      for (let x = rx - 70; x < rx + 70; x++) {
        const wall = x < rx - 58 || x >= rx + 58 || y < ry - 80;
        if (wall && Math.abs(x - rx) > 1) box.cells[y * W + x] = 3;
      }
    expect(groundY(levelGrid(box), rx)).toBe(ry);
    expect(spawnProblems(box)).toEqual([]);
    expect(reachProblems(box).join()).toMatch(/rival at x 830 cannot be reached/);
    expect(reachProblems(L1)).toEqual([]);
  });
});
