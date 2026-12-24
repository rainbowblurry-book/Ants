/**
 * Bosses: the telegraphed boss loop (DR-053 template, DR-037 cluster, DR-126 telegraph HUD,
 * DR-044 boss dew, PLAN §7; DR-054's final boss is not built yet, see "Later" below).
 *
 * ## API
 *
 * - **Ids.** `BOSS_IDS`: `boss.biome1` (Big Mama Leafy, L10), `boss.biome2` (Foreman Chip, L20),
 *   `boss.biome3` (Captain S'more, L30), `boss.biome4` (Sergeant Gravel, L40), `boss.biome5`
 *   (Rancher Rosa, L50), `boss.biome6` (Duke of Crumbs, L60), `boss.biome7` (Lady Latch, L70).
 *   `bossDef(id)` returns the table row or null;
 *   `isBossId(x)` checks a string.
 * - **Level file.** A boss level holds `"boss": { "id": "boss.biome2" }` and marks exactly one
 *   team 1 spawn `"boss": true`; the other team 1 spawns are the escorts (their count must be
 *   the row's `escorts`, J10: boss + escorts ≤ 4). HP, phases, trick, cue, cluster and escorts
 *   come from this table only (src/levels/schema.ts checks the block, src/levels/match.ts builds
 *   `MatchConfig.boss = { id, ant }`). The boss level's dew starts at round 30 (DR-044).
 * - **Match.** `Match.boss` is the `BossFight` (or null): it hooks the turn machine
 *   (`TurnBoss`), wraps the level's wind (`BossWind`) and arms the cluster on the world
 *   (`World.cluster`, read by `fire`). `bossView(fight, ants)` is what the HUD draws.
 * - **Bot.** `bossWeapons(match, ant)`: the boss's plain shot is the Seed Spitter (DR-072 b: the
 *   boss uses its plain shot, trick and cluster loop, not the unlock list); on its cluster turn
 *   the same FIRE launches the cluster, and the bot's shot sims see `World.cluster` too.
 *
 * ## The loop (counted on the boss's own turns, DR-053)
 *
 *   phase 1: plain → telegraph → trick → cluster → plain …
 *   phase 2+ (bosses with 2 phases, from 50% HP): telegraph → trick → cluster, trick strength +1,
 *   escorts refill; the phase change has its own event and banner.
 *
 * - **Telegraph (the cue).** At the TurnEnd just before the boss's telegraph turn, the trick's
 *   exact value is fixed and announced (`bossTelegraph` event, 1200 ms TurnEnd card, DR-042).
 *   The boss then fires a plain shot, and the player takes at least one full turn before the
 *   boss's next own turn: one full turn between the cue and the trick (DR-053, HANDOFF stage 9).
 * - **Trick.** At the start of the boss's trick turn (`bossTrick`) the telegraphed value takes
 *   over: a wind level is set for `rounds` rounds (2 × rounds turns, a round being one turn each,
 *   DR-044), or the level's Column fields (the updraft; L30's smoke column) pull `mul` times as
 *   hard (a level with no Column has nothing to multiply). The gauge carries it exactly:
 *   `columnMul` now and `nextColumnMul` from the cue on (src/sim/wind.ts `WindGauge`). The boss's own plain shot flies in it; its AI reads
 *   the true wind (DR-063). The trick ends early at the boss's cluster turn ("the wind decays
 *   back", R4).
 * - **Cluster.** On the cluster turn (`bossCluster`) the boss's FIRE launches the DR-037 cluster:
 *   count 5 + ⌊(b−1)/3⌋, pellet damage 8 + ⌊(b−1)/2⌋, radius 20, wind factor 0.8, apex speed
 *   ×0.7, flavour modifiers; the 60 per-ant cap holds.
 *
 * Everything is driven by the turn machine and the world: no clock, no RNG of its own (the trick
 * values are fixed by the table and the wind at the cue), so a saved match replays exactly.
 *
 * ## Later (DR-054, not built)
 *
 * Queen Gloria Glaze needs three phases with their own tricks (hood, fridge, both together), a
 * terrain pop, escorts that leave, and a sky-spawned sprinkle storm. `BossDef.phases` already
 * holds one `PhaseDef` per phase (HP threshold, loop, trick, refill), so she is a new row plus
 * those trick kinds; sky spawns are not in `ClusterSpec` yet.
 *
 * Pure: no Phaser, no clock.
 */
import { type Ant, isActive } from './movement.ts';
import { WIND_K } from './physics.ts';
import type { Rng } from './rng.ts';
import {
  nextAnt,
  TURN_END_BOSS_CARD_TICKS,
  TURN_END_BOSS_PHASE_TICKS,
  type TurnBoss,
  type TurnHost,
  type TurnMachine,
} from './turn.ts';
import type { ClusterSpec, WeaponId, World } from './weapons/types.ts';
import {
  ColumnWind,
  CompositeWind,
  type Vec2,
  WIND_MAX_LEVEL,
  type WindField,
  type WindGauge,
} from './wind.ts';

export const BOSS_IDS = [
  'boss.biome1',
  'boss.biome2',
  'boss.biome3',
  'boss.biome4',
  'boss.biome5',
  'boss.biome6',
  'boss.biome7',
] as const;
export type BossId = (typeof BOSS_IDS)[number];

/** One step of the boss loop, on the boss's own turns (DR-053). */
export type LoopStep = 'plain' | 'telegraph' | 'trick' | 'cluster';

/**
 * A boss trick (DR-053 table):
 * - `gust`: the wind is set to `strength` levels blowing away from the boss. With `back` (the Duke
 *   of Crumbs' napkin flag, "+4 then −3") it blows that way for the first round only, then `back`
 *   levels toward the boss for the rest.
 * - `flip`: the wind is set to `strength` levels against the wind blowing at the cue
 *   (away from the boss when that wind is calm).
 * - `updraft`: the level's updraft (its Column fields) is multiplied by `strength`.
 * - `vane`: the wind is held at `strength` levels blowing away from the boss, with no up or down
 *   part: a swirl stands still while the vane is tied (Rancher Rosa, OVR-051).
 */
export type TrickKind = 'gust' | 'flip' | 'updraft' | 'vane';

export interface TrickDef {
  kind: TrickKind;
  /** Locale key stem: the trick's name is `bossTrick.<name>`. */
  name: string;
  /** Wind levels (gust, flip; clamped to ±5, DR-032) or the updraft multiplier. */
  strength: number;
  /** Rounds it lasts (a round is one turn each, DR-044). */
  rounds: number;
  /** `gust` only: from its second round it blows this many levels the other way. */
  back?: number;
}

/** One phase of a boss (DR-053 phases; DR-054 has three). */
export interface PhaseDef {
  /** The phase starts at the TurnEnd where the boss's HP is at or below this. */
  fromHp: number;
  loop: readonly LoopStep[];
  trick: TrickDef;
  /** Escorts come back at full HP when this phase starts. */
  refill: boolean;
}

export interface BossDef {
  id: BossId;
  /** b in DR-037 (boss 1..10). */
  index: number;
  biome: number;
  /** The campaign level it is fought on. */
  level: number;
  /** Locale key of the boss's name. */
  nameKey: string;
  /** Locale key of the cue line on the telegraph banner (DR-126). */
  cueKey: string;
  hp: number;
  /** Phase 1 first; `phases.length` is the table's "Phases" column. */
  phases: readonly PhaseDef[];
  /** The telegraph cue (DR-053 table): for the art and audio stages. */
  cue: { visual: string; sound: string };
  flavour: ClusterFlavour;
  cluster: ClusterSpec;
  escorts: number;
}

// ------------------------------------------------------------------ cluster

/** The DR-037 cluster template: pellet radius, wind factor and apex speed. */
export const CLUSTER_R = 20;
export const CLUSTER_WIND_FACTOR = 0.8;
export const CLUSTER_SPEED_MUL = 0.7;

export type ClusterFlavour = 'seed' | 'wood-chip' | 'puff' | 'gravel' | 'pea' | 'sesame' | 'button';

/** DR-037 flavour modifiers (biomes 1–7; the rest arrive with their bosses). */
export const FLAVOURS: Readonly<
  Record<
    ClusterFlavour,
    { wind: number; gravity: number; count: number; dmg: number; bounce?: number; r?: number }
  >
> = {
  seed: { wind: 1, gravity: 1, count: 0, dmg: 0 },
  'wood-chip': { wind: 1.2, gravity: 1, count: 0, dmg: 0 },
  puff: { wind: 1.2, gravity: 0.6, count: 0, dmg: 0 },
  gravel: { wind: 0.5, gravity: 1.2, count: 0, dmg: 0 },
  pea: { wind: 1, gravity: 1, count: 0, dmg: 0, bounce: 0.5 },
  sesame: { wind: 1, gravity: 1, count: 2, dmg: -2, r: 14 },
  button: { wind: 1, gravity: 1, count: 0, dmg: 0, bounce: 0.6 },
};

/** The cluster of boss b (DR-037): count 5 + ⌊(b−1)/3⌋, damage 8 + ⌊(b−1)/2⌋, plus the flavour. */
export function clusterFor(b: number, flavour: ClusterFlavour): ClusterSpec {
  const f = FLAVOURS[flavour];
  return {
    count: 5 + Math.floor((b - 1) / 3) + f.count,
    dmg: 8 + Math.floor((b - 1) / 2) + f.dmg,
    r: f.r ?? CLUSTER_R,
    windFactor: CLUSTER_WIND_FACTOR * f.wind,
    speedMul: CLUSTER_SPEED_MUL,
    gravityMul: f.gravity,
    ...(f.bounce !== undefined ? { bounce: f.bounce } : {}),
  };
}

// -------------------------------------------------------------------- table

const LOOP_1: readonly LoopStep[] = ['plain', 'telegraph', 'trick', 'cluster'];
/** From phase 2 the loop shortens by one round (DR-053): telegraph, trick, cluster. */
const LOOP_2: readonly LoopStep[] = ['telegraph', 'trick', 'cluster'];

/** The standard phases: one, or a second at 50% HP with trick strength +1 and a refill. */
function standardPhases(hp: number, count: number, trick: TrickDef): PhaseDef[] {
  const out: PhaseDef[] = [{ fromHp: hp, loop: LOOP_1, trick, refill: false }];
  if (count >= 2) {
    out.push({
      fromHp: hp / 2,
      loop: LOOP_2,
      trick: {
        ...trick,
        strength: trick.strength + 1,
        ...(trick.back !== undefined ? { back: trick.back + 1 } : {}),
      },
      refill: true,
    });
  }
  return out;
}

function row(o: {
  id: BossId;
  index: number;
  hp: number;
  phases: number;
  trick: TrickDef;
  cue: { visual: string; sound: string };
  flavour: ClusterFlavour;
  escorts: number;
}): BossDef {
  return {
    id: o.id,
    index: o.index,
    biome: o.index,
    level: o.index * 10,
    nameKey: `boss.${o.id.slice('boss.'.length)}`,
    cueKey: `bossCue.${o.id.slice('boss.'.length)}`,
    hp: o.hp,
    phases: standardPhases(o.hp, o.phases, o.trick),
    cue: o.cue,
    flavour: o.flavour,
    cluster: clusterFor(o.index, o.flavour),
    escorts: o.escorts,
  };
}

/** DR-053 / PLAN §7 rows 1–7 (cluster numbers from DR-037, J13). */
export const BOSSES: Readonly<Record<BossId, BossDef>> = {
  'boss.biome1': row({
    id: 'boss.biome1',
    index: 1,
    hp: 300,
    phases: 1,
    // "leaf gust, away from boss, +3, 1 round"
    trick: { kind: 'gust', name: 'leafGust', strength: 3, rounds: 1 },
    cue: { visual: 'giant leaf lifts', sound: 'rustle-whoosh' },
    flavour: 'seed',
    escorts: 1,
  }),
  'boss.biome2': row({
    id: 'boss.biome2',
    index: 2,
    hp: 330,
    phases: 1,
    // "sawdust storm, flips wind, 3, 2 rounds"
    trick: { kind: 'flip', name: 'sawdustStorm', strength: 3, rounds: 2 },
    cue: { visual: 'dust swirls', sound: 'hammering clatter' },
    flavour: 'wood-chip',
    escorts: 1,
  }),
  'boss.biome3': row({
    id: 'boss.biome3',
    index: 3,
    hp: 360,
    phases: 2,
    // "smoke thickens, updraft ×2, 2 rounds"
    trick: { kind: 'updraft', name: 'smokeThickens', strength: 2, rounds: 2 },
    cue: { visual: 'dark smoke puffs', sound: 'crackle swell' },
    flavour: 'puff',
    escorts: 2,
  }),
  'boss.biome4': row({
    id: 'boss.biome4',
    index: 4,
    hp: 390,
    phases: 2,
    // "bike gust, 5, 1 round". Phase 2's +1 clamps to 5 (DR-032): it only comes round sooner.
    trick: { kind: 'gust', name: 'bikeGust', strength: 5, rounds: 1 },
    cue: { visual: 'bell rings', sound: 'bell + bike whoosh' },
    flavour: 'gravel',
    escorts: 2,
  }),
  'boss.biome5': row({
    id: 'boss.biome5',
    index: 5,
    hp: 420,
    phases: 2,
    // "vane sets wind, 4, 2 rounds"
    trick: { kind: 'vane', name: 'weatherVane', strength: 4, rounds: 2 },
    cue: { visual: 'weather vane spins', sound: 'creak' },
    flavour: 'pea',
    escorts: 2,
  }),
  'boss.biome6': row({
    id: 'boss.biome6',
    index: 6,
    hp: 450,
    phases: 2,
    // "napkin flag gusts, +4 then −3, 2 rounds": one round each way.
    trick: { kind: 'gust', name: 'napkinFlag', strength: 4, rounds: 2, back: 3 },
    cue: { visual: 'napkin flag stiffens', sound: 'flap' },
    flavour: 'sesame',
    escorts: 2,
  }),
  'boss.biome7': row({
    id: 'boss.biome7',
    index: 7,
    hp: 480,
    phases: 2,
    // "door propped, sustained 3, 3 rounds"
    trick: { kind: 'gust', name: 'doorPropped', strength: 3, rounds: 3 },
    cue: { visual: 'door swings open', sound: 'long creak' },
    flavour: 'button',
    escorts: 3,
  }),
};

export function isBossId(x: unknown): x is BossId {
  return typeof x === 'string' && (BOSS_IDS as readonly string[]).includes(x);
}

/** The boss table row, or null for an unknown id. */
export function bossDef(id: string): BossDef | null {
  return isBossId(id) ? BOSSES[id] : null;
}

/** The boss's plain shot (DR-072 b): what the bot may fire with the boss ant. */
export const BOSS_PLAIN_WEAPON: WeaponId = 'seed';

// ------------------------------------------------------------------- tricks

/** A trick's value, fixed at the cue so the telegraph is exact (DR-126). */
export interface TrickValue {
  kind: TrickKind;
  name: string;
  /** The horizontal level it sets (gust, flip), else null. */
  level: number | null;
  /** The updraft multiplier (updraft), else 1. */
  mul: number;
  rounds: number;
  /** The level it sets from its second round (a gust with `back`), else null: `level` all along. */
  backLevel: number | null;
}

export interface ActiveTrick extends TrickValue {
  /** Turns left including the current one. */
  turnsLeft: number;
}

function clampLevel(v: number): number {
  return v < -WIND_MAX_LEVEL ? -WIND_MAX_LEVEL : Math.min(v, WIND_MAX_LEVEL);
}

/**
 * The value of `trick` cued now (DR-053): `away` is the sign of a wind blowing away from the
 * boss, `windNow` the level blowing at the cue.
 */
export function trickValue(trick: TrickDef, away: 1 | -1, windNow: number): TrickValue {
  const base = { kind: trick.kind, name: trick.name, rounds: trick.rounds, backLevel: null };
  if (trick.kind === 'updraft') return { ...base, level: null, mul: trick.strength };
  const w = Math.round(windNow);
  const sign = trick.kind === 'flip' && w !== 0 ? (w > 0 ? -1 : 1) : away;
  return {
    ...base,
    level: clampLevel(sign * trick.strength),
    mul: 1,
    backLevel: trick.back === undefined ? null : clampLevel(-sign * trick.back),
  };
}

/** The level a trick sets with `turnsLeft` turns still to blow (null: an updraft trick). */
export function trickLevelAt(t: TrickValue, turnsLeft: number): number | null {
  // Its first round is its first two turns (DR-044).
  return t.backLevel !== null && turnsLeft <= 2 * (t.rounds - 1) ? t.backLevel : t.level;
}

// --------------------------------------------------------------------- wind

/**
 * The Column fields of a wind: a Column, the Columns of a Composite, or those inside a wrapper
 * with an `inner` field (`BossWind`, src/levels/wind.ts `FlipWind`), at any depth.
 */
export function columnsOf(w: WindField): ColumnWind[] {
  if (w instanceof ColumnWind) return [w];
  if (w instanceof CompositeWind) return w.children.flatMap(columnsOf);
  const inner = (w as { inner?: WindField }).inner;
  return inner ? columnsOf(inner) : [];
}

/**
 * The level's wind with the boss's trick on top (DR-032: "a scheduled gust or amplifier on the
 * same fields"). The inner field keeps its own schedule (and its `wind` stream draws) under the
 * trick, so the wind after the trick is the one the level would have had.
 */
export class BossWind implements WindField {
  readonly inner: WindField;
  /** The level's Column fields (DR-032 updrafts) inside `inner`: what an updraft trick multiplies. */
  readonly columns: readonly ColumnWind[];
  private readonly fight: BossFight;

  constructor(inner: WindField, fight: BossFight) {
    this.inner = inner;
    this.columns = columnsOf(inner);
    this.fight = fight;
  }

  onTurnStart(turn: number, rng: Rng): void {
    this.inner.onTurnStart(turn, rng);
  }

  accel(x: number, y: number, tick: number): Vec2 {
    const a = this.inner.accel(x, y, tick);
    const t = this.fight.active;
    if (!t) return a;
    let col = 0;
    for (const c of this.columns) col += c.accel(x).y;
    // Updraft ×mul: the Columns' pull counts mul times; the rest of the wind is untouched.
    const level = trickLevelAt(t, t.turnsLeft);
    if (level === null) return { x: a.x, y: a.y + (t.mul - 1) * col };
    return { x: level * WIND_K, y: t.kind === 'vane' ? col : a.y };
  }

  gauge(tick?: number): WindGauge {
    const g = this.inner.gauge(tick);
    const t = this.fight.active;
    const out: WindGauge = { ...g };
    // A trick that holds the wind level holds a gust turn's too.
    const level = t ? trickLevelAt(t, t.turnsLeft) : null;
    if (level !== null) {
      out.level = level;
      out.gust = false;
    }
    if (t?.kind === 'vane') out.vertical = 0;
    if (t && t.level === null) out.columnMul = t.mul;
    const next = this.fight.nextLevel();
    if (next !== null) {
      out.next = next;
      if (g.nextGust) out.nextGust = false;
      if (next !== level) out.nextTrick = true;
    }
    if (g.nextVertical !== undefined && this.fight.nextHoldsVertical()) out.nextVertical = 0;
    const mul = this.fight.nextColumnMul();
    if (mul !== 1) out.nextColumnMul = mul;
    return out;
  }
}

// -------------------------------------------------------------------- fight

export interface BossConfig {
  id: BossId;
  /** The boss ant's index in the match. */
  ant: number;
}

/** What the HUD shows (DR-126). */
export interface BossView {
  id: BossId;
  nameKey: string;
  cueKey: string;
  hp: number;
  maxHp: number;
  /** One segment per phase (DR-126), and the phase now (1-based). */
  segments: number;
  phase: number;
  /**
   * A cued trick that has not fired yet: the dashed "Next" chip and the ghost arrow. `inTurns` is
   * how many turns the player still gets before it (one per living rival, the one now included).
   */
  next: {
    name: string;
    level: number | null;
    /** The level it turns to after its first round, null when it does not (or is cut first). */
    backLevel: number | null;
    mul: number;
    inTurns: number;
  } | null;
  /** The trick blowing now: the solid chip with rounds left. */
  active: {
    name: string;
    level: number | null;
    /** The level it turns to after its first round (the Duke's flag), until it has. */
    backLevel: number | null;
    mul: number;
    roundsLeft: number;
  } | null;
}

/**
 * One boss fight: the loop state machine, the trick wind and the cluster arm. Created by `Match`
 * from `MatchConfig.boss`; every field below is sim state (in `stateNumbers`).
 */
export class BossFight implements TurnBoss {
  readonly def: BossDef;
  readonly ant: number;
  readonly maxHp: number;
  /** The escorts (the boss's team mates) and where and how strong they started. */
  readonly escorts: readonly number[];
  private readonly escortStart: readonly { x: number; y: number; hp: number }[];
  readonly wind: BossWind;
  /** 1-based phase. */
  phase = 1;
  /** Index in the phase's loop of the boss's next own turn. */
  step = 0;
  /** The boss's own turns begun so far. */
  ownTurns = 0;
  /** The step of the boss's current own turn; null on other turns. */
  current: LoopStep | null = null;
  /** The cued trick waiting for the boss's trick turn. */
  pending: TrickValue | null = null;
  /** The trick in force. */
  active: ActiveTrick | null = null;
  /** Turn indices of the last cue and the last trick (−1: none yet). */
  telegraphTurn = -1;
  trickTurn = -1;
  readonly world: World;
  private machine: TurnMachine | null = null;

  constructor(cfg: BossConfig, world: World) {
    const def = bossDef(cfg.id);
    if (!def) throw new RangeError(`boss: unknown id ${cfg.id}`);
    const me = world.ants[cfg.ant];
    if (!me) throw new RangeError('boss: no boss ant');
    this.def = def;
    this.ant = cfg.ant;
    this.world = world;
    this.maxHp = me.hp;
    const escorts: number[] = [];
    world.ants.forEach((a, i) => {
      if (a.team === me.team && i !== cfg.ant) escorts.push(i);
    });
    this.escorts = escorts;
    this.escortStart = escorts.map((i) => {
      const a = world.ants[i] as Ant;
      return { x: a.x, y: a.y, hp: a.hp };
    });
    this.wind = new BossWind(world.wind, this);
    world.wind = this.wind;
  }

  private get phaseDef(): PhaseDef {
    return this.def.phases[this.phase - 1] as PhaseDef;
  }

  /** The loop of the current phase. */
  get loop(): readonly LoopStep[] {
    return this.phaseDef.loop;
  }

  /** The step the boss's next own turn plays. */
  get nextStep(): LoopStep {
    return this.loop[this.step] as LoopStep;
  }

  private get bossAnt(): Ant {
    return this.world.ants[this.ant] as Ant;
  }

  /** Sign of a wind blowing away from the boss (toward the player's side). */
  private away(): 1 | -1 {
    return this.bossAnt.x < this.world.grid.w / 2 ? 1 : -1;
  }

  /** The ant whose turn comes next, from the machine's state now (−1 if none). */
  private nextAntIndex(m: TurnMachine): number {
    const teams = m.lastAnt.length;
    const team = (m.team + 1) % teams;
    return nextAnt(this.world.ants, team, m.lastAnt[team] ?? -1);
  }

  /** Turns from this one to the boss's next own turn, as the rivals stand now. */
  private turnsToBoss(m: TurnMachine): number {
    const teams = m.lastAnt.length;
    const team = this.bossAnt.team;
    const alive = this.world.ants.filter((a) => a.team === team && isActive(a)).length;
    let turns = (team - m.team + teams) % teams || teams;
    let ant = nextAnt(this.world.ants, team, m.lastAnt[team] ?? -1);
    for (let k = 1; k < alive && ant !== this.ant; k++) {
      ant = nextAnt(this.world.ants, team, ant);
      turns += teams;
    }
    return turns;
  }

  /** How many turns the player still gets before the cued trick fires (this one included). */
  playerTurnsToTrick(): number {
    const m = this.machine;
    if (!m) return 0;
    const team = this.bossAnt.team;
    const alive = this.world.ants.filter((a) => a.team === team && isActive(a)).length;
    // Before the telegraph turn itself, the whole round of rivals is still to come.
    if (this.nextStep === 'telegraph') return alive;
    return Math.min(alive, Math.ceil(this.turnsToBoss(m) / 2));
  }

  /**
   * Rounds between the boss's trick turn and its cluster turn, which ends the trick (OVR-045): one
   * for each living rival.
   */
  roundsToCluster(): number {
    const team = this.bossAnt.team;
    return this.world.ants.filter((a) => a.team === team && isActive(a)).length;
  }

  /** Rounds the trick in force still blows: the boss's cluster turn ends it early (OVR-045). */
  trickRoundsLeft(): number {
    const t = this.active;
    if (!t) return 0;
    const m = this.machine;
    const cut = m && isActive(this.bossAnt) && this.nextStep === 'cluster';
    return Math.ceil((cut ? Math.min(t.turnsLeft, this.turnsToBoss(m)) : t.turnsLeft) / 2);
  }

  /**
   * The trick in force on the next turn, or null when the level's own wind blows then: the
   * trick still running past this turn, or the cued trick if the boss's trick turn is next.
   */
  private nextTrick(): (TrickValue & { at: number | null }) | null {
    const m = this.machine;
    if (!m) return null;
    const bossNext = isActive(this.bossAnt) && this.nextAntIndex(m) === this.ant;
    if (bossNext && this.nextStep === 'cluster') return null;
    // A trick that fires next turn takes over from one still running.
    const p = this.pending;
    if (bossNext && this.nextStep === 'trick' && p) return { ...p, at: p.level };
    const t = this.active;
    if (t && t.turnsLeft > 1) return { ...t, at: trickLevelAt(t, t.turnsLeft - 1) };
    return null;
  }

  /**
   * The horizontal level the boss sets for the next turn, or null when the level's own wind
   * blows then (the gauge's exact `next`, DR-031).
   */
  nextLevel(): number | null {
    return this.nextTrick()?.at ?? null;
  }

  /** The next turn's wind has no up or down part because a `vane` trick holds it. */
  nextHoldsVertical(): boolean {
    return this.nextTrick()?.kind === 'vane';
  }

  /** The updraft multiplier on the next turn (the gauge's `nextColumnMul`), 1 when none. */
  nextColumnMul(): number {
    const t = this.nextTrick();
    return t && t.level === null ? t.mul : 1;
  }

  // ------------------------------------------------------------ turn hooks

  turnBegin(host: TurnHost, m: TurnMachine): void {
    this.machine = m;
    host.world.cluster = null;
    if (this.active) {
      this.active.turnsLeft -= 1;
      if (this.active.turnsLeft <= 0) this.active = null;
    }
    this.current = null;
    if (m.ant !== this.ant) return;
    const loop = this.loop;
    const kind = loop[this.step] as LoopStep;
    this.step = (this.step + 1) % loop.length;
    this.ownTurns += 1;
    const tick = host.world.tick;
    if (kind === 'trick' && this.pending) {
      const p = this.pending;
      this.pending = null;
      this.active = { ...p, turnsLeft: 2 * p.rounds };
      this.trickTurn = m.turn;
      host.events.push({ tick, kind: 'bossTrick', turn: m.turn, trick: p.name });
      this.current = 'trick';
      return;
    }
    if (kind === 'cluster') {
      // R4: the cluster fires and the wind decays back.
      this.active = null;
      host.world.cluster = { ant: this.ant, spec: this.def.cluster };
      host.events.push({ tick, kind: 'bossCluster', turn: m.turn });
      this.current = 'cluster';
      return;
    }
    // A trick turn with nothing cued (never after a cue) is a plain shot: no unseen tricks.
    this.current = kind === 'trick' ? 'plain' : kind;
  }

  beforeJudge(host: TurnHost, m: TurnMachine): number {
    const boss = this.bossAnt;
    const next = this.def.phases[this.phase];
    if (!next || !isActive(boss) || boss.hp > next.fromHp) return 0;
    this.phase += 1;
    if (next.refill) this.refill(m);
    // A cued trick still fires (never an unfired cue); otherwise the new loop starts.
    this.step = this.pending ? Math.max(0, next.loop.indexOf('trick')) : 0;
    host.events.push({ tick: host.world.tick, kind: 'bossPhase', phase: this.phase });
    return TURN_END_BOSS_PHASE_TICKS;
  }

  afterJudge(host: TurnHost, m: TurnMachine): number {
    this.machine = m;
    if (this.pending || this.nextStep !== 'telegraph') return 0;
    if (!isActive(this.bossAnt) || this.nextAntIndex(m) !== this.ant) return 0;
    const windNow = this.wind.gauge(host.world.tick).level;
    const v = trickValue(this.phaseDef.trick, this.away(), windNow);
    this.pending = v;
    this.telegraphTurn = m.turn;
    host.events.push({
      tick: host.world.tick,
      kind: 'bossTelegraph',
      turn: m.turn,
      trick: v.name,
      level: v.level,
      backLevel: v.backLevel,
      mul: v.mul,
    });
    return TURN_END_BOSS_CARD_TICKS;
  }

  /** Escorts back at full HP; a knocked-out one drops back in at its spawn (DR-053 phases). */
  private refill(m: TurnMachine): void {
    this.escorts.forEach((i, k) => {
      const a = this.world.ants[i] as Ant;
      const s = this.escortStart[k] as { x: number; y: number; hp: number };
      if (!isActive(a)) {
        a.x = s.x;
        a.y = s.y;
        a.state = 'air';
        a.vx = 0;
        a.vy = 0;
        a.apexY = s.y;
        a.bounced = false;
        a.ownJump = false;
        a.waterTicks = 0;
        a.skipNextTurn = false;
        a.koBy = undefined;
        m.markActive(i);
      }
      a.hp = s.hp;
    });
  }

  /** Every number that is sim state here, for the replay hash (DR-011). */
  stateNumbers(): number[] {
    const STEP: Record<LoopStep, number> = { plain: 1, telegraph: 2, trick: 3, cluster: 4 };
    const p = this.pending;
    const t = this.active;
    return [
      this.phase,
      this.step,
      this.ownTurns,
      this.current ? STEP[this.current] : 0,
      p ? 1 : 0,
      p?.level ?? 99,
      p?.mul ?? 0,
      t ? t.turnsLeft : -1,
      t?.level ?? 99,
      t?.mul ?? 0,
      p?.backLevel ?? 99,
      t?.backLevel ?? 99,
      this.telegraphTurn,
      this.trickTurn,
      this.world.cluster ? 1 : 0,
    ];
  }
}

/** The boss weapons the bot searches for `ant` (only the plain shot for the boss), else null. */
export function bossWeapons(
  fight: BossFight | null | undefined,
  ant: number,
): readonly WeaponId[] | null {
  return fight && fight.ant === ant ? [BOSS_PLAIN_WEAPON] : null;
}

/** The boss plate and telegraph state (DR-126). */
export function bossView(fight: BossFight): BossView {
  const boss = fight.world.ants[fight.ant] as Ant;
  // A knocked-out boss never fires its cued trick: the warning goes with it. (The sim keeps
  // `pending`; a trick already blowing runs out by itself.)
  const p = isActive(boss) ? fight.pending : null;
  const t = fight.active;
  return {
    id: fight.def.id,
    nameKey: fight.def.nameKey,
    cueKey: fight.def.cueKey,
    hp: isActive(boss) ? boss.hp : 0,
    maxHp: fight.maxHp,
    segments: fight.def.phases.length,
    phase: fight.phase,
    next: p
      ? {
          name: p.name,
          level: p.level,
          backLevel: fight.roundsToCluster() > 1 ? p.backLevel : null,
          mul: p.mul,
          inTurns: fight.playerTurnsToTrick(),
        }
      : null,
    active: t
      ? {
          name: t.name,
          level: trickLevelAt(t, t.turnsLeft),
          backLevel:
            trickLevelAt(t, t.turnsLeft) === t.level && fight.trickRoundsLeft() > 1
              ? t.backLevel
              : null,
          mul: t.mul,
          roundsLeft: fight.trickRoundsLeft(),
        }
      : null,
  };
}
