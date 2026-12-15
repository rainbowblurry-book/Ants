/**
 * The shot solver (DR-060, J9, J22; DR-009 bot notes), run as a time-sliced
 * job.
 *
 * Search, per weapon:
 *   1. At each of the 2 targets, sweep 15 angles, 15°..85° in 5° steps,
 *      facing the target. At each angle, find the power that lands on the
 *      target: a power search seeded by a vacuum-ballistics guess, kept
 *      inside a [short, long] bracket and finished by interpolation (a
 *      safeguarded bisection, so it always converges). It stops at 1 px or
 *      when the angle's sim budget runs out (8 sims, 5 for Pollen and Grub):
 *      on the ai-cap scenarios the landing is within 2 px except for at most
 *      2 of 144, none over 8 px (tests/solver.test.ts, review T-1).
 *      Score every sim.
 *   2. Keep the weapon's 3 best shots (J22 band first within 2 points) and
 *      refine each on a 3×3 grid at ±0.3° and ±3‰ (the nearest integer steps
 *      to 0.25° and 0.25%, DR-011 units). The Roller gets an extra ±2% power
 *      refine, because landing is not monotonic in power on slopes (DR-009).
 * Facing: always toward the target. Aim is limited to −20°..+90° of facing,
 * so the other facing could only reach the target off a wall bounce, which
 * is not worth a second sweep of the budget.
 * Targets: the 2 best enemies by a cheap pre-score (distance and HP).
 * Weapons: every weapon with ammo, never the Plop (DR-009).
 * Score = Σ enemy damage + 20 per enemy KO − 20 per ally KO
 *       + 0.2·(100 − targetHP)/100 − 1.5·self − 1.0·ally   (DR-060).
 * Tie-break (J22): within 2 points of the best, 40°..65° shots rank first.
 * Move first (DR-060): if the best score is < 12 or its self-damage > 5,
 * try up to 3 walk strides of 40 px (the walk is simulated with the real
 * movement code on a copy of the ant), each with an 8-angle grid.
 *
 * Budget: ≤ 250 sims per (weapon, target) (≤ 120 with 5 or more weapons),
 * ≤ 1,200 per turn; MOVE_RESERVE of the turn cap is held back for the
 * move-first check. Pollen and Grub get 60% of a weapon's share (HEAVY).
 * Measured on the stand-in arena with all 5 weapons: about 470 sims a turn.
 *
 * Slicing: the job yields before every simulated shot, so `step(maxSims)`
 * runs at most that many sims, and the call that runs the last sim also
 * finishes the job. The AI never reads a clock; the scene picks
 * maxSims. Pollen and Grub change the terrain during a shot, so they run on
 * one scratch copy of the grid, made once per turn; after each sim the cells
 * the shot changed (its dirty rects) are copied back from the live grid.
 * That is the same physics as `simulateShot` without its fresh clone per sim
 * (about 6× cheaper; tests/solver.test.ts checks they agree).
 *
 * Never mutates the live world. Pure TS: no Phaser, no clock, no banned Math.
 */

import { AIM_MAX_DECI, AIM_MIN_DECI, POWER_MAX_MILLE } from '../sim/commands.ts';
import { type Ant, antSpeed, isActive, stepAnt, WALK_BUDGET, walkTick } from '../sim/movement.ts';
import { ANT_CAPSULE, GRAVITY, LAUNCH_BASE, LAUNCH_RANGE } from '../sim/physics.ts';
import type { Ammo } from '../sim/pickups.ts';
import { Rng } from '../sim/rng.ts';
import type { TerrainGrid } from '../sim/terrain.ts';
import { cosDeci, sinDeci } from '../sim/trig.ts';
import { SETTLE_SPEED } from '../sim/turn.ts';
import {
  armedCluster,
  fire,
  shotLive,
  stepShot,
  WEAPON_IDS,
  WEAPONS,
  type WeaponId,
  type World,
} from '../sim/weapons/index.ts';
import type { WindField } from '../sim/wind.ts';
import {
  SHOT_SIM_MAX_TICKS,
  type ShotSimInput,
  type ShotSimResult,
  shotMutates,
  simulateShot,
} from './shotSim.ts';
import type { Candidate, MovePlan } from './types.ts';

// ------------------------------------------------------------- constants

/** DR-060 angle sweep: 15°..85° in 5° steps (0.1° units). */
export const SWEEP_ANGLES: readonly number[] = [
  150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 850,
];
/** DR-060 move-first: a reduced 8-angle grid, 15°..85° in 10° steps. */
export const STRIDE_ANGLES: readonly number[] = [150, 250, 350, 450, 550, 650, 750, 850];
/** Refine steps: 0.25° and 0.25% rounded to the integer units (0.1°, ‰). */
export const REFINE_DECI = 3;
export const REFINE_MILLE = 3;
/** DR-009: the Roller's extra power refine, ±2%. */
export const ROLLER_REFINE_MILLE = 20;
/** Top angles kept for the refine. */
export const TOP_N = 3;
/** DR-060 caps. */
export const SIMS_PER_PAIR = 250;
export const SIMS_PER_PAIR_MANY = 120;
export const MANY_WEAPONS = 5;
export const SIMS_PER_TURN = 1200;
/** Targets searched (DR-060). */
export const TARGETS = 2;
/** Move-first trigger (DR-060). */
export const MOVE_BELOW_SCORE = 12;
export const MOVE_SELF_DAMAGE = 5;
export const STRIDE_PX = 40;
export const STRIDES = 3;
/** (weapon, target) pairs re-searched at each stride. */
export const STRIDE_PAIRS = 2;
/** Power-search sims per angle: the most in the sweep, and at a stride. */
export const SIMS_PER_ANGLE = 8;
export const SIMS_PER_STRIDE_ANGLE = 5;
/**
 * Pollen and Grub cost about 3× a Seed sim (puffs and tunnels change the
 * terrain), so they get a smaller share of the per-weapon budget and fewer
 * power-search sims per angle. Both are 1-ammo specials in two-player, and
 * the Pollen spread and the Grub's 30 px blast forgive a coarser power.
 */
export const HEAVY: Readonly<Record<WeaponId, boolean>> = {
  seed: false,
  dewdrop: false,
  roller: false,
  pollen: true,
  grub: true,
  plop: true,
};
export const HEAVY_SHARE = 0.6;
export const SIMS_PER_ANGLE_HEAVY = 5;
/** Sims held back from the main search for the move-first check. */
export const MOVE_RESERVE =
  STRIDES * STRIDE_PAIRS * STRIDE_ANGLES.length * SIMS_PER_STRIDE_ANGLE + TOP_N * 8;
/** Landing within this many px of the target x ends a power search. */
export const LAND_TOL_PX = 1;
/** Tie-break band (J22). */
export const TIE_POINTS = 2;
export const PREFER_MIN_DECI = 400;
export const PREFER_MAX_DECI = 650;
/** Score weights (DR-060). */
export const KO_POINTS = 20;
export const SELF_WEIGHT = 1.5;
export const ALLY_WEIGHT = 1.0;
export const HP_TIE_WEIGHT = 0.2;
/** Pre-score: px of distance one HP is worth. */
export const PRE_HP_PX = 3;
/** Walk simulation limits (ticks). */
const WALK_MAX_TICKS = 240;
const REST_MAX_TICKS = 300;
const AIM_MIN = AIM_MIN_DECI;
const AIM_MAX = AIM_MAX_DECI;

// ------------------------------------------------------------- types

export interface SolverInput {
  /** The live world. Never mutated. */
  world: World;
  shooter: number;
  /** The shooter's team ammo. */
  ammo: Readonly<Ammo>;
  /** The wind the bot plans against (the error model's perceived wind). */
  wind: WindField;
  /** The true wind, used for the Grub (DR-009: bots ignore wind error for it). Default `wind`. */
  trueWind?: WindField;
  /** Ticks from now until the shot fires, so tick-based wind is read at the right phase. */
  fireDelay?: number;
  /** Allow the move-first check (default true). */
  allowMove?: boolean;
  /** Restrict the weapons searched (tests; a boss's plain shot); still filtered by ammo and the Plop rule. */
  weapons?: readonly WeaponId[];
  /** Per-turn sim cap (default 1,200; DR-060). */
  maxSims?: number;
  /** The sudden-death dew line (DR-044); walks that end below it are rejected (review L-1). */
  dewY?: number;
  /**
   * A grid the solver may use as its scratch copy (review P-2). It must equal
   * `world.grid` on entry and is left equal to it. Omit it and the solver clones
   * `world.grid` on the first terrain-changing sim.
   */
  scratch?: TerrainGrid;
}

/** A walk the bot makes before shooting, with the hold length the Battle scene plays. */
export interface BotMove extends MovePlan {
  /** Ticks to hold the walk. */
  ticks: number;
  /** Ticks after the walk until the ant is at rest (ground, speed < 8). */
  restTicks: number;
  /** Where the ant ends up (feet). */
  x: number;
  y: number;
}

export interface SolverResult {
  /** Best first, distinct shots (one per refined top angle per pair). */
  ranked: Candidate[];
  move: BotMove | null;
  sims: number;
  /** Sims per weapon (for tests and logs). */
  simsByWeapon: Record<WeaponId, number>;
  /** Best score before the move check (from where the ant stands). */
  standScore: number;
}

export interface SolverJob {
  step(maxSims: number): void;
  readonly done: boolean;
  readonly result: SolverResult | null;
  readonly sims: number;
}

/** Internal: one scored sim. */
interface Eval {
  target: number;
  angleDeci: number;
  powerMille: number;
  score: number;
  self: number;
  /** Signed landing error past the target along the facing (px). */
  past: number;
}

/** A shooting position: the original stand or a stride. */
interface Stand {
  ants: Ant[];
  /** Extra ticks before the shot (walking). */
  delay: number;
  /** Score penalty of getting here (fall damage). */
  penalty: number;
}

// ------------------------------------------------------------- scoring

export interface ShotScore {
  score: number;
  enemy: number;
  self: number;
  ally: number;
}

/** DR-060 score of one simulated shot by `shooter` aimed at `target`. */
export function scoreShot(
  res: ShotSimResult,
  ants: readonly Ant[],
  shooter: number,
  target: number,
): ShotScore {
  const me = ants[shooter] as Ant;
  let enemy = 0;
  let self = 0;
  let ally = 0;
  for (let i = 0; i < ants.length; i++) {
    const d = res.damage[i] ?? 0;
    if (d === 0) continue;
    const a = ants[i] as Ant;
    if (i === shooter) self += d;
    else if (a.team === me.team) ally += d;
    else enemy += d;
  }
  let ko = 0;
  for (const i of res.kos) {
    const a = ants[i] as Ant;
    if (a.team === me.team) ko -= KO_POINTS;
    else ko += KO_POINTS;
  }
  const thp = ants[target]?.hp ?? 100;
  const score =
    enemy + ko + (HP_TIE_WEIGHT * (100 - thp)) / 100 - SELF_WEIGHT * self - ALLY_WEIGHT * ally;
  return { score, enemy, self, ally };
}

function inBand(angleDeci: number): boolean {
  return angleDeci >= PREFER_MIN_DECI && angleDeci <= PREFER_MAX_DECI;
}

/**
 * Ranks candidates best first: within TIE_POINTS of the best score, 40°–65°
 * shots come first (J22); then score, less self-damage, weapon order,
 * target, angle, power (all deterministic).
 */
export function rankCandidates(list: readonly Candidate[]): Candidate[] {
  let best = Number.NEGATIVE_INFINITY;
  for (const c of list) if (c.score > best) best = c.score;
  const group = (c: Candidate) =>
    c.score >= best - TIE_POINTS ? (inBand(c.angleDeci) ? 0 : 1) : 2;
  return list.slice().sort((a, b) => {
    const g = group(a) - group(b);
    if (g !== 0) return g;
    if (a.score !== b.score) return b.score - a.score;
    if (a.selfDamage !== b.selfDamage) return a.selfDamage - b.selfDamage;
    const w = WEAPON_IDS.indexOf(a.weapon) - WEAPON_IDS.indexOf(b.weapon);
    if (w !== 0) return w;
    if (a.target !== b.target) return a.target - b.target;
    if (a.angleDeci !== b.angleDeci) return a.angleDeci - b.angleDeci;
    return a.powerMille - b.powerMille;
  });
}

/** Better-than for evals of one pair: score, then landing error, then band, then angle. */
function better(a: Eval, b: Eval | null): boolean {
  if (!b) return true;
  if (a.score !== b.score) return a.score > b.score;
  const ea = a.past < 0 ? -a.past : a.past;
  const eb = b.past < 0 ? -b.past : b.past;
  if (ea !== eb) return ea < eb;
  if (inBand(a.angleDeci) !== inBand(b.angleDeci)) return inBand(a.angleDeci);
  if (a.angleDeci !== b.angleDeci) return a.angleDeci < b.angleDeci;
  if (a.target !== b.target) return a.target < b.target;
  return a.powerMille < b.powerMille;
}

/**
 * The best `n` evals of one pair for the refine: the J22 band first among
 * those within TIE_POINTS of the pair's best, then `better`.
 */
function topEvals(evals: readonly Eval[], n: number): Eval[] {
  let best = Number.NEGATIVE_INFINITY;
  for (const e of evals) if (e.score > best) best = e.score;
  const group = (e: Eval) => (e.score >= best - TIE_POINTS ? (inBand(e.angleDeci) ? 0 : 1) : 2);
  return evals
    .slice()
    .sort((a, b) => group(a) - group(b) || (better(a, b) ? -1 : better(b, a) ? 1 : 0))
    .slice(0, n);
}

// ------------------------------------------------------------- targets, weapons

/** The active enemies of `shooter`, best first by pre-score (distance + 3·HP). */
export function pickTargets(ants: readonly Ant[], shooter: number, n = TARGETS): number[] {
  const me = ants[shooter] as Ant;
  const out: { i: number; cost: number }[] = [];
  for (let i = 0; i < ants.length; i++) {
    const a = ants[i] as Ant;
    if (a.team === me.team || !isActive(a)) continue;
    const dx = a.x - me.x;
    out.push({ i, cost: (dx < 0 ? -dx : dx) + PRE_HP_PX * a.hp });
  }
  out.sort((a, b) => (a.cost !== b.cost ? a.cost - b.cost : a.i - b.i));
  return out.slice(0, n).map((o) => o.i);
}

/** Weapons with ammo, in tray order, never the Plop (DR-009). */
export function usableWeapons(ammo: Readonly<Ammo>, only?: readonly WeaponId[]): WeaponId[] {
  return WEAPON_IDS.filter(
    (w) => w !== 'plop' && ammo[w] > 0 && (only === undefined || only.includes(w)),
  );
}

// ------------------------------------------------------------- ballistics guess

/**
 * Vacuum-ballistics power (‰) to cover `dist` px horizontally and rise `h` px
 * (up positive) at `angleDeci`. Only a starting guess for the power search.
 */
export function guessPower(angleDeci: number, dist: number, h: number, wMul: number): number {
  const d = Math.max(dist, 1);
  const c = cosDeci(angleDeci);
  const s = sinDeci(angleDeci);
  const denom = 2 * c * (d * s - h * c);
  if (!(denom > 0)) return 1000;
  const v = d * Math.sqrt(GRAVITY / denom);
  const p = ((v / wMul - LAUNCH_BASE) / LAUNCH_RANGE) * 1000;
  if (!(p > 0)) return 0;
  return p > 1000 ? 1000 : Math.round(p);
}

// ------------------------------------------------------------- walking

/**
 * Simulates the bot holding a walk for `px` px on a copy of the ant, tick by
 * tick, exactly as the turn machine does (walkTick while grounded, stepAnt
 * otherwise), then lets it come to rest. Returns null if the walk goes
 * nowhere or ends badly (knocked out, in water).
 */
export function simulateWalk(
  grid: TerrainGrid,
  ant: Ant,
  dir: 1 | -1,
  px: number,
  /** The sudden-death dew line: an ant below it is knocked out (DR-044, review L-1). */
  dewY: number = Number.POSITIVE_INFINITY,
): { ant: Ant; move: BotMove; fallDamage: number } | null {
  if (ant.state !== 'ground' || px <= 0) return null;
  const a: Ant = { ...ant };
  let walked = 0;
  let ticks = 0;
  let stuck = 0;
  while (walked < px && ticks < WALK_MAX_TICKS && a.state !== 'ko') {
    ticks++;
    if (a.state === 'ground') {
      const d = walkTick(a, grid, dir);
      walked += d;
      stuck = d === 0 ? stuck + 1 : 0;
      if (stuck >= 2 || a.budget <= 0) break;
    } else {
      stepAnt(a, grid);
    }
    if (a.y > dewY) return null;
  }
  if (stuck >= 2) ticks -= stuck; // the stuck ticks did nothing
  let rest = 0;
  while (
    rest < REST_MAX_TICKS &&
    a.state !== 'ko' &&
    (a.state !== 'ground' || antSpeed(a) >= SETTLE_SPEED)
  ) {
    rest++;
    stepAnt(a, grid);
    if (a.y > dewY) return null;
  }
  if (a.state !== 'ground' || a.waterTicks > 0 || a.skipNextTurn) return null;
  const moved = a.x - ant.x;
  if ((moved < 0 ? -moved : moved) < 1 || ticks <= 0) return null;
  return {
    ant: a,
    move: { dir, px: Math.round(walked), ticks, restTicks: rest, x: a.x, y: a.y },
    fallDamage: ant.hp - a.hp,
  };
}

// ------------------------------------------------------------- the search

/**
 * Puts back every cell the shot changed on the scratch grid: each terrain
 * change (erase, fill, fragment removal) pushes a dirty rect, so copying
 * those rects from the live grid restores it exactly.
 */
function restoreDirty(scratch: TerrainGrid, live: TerrainGrid): void {
  const w = scratch.w;
  for (const r of scratch.drainDirty()) {
    for (let y = r.y; y < r.y + r.h; y++) {
      const i = y * w + r.x;
      scratch.cells.set(live.cells.subarray(i, i + r.w), i);
    }
  }
}

/**
 * `simulateShot` for the terrain-changing weapons (Pollen, Grub), on a scratch
 * copy of the live grid instead of a fresh clone per sim: the same `fire` +
 * `stepShot` loop, then the changed cells are copied back from the live grid.
 * `scratch` must equal `input.world.grid` on entry, and does again on return.
 */
export function simulateOnScratch(input: ShotSimInput, scratch: TerrainGrid): ShotSimResult {
  const src = input.world;
  const world: World = {
    grid: scratch,
    ants: src.ants.map((a) => ({ ...a })),
    wind: input.wind ?? src.wind,
    tick: src.tick,
    spread: new Rng(src.spread.getState()),
    pickups: [],
    friendlyFire: src.friendlyFire,
    cluster: src.cluster ?? null,
    dry: false,
  };
  scratch.drainDirty();
  const shot = fire(world, input.shooter, input.weapon, input.angleDeci, input.powerMille);
  let ticks = 0;
  while (shotLive(shot) && ticks < SHOT_SIM_MAX_TICKS) {
    world.tick++;
    ticks++;
    stepShot(world, shot);
  }
  restoreDirty(scratch, src.grid);
  const blasts: ShotSimResult['blasts'] = [];
  let impact: ShotSimResult['impact'] = null;
  let fizzled = false;
  for (const e of shot.events) {
    if (e.kind === 'blast') {
      blasts.push({ x: e.blast.x, y: e.blast.y, r: e.blast.r, direct: e.blast.direct });
      if (!impact) impact = { x: e.blast.x, y: e.blast.y };
    } else if (e.kind === 'fizzle' && !impact) {
      impact = { x: e.x, y: e.y };
      fizzled = true;
    }
  }
  const kos: number[] = [];
  for (let i = 0; i < world.ants.length; i++) {
    const before = src.ants[i] as Ant;
    const after = world.ants[i] as Ant;
    if (before.state !== 'ko' && after.hp <= 0) kos.push(i);
  }
  return { blasts, impact, fizzled, damage: shot.dealt.slice(), kos, ticks, events: shot.events };
}

class Search {
  readonly input: SolverInput;
  readonly world: World;
  readonly shooter: number;
  readonly team: number;
  sims = 0;
  readonly simsByWeapon: Record<WeaponId, number> = {
    seed: 0,
    dewdrop: 0,
    pollen: 0,
    grub: 0,
    roller: 0,
    plop: 0,
  };
  readonly cap: number;
  private scratch: TerrainGrid | null = null;

  constructor(input: SolverInput) {
    this.input = input;
    this.world = input.world;
    this.shooter = input.shooter;
    const me = input.world.ants[input.shooter];
    if (!me) throw new RangeError('solver: no shooter');
    this.team = me.team;
    this.cap = input.maxSims ?? SIMS_PER_TURN;
  }

  private scratchGrid(): TerrainGrid {
    if (!this.scratch) this.scratch = this.input.scratch ?? this.world.grid.clone();
    return this.scratch;
  }

  get left(): number {
    return this.cap - this.sims;
  }

  /** One shot from `stand` at `target`; counts one sim. */
  shoot(stand: Stand, weapon: WeaponId, target: number, angleDeci: number, powerMille: number) {
    const src = this.world;
    const ants = stand.ants;
    const me = ants[this.shooter] as Ant;
    const tgt = ants[target] as Ant;
    const wind = weapon === 'grub' ? (this.input.trueWind ?? this.input.wind) : this.input.wind;
    const tick = src.tick + (this.input.fireDelay ?? 0) + stand.delay;
    const a = angleDeci < AIM_MIN ? AIM_MIN : Math.min(angleDeci, AIM_MAX);
    const p = powerMille < 0 ? 0 : Math.min(powerMille, POWER_MAX_MILLE);
    const res = shotMutates(src, this.shooter, weapon)
      ? simulateOnScratch(
          {
            world: { ...src, ants, tick },
            shooter: this.shooter,
            weapon,
            angleDeci: a,
            powerMille: p,
            wind,
          },
          this.scratchGrid(),
        )
      : simulateShot({
          world: { ...src, ants, tick },
          shooter: this.shooter,
          weapon,
          angleDeci: a,
          powerMille: p,
          wind,
        });
    this.sims++;
    this.simsByWeapon[weapon]++;
    const s = scoreShot(res, ants, this.shooter, target);
    let ix: number;
    if (res.blasts.length > 0) {
      let sum = 0;
      for (const b of res.blasts) sum += b.x;
      ix = sum / res.blasts.length;
    } else if (res.impact) ix = res.impact.x;
    else ix = me.x + me.facing * 4000;
    const ev: Eval = {
      target,
      angleDeci: a,
      powerMille: p,
      score: s.score - stand.penalty,
      self: s.self,
      past: (ix - tgt.x) * me.facing,
    };
    return ev;
  }

  /** The stand's ant array with the shooter facing the target. */
  facingStand(stand: Stand, target: number): Stand {
    const me = stand.ants[this.shooter] as Ant;
    const tx = (stand.ants[target] as Ant).x;
    const facing: 1 | -1 = tx > me.x ? 1 : tx < me.x ? -1 : me.facing;
    if (facing === me.facing) return stand;
    const ants = stand.ants.slice();
    ants[this.shooter] = { ...me, facing };
    return { ...stand, ants };
  }

  /**
   * Power search at one angle: up to `k` sims, best eval kept. Seeded by the
   * vacuum guess; aim-off correction until the target is bracketed, then
   * interpolation clamped inside the bracket.
   */
  *powerSearch(
    stand: Stand,
    weapon: WeaponId,
    target: number,
    angleDeci: number,
    k: number,
    startPower?: number,
  ): Generator<void, Eval | null, void> {
    const me = stand.ants[this.shooter] as Ant;
    const tgt = stand.ants[target] as Ant;
    const wMul = WEAPONS[weapon].wMul;
    const mx = me.x;
    const my = me.y - ANT_CAPSULE.centreUp;
    const dist0 = (tgt.x - mx) * me.facing;
    const h = my - (tgt.y - ANT_CAPSULE.centreUp);
    let aimDist = dist0;
    let lo = -1;
    let hi = 1001;
    let fLo = 0;
    let fHi = 0;
    let p = startPower ?? guessPower(angleDeci, aimDist, h, wMul);
    let best: Eval | null = null;
    for (let n = 0; n < k && this.left > 0; n++) {
      yield;
      const ev = this.shoot(stand, weapon, target, angleDeci, p);
      if (better(ev, best)) best = ev;
      const f = ev.past;
      if ((f < 0 ? -f : f) <= LAND_TOL_PX) break;
      if (f > 0) {
        hi = p;
        fHi = f;
      } else {
        lo = p;
        fLo = f;
      }
      if (hi - lo <= 1) break;
      let next: number;
      if (lo >= 0 && hi <= POWER_MAX_MILLE) {
        // Bracketed: interpolate, kept off the ends so the bracket shrinks.
        const t = -fLo / (fHi - fLo);
        const tc = t < 0.1 ? 0.1 : Math.min(t, 0.9);
        next = Math.round(lo + (hi - lo) * tc);
      } else {
        aimDist -= f;
        next = guessPower(angleDeci, aimDist, h, wMul);
      }
      if (!(next > lo && next < hi) || next === p) {
        const l = Math.max(lo, 0);
        const u = Math.min(hi, POWER_MAX_MILLE);
        next = (l + u) >> 1;
        if (next <= lo) next = lo + 1;
        if (next >= hi) next = hi - 1;
      }
      p = next;
    }
    return best;
  }

  /** 3×3 refine around an eval (8 new sims), plus the Roller's ±2% power refine. */
  *refine(stand: Stand, weapon: WeaponId, target: number, e: Eval): Generator<void, Eval, void> {
    let best = e;
    for (const da of [-REFINE_DECI, 0, REFINE_DECI]) {
      for (const dp of [-REFINE_MILLE, 0, REFINE_MILLE]) {
        if ((da === 0 && dp === 0) || this.left <= 0) continue;
        yield;
        const ev = this.shoot(stand, weapon, target, e.angleDeci + da, e.powerMille + dp);
        if (better(ev, best)) best = ev;
      }
    }
    if (weapon === 'roller') {
      const c = best;
      for (const dp of [-ROLLER_REFINE_MILLE, ROLLER_REFINE_MILLE]) {
        if (this.left <= 0) break;
        yield;
        const ev = this.shoot(stand, weapon, target, c.angleDeci, c.powerMille + dp);
        if (better(ev, best)) best = ev;
      }
    }
    return best;
  }

  /**
   * Full search of one (weapon, target) pair from a stand within `budget`
   * sims. Returns its refined top candidates (distinct angles).
   */
  /**
   * Full search of one weapon from a stand: the angle sweep at each target
   * within `budget` sims in all, then the refine of the weapon's `refineTop`
   * best shots (over every target). Returns those shots (distinct angles).
   */
  *weaponSearch(
    stand0: Stand,
    weapon: WeaponId,
    targets: readonly number[],
    angles: readonly number[],
    perAngle: number,
    budget: number,
    refineTop: number,
  ): Generator<void, Candidate[], void> {
    const start = this.sims;
    const need = 8 + (weapon === 'roller' ? 2 : 0);
    const sweep = budget - refineTop * need;
    const evals: Eval[] = [];
    const runs = targets.length * angles.length;
    let run = 0;
    for (const target of targets) {
      const stand = this.facingStand(stand0, target);
      for (const angle of angles) {
        const used = this.sims - start;
        const share = Math.floor((sweep - used) / (runs - run));
        run++;
        const k = share < 2 ? 2 : Math.min(share, perAngle);
        if (used + k > budget || this.left <= 0) break;
        const e = yield* this.powerSearch(stand, weapon, target, angle, k);
        if (e) evals.push(e);
      }
    }
    const top = topEvals(evals, TOP_N);
    const out: Candidate[] = [];
    for (let i = 0; i < top.length; i++) {
      let e = top[i] as Eval;
      const stand = this.facingStand(stand0, e.target);
      if (i < refineTop && this.sims - start + need <= budget && this.left >= need) {
        e = yield* this.refine(stand, weapon, e.target, e);
      }
      out.push({
        weapon,
        target: e.target,
        facing: (stand.ants[this.shooter] as Ant).facing,
        angleDeci: e.angleDeci,
        powerMille: e.powerMille,
        score: e.score,
        selfDamage: e.self,
      });
    }
    return out;
  }

  *run(): Generator<void, SolverResult, void> {
    const src = this.world;
    const me = src.ants[this.shooter] as Ant;
    const targets = pickTargets(src.ants, this.shooter);
    const weapons = usableWeapons(this.input.ammo, this.input.weapons);
    const finish = (ranked: Candidate[], move: BotMove | null, standScore: number) => ({
      ranked,
      move,
      sims: this.sims,
      simsByWeapon: { ...this.simsByWeapon },
      standScore,
    });
    if (targets.length === 0 || weapons.length === 0 || !isActive(me)) {
      return finish([], null, Number.NEGATIVE_INFINITY);
    }
    const allowMove = this.input.allowMove !== false && me.state === 'ground';
    const perPairCap = weapons.length >= MANY_WEAPONS ? SIMS_PER_PAIR_MANY : SIMS_PER_PAIR;
    const reserve = allowMove ? Math.min(MOVE_RESERVE, Math.floor(this.cap / 3)) : 0;
    const mainBudget = this.cap - reserve;
    const pairs = weapons.length * targets.length;
    const perWeapon = Math.min(perPairCap, Math.floor(mainBudget / pairs)) * targets.length;
    const stand: Stand = { ants: src.ants, delay: 0, penalty: 0 };

    let all: Candidate[] = [];
    for (const weapon of weapons) {
      // A boss cluster (src/sim/boss.ts) costs what a Pod costs.
      const heavy = HEAVY[weapon] || armedCluster(src, this.shooter) !== null;
      const got = yield* this.weaponSearch(
        stand,
        weapon,
        targets,
        SWEEP_ANGLES,
        heavy ? SIMS_PER_ANGLE_HEAVY : SIMS_PER_ANGLE,
        heavy ? Math.floor(perWeapon * HEAVY_SHARE) : perWeapon,
        TOP_N,
      );
      all = all.concat(got);
    }
    const ranked = rankCandidates(all);
    const best = ranked[0];
    const standScore = best ? best.score : Number.NEGATIVE_INFINITY;
    const needMove = !best || best.score < MOVE_BELOW_SCORE || best.selfDamage > MOVE_SELF_DAMAGE;
    if (!allowMove || !needMove) return finish(ranked, null, standScore);

    // Move first: up to 3 strides, each with an 8-angle grid for the 2 best pairs.
    const stridePairs: { weapon: WeaponId; target: number }[] = [];
    for (const c of ranked) {
      if (stridePairs.length >= STRIDE_PAIRS) break;
      if (!stridePairs.some((s) => s.weapon === c.weapon && s.target === c.target)) {
        stridePairs.push({ weapon: c.weapon, target: c.target });
      }
    }
    const towardTarget: 1 | -1 = (src.ants[best?.target ?? 0] as Ant).x >= me.x ? 1 : -1;
    const tried: { move: BotMove; score: number; ranked: Candidate[]; stand: Stand }[] = [];
    const tryStride = function* (
      this: Search,
      dir: 1 | -1,
      px: number,
    ): Generator<void, void, void> {
      if (px > me.budget || px > WALK_BUDGET) return;
      const w = simulateWalk(src.grid, me, dir, px, this.input.dewY);
      if (!w) return;
      if (tried.some((t) => Math.abs(t.move.x - w.move.x) < 1)) return;
      const ants = src.ants.slice();
      ants[this.shooter] = w.ant;
      const st: Stand = {
        ants,
        delay: w.move.ticks + w.move.restTicks,
        penalty: SELF_WEIGHT * w.fallDamage,
      };
      let got: Candidate[] = [];
      const budget = STRIDE_ANGLES.length * SIMS_PER_STRIDE_ANGLE;
      for (const sp of stridePairs) {
        const c = yield* this.weaponSearch(
          st,
          sp.weapon,
          [sp.target],
          STRIDE_ANGLES,
          SIMS_PER_STRIDE_ANGLE,
          budget,
          0,
        );
        got = got.concat(c);
      }
      const r = rankCandidates(got);
      tried.push({
        move: w.move,
        score: r[0]?.score ?? Number.NEGATIVE_INFINITY,
        ranked: r,
        stand: st,
      });
    };
    yield* tryStride.call(this, towardTarget, STRIDE_PX);
    yield* tryStride.call(this, -towardTarget as 1 | -1, STRIDE_PX);
    // Third stride: two strides in the better direction so far.
    let dir3: 1 | -1 = towardTarget;
    if (tried.length > 0) {
      let b = tried[0] as (typeof tried)[number];
      for (const t of tried) if (t.score > b.score) b = t;
      dir3 = b.move.dir;
    }
    yield* tryStride.call(this, dir3, 2 * STRIDE_PX);

    let pick: (typeof tried)[number] | null = null;
    for (const t of tried) if (!pick || t.score > pick.score) pick = t;
    if (!pick || !(pick.score > standScore)) return finish(ranked, null, standScore);

    // Refine the chosen stride's top shots with what is left of the budget.
    const refined: Candidate[] = [];
    for (const c of pick.ranked) {
      const need = 8 + (c.weapon === 'roller' ? 2 : 0);
      if (refined.length >= TOP_N || this.left < need) {
        refined.push(c);
        continue;
      }
      const st = this.facingStand(pick.stand, c.target);
      const e: Eval = {
        target: c.target,
        angleDeci: c.angleDeci,
        powerMille: c.powerMille,
        score: c.score,
        self: c.selfDamage,
        past: 0,
      };
      const r = yield* this.refine(st, c.weapon, c.target, e);
      refined.push({
        ...c,
        angleDeci: r.angleDeci,
        powerMille: r.powerMille,
        score: r.score,
        selfDamage: r.self,
      });
    }
    return finish(rankCandidates(refined), pick.move, standScore);
  }
}

/**
 * Test hook: the solver's own power search at one fixed angle (DR-065 "test
 * mode with a fixed angle"), facing the target, with up to `k` sims. Returns
 * the power it settles on and its signed landing error past the target x, or
 * null if no sim ran. tests/solver.test.ts checks its precision.
 */
export function searchPowerAt(
  input: SolverInput,
  target: number,
  angleDeci: number,
  k: number = SIMS_PER_ANGLE,
): { powerMille: number; past: number; sims: number } | null {
  const search = new Search(input);
  const stand = search.facingStand({ ants: input.world.ants, delay: 0, penalty: 0 }, target);
  const gen = search.powerSearch(stand, input.weapons?.[0] ?? 'seed', target, angleDeci, k);
  for (;;) {
    const it = gen.next();
    if (!it.done) continue;
    const e = it.value;
    return e ? { powerMille: e.powerMille, past: e.past, sims: search.sims } : null;
  }
}

/**
 * OVR-021 (known limit): the plan was solved for fire tick T, but a late solve
 * makes `BotDriver` shift the script, so the shot really leaves `extraDelay`
 * ticks later. With a tick-dependent wind the landing then moves. This re-runs
 * the chosen candidate at the real fire tick: one sim at the planned tick and
 * one at the real tick (same stand, same power); if the landing moved by no
 * more than LAND_TOL_PX (always so in a constant wind) the power is kept,
 * otherwise the power search runs again at the same angle, seeded with the
 * planned power, in at most `k` sims. `input.fireDelay` is the planned delay;
 * `move` is the walk the plan makes first (the stand it ends on).
 */
export function reaimPower(
  input: SolverInput,
  move: BotMove | null,
  c: Candidate,
  extraDelay: number,
  k: number = SIMS_PER_ANGLE,
): { powerMille: number; sims: number } {
  if (extraDelay <= 0) return { powerMille: c.powerMille, sims: 0 };
  const planned = new Search(input);
  const me = input.world.ants[input.shooter] as Ant;
  let stand: Stand = { ants: input.world.ants, delay: 0, penalty: 0 };
  if (move) {
    const ants = input.world.ants.slice();
    ants[input.shooter] = {
      ...me,
      x: move.x,
      y: move.y,
      vx: 0,
      vy: 0,
      state: 'ground',
      apexY: move.y,
    };
    stand = { ants, delay: move.ticks + move.restTicks, penalty: 0 };
  }
  stand = planned.facingStand(stand, c.target);
  const before = planned.shoot(stand, c.weapon, c.target, c.angleDeci, c.powerMille);
  const real = new Search({ ...input, fireDelay: (input.fireDelay ?? 0) + extraDelay });
  const after = real.shoot(stand, c.weapon, c.target, c.angleDeci, c.powerMille);
  const moved = after.past - before.past;
  if ((moved < 0 ? -moved : moved) <= LAND_TOL_PX) {
    return { powerMille: c.powerMille, sims: planned.sims + real.sims };
  }
  const gen = real.powerSearch(stand, c.weapon, c.target, c.angleDeci, k, c.powerMille);
  for (;;) {
    const it = gen.next();
    if (!it.done) continue;
    return {
      powerMille: it.value ? it.value.powerMille : c.powerMille,
      sims: planned.sims + real.sims,
    };
  }
}

/** Starts a solver job. Each `step(maxSims)` runs at most maxSims simulated shots. */
export function startSolver(input: SolverInput): SolverJob {
  const search = new Search(input);
  const gen = search.run();
  let result: SolverResult | null = null;
  return {
    step(maxSims: number) {
      if (result) return;
      const stop = search.sims + (maxSims > 0 ? maxSims : 1);
      while (!result && search.sims < stop) {
        const it = gen.next();
        if (it.done) result = it.value;
      }
    },
    get done() {
      return result !== null;
    },
    get result() {
      return result;
    },
    get sims() {
      return search.sims;
    },
  };
}

/** Runs the whole search at once (tests, headless matches). */
export function solve(input: SolverInput): SolverResult {
  const job = startSolver(input);
  while (!job.done) job.step(SIMS_PER_TURN);
  return job.result as SolverResult;
}
