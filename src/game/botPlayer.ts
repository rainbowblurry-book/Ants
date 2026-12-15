/**
 * Plays a bot's turns in the Battle scene (stage 6; DR-060, DR-066, DR-067,
 * DR-129).
 *
 * The scene calls `tick(match)` before every `match.step()` and
 * `think(maxSims)` once a frame with a budget it picks from its own timing
 * (≤ 4 ms a frame, DR-060). Nothing here reads a clock: every wait is counted
 * in sim ticks, so Pause stops it and a test can step it.
 *
 * One bot turn: at the first Move/Aim tick `startBotTurn` plans it (the solver
 * job is stepped a slice a frame). When the plan is ready, the AI's own
 * scheduler (`BotDriver` in src/ai/bot.ts, the one the headless runner uses)
 * pushes `walk`, `walk 0`, `face` and `fire` at their ticks through
 * `match.push`, the path a player's input takes, so the bot obeys the timer,
 * the walk budget, ammo and the buffers, and the command log replays it.
 * The phases shown to the player follow that schedule:
 *   think  until the first scripted command (thinkTicks, solver time included)
 *   move   from `walk` until `face`
 *   aim    from `face` for `settleTicks` (the DR-129 wobble clock is `aimTicks`)
 *   fire   from `fire` until the turn passes
 * After the shot, `shotOutcome` + `afterShot` update the team's BotMemory,
 * which is kept across turns.
 *
 * Pure: no Phaser, no wall clock.
 */
import {
  BOT_SIMS_PER_FRAME,
  BotGrids,
  type BotPlan,
  type BotPlanJob,
  BotDriver as BotScript,
  type ScriptedCommand,
  startBotTurn,
} from '../ai/bot.ts';
import { shotOutcome } from '../ai/botMatch.ts';
import { botParams } from '../ai/botParams.ts';
import { afterShot, type ShotOutcome } from '../ai/error.ts';
import { type BotMemory, freshMemory } from '../ai/types.ts';
import type { Match } from '../sim/match.ts';
import { isActive } from '../sim/movement.ts';
import { GATE_LOCKOUT_TICKS, GATE_PAN_TICKS } from '../sim/turn.ts';
import type { BotConfig } from './botConfig.ts';

export type BotPhase = 'think' | 'move' | 'aim' | 'fire';

export interface BotDeps {
  start: typeof startBotTurn;
  params: typeof botParams;
  after: typeof afterShot;
}

const DEFAULT_DEPS: BotDeps = { start: startBotTurn, params: botParams, after: afterShot };

/** When each scripted command goes out, in Move/Aim ticks (the AI scheduler's own rule). */
interface Schedule {
  walk: number | null;
  stop: number | null;
  dir: -1 | 0 | 1;
  face: number;
  fire: number;
}

function schedule(script: readonly ScriptedCommand[], shift: number): Schedule {
  const s: Schedule = { walk: null, stop: null, dir: 0, face: 0, fire: 0 };
  for (const c of script) {
    const at = c.at + shift;
    if (c.cmd.kind === 'walk' && c.cmd.dir !== 0) {
      s.walk = at;
      s.dir = c.cmd.dir;
    } else if (c.cmd.kind === 'walk') s.stop = at;
    else if (c.cmd.kind === 'face') s.face = at;
    else if (c.cmd.kind === 'fire') s.fire = at;
  }
  return s;
}

export class BotPlayer {
  readonly team: number;
  readonly level: number;
  readonly boss: boolean;
  /** The team's memory across turns (DR-061 bracketing, DR-067 rattled). */
  memory: BotMemory = freshMemory();
  phase: BotPhase | null = null;
  plan: BotPlan | null = null;
  /** The phases of the current (or last) bot turn, in order (tests). */
  history: BotPhase[] = [];
  /** Ticks into the aim phase: the clock of the wobble and the power bar (DR-129). */
  aimTicks = 0;
  /** The outcome sent to `afterShot` last (tests). */
  lastOutcome: ShotOutcome | null = null;
  private readonly deps: BotDeps;
  private job: BotPlanJob | null = null;
  /** Terrain copies reused from turn to turn (review P-2). */
  private readonly grids = new BotGrids();
  private script: BotScript | null = null;
  private when: Schedule | null = null;
  private turnKey = -1;
  private gateSent = false;
  private pending: {
    plan: BotPlan;
    x: number;
    target: { x: number; y: number } | null;
    shotsBefore: number;
  } | null = null;

  constructor(cfg: BotConfig, deps: Partial<BotDeps> = {}) {
    this.team = cfg.team;
    this.level = cfg.level;
    this.boss = cfg.boss;
    this.deps = { ...DEFAULT_DEPS, ...deps };
  }

  /** True while it is the bot's turn: the player's input is ignored then. */
  controls(m: Match): boolean {
    return !m.over && m.turns.team === this.team;
  }

  /** True while a solver job waits for frames. */
  get thinking(): boolean {
    return this.job !== null && !this.job.done;
  }

  /** Steps the solver job by at most `maxSims` shot sims; returns the sims used. */
  think(maxSims: number): number {
    const job = this.job;
    if (!job || job.done) return 0;
    const before = job.simsUsed;
    job.step(Math.max(1, Math.floor(maxSims)));
    return Math.max(0, job.simsUsed - before);
  }

  /** Call before every `match.step()`. Commands pushed here reach that step. */
  tick(m: Match): void {
    const t = m.turns;
    if (this.turnKey >= 0 && (t.turn !== this.turnKey || m.over)) this.endTurn(m);
    if (m.over || t.team !== this.team) return;
    if (this.turnKey !== t.turn) this.beginTurn(t.turn);
    if (t.phase === 'turnEnd') this.report(m);
    if (t.phase === 'turnStart') {
      // A bot passes its own gate when the sim allows it (DR-183; `?bot` turns the gate off anyway).
      if (t.rules.gate && !this.gateSent && t.phaseTick >= GATE_PAN_TICKS + GATE_LOCKOUT_TICKS) {
        this.gateSent = true;
        m.push({ kind: 'ready' });
      }
      return;
    }
    if (t.phase !== 'aim') return;
    // No live ant to move (a knock-out after the win check, review L-4): the
    // sim ends the turn by itself; the bot does nothing.
    const mine = m.ants[t.ant];
    if (!mine || !isActive(mine)) return;

    if (!this.job) {
      const params = this.deps.params(this.level, {
        boss: this.boss,
        rattled: this.memory.rattled,
      });
      this.job = this.deps.start({
        match: m,
        ant: t.ant,
        params,
        memory: this.memory,
        grids: this.grids,
      });
      this.enter('think');
    }
    const script = this.script ?? this.startScript(m);
    const w = this.when;
    if (!script || !w) return;
    const e = script.ticks;
    // A Pause clears the held walk (DR-171 `cancel`): hold it again inside the walk window.
    // The cancel may still wait in the ring this tick, so re-hold after it too (review L-3).
    const walking = w.walk !== null && w.stop !== null && e > w.walk && e < w.stop;
    const cancelQueued = t.ring.pending.some((c) => c.kind === 'cancel');
    if (walking && w.dir !== 0 && (t.heldDir !== w.dir || cancelQueued)) {
      m.push({ kind: 'walk', dir: w.dir });
    }
    script.beforeStep(m);
    const next: BotPhase =
      e >= w.fire
        ? 'fire'
        : e >= w.face
          ? 'aim'
          : w.walk !== null && e >= w.walk
            ? 'move'
            : 'think';
    if (next !== this.phase) this.enter(next);
    this.aimTicks = Math.max(0, Math.min(e + 1, w.fire) - w.face);
    if (next === 'fire' && !this.pending) {
      const plan = this.plan as BotPlan;
      const me = m.ants[t.ant];
      const tgt = plan.target >= 0 ? m.ants[plan.target] : undefined;
      this.pending = {
        plan,
        x: plan.move ? plan.move.x : (me?.x ?? 0),
        target: tgt ? { x: tgt.x, y: tgt.y } : null,
        shotsBefore: m.shots.length,
      };
    }
  }

  private startScript(m: Match): BotScript | null {
    const job = this.job;
    if (!job?.done || !job.plan) return null;
    // Move/Aim ticks already gone (the solver can run past the think time).
    const late = m.turns.phaseTick;
    // OVR-021: a late shot is re-aimed for the tick it really leaves.
    const plan = job.reaim(late);
    const script = new BotScript(plan, late);
    this.plan = plan;
    this.script = script;
    this.when = schedule(script.script, Math.max(0, late - plan.thinkTicks));
    return script;
  }

  private beginTurn(turn: number): void {
    this.turnKey = turn;
    this.phase = null;
    this.plan = null;
    this.job = null;
    this.script = null;
    this.when = null;
    this.history = [];
    this.aimTicks = 0;
    this.gateSent = false;
    this.pending = null;
  }

  private endTurn(m: Match): void {
    this.report(m);
    this.turnKey = -1;
    this.phase = null;
    this.job = null;
    this.script = null;
  }

  private enter(p: BotPhase): void {
    this.phase = p;
    this.history.push(p);
  }

  private report(m: Match): void {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    const shot = m.shots.length > p.shotsBefore ? m.shots[p.shotsBefore] : undefined;
    // A fire the sim rejected (no ammo, too late) is not a shot: the memory
    // keeps its count and miss (review L-8).
    if (!shot) {
      this.lastOutcome = null;
      return;
    }
    const { outcome } = shotOutcome(m, p.plan, this.team, p.x, p.target, shot);
    this.lastOutcome = outcome;
    this.memory = this.deps.after(
      p.plan.memory,
      this.deps.params(this.level, { boss: this.boss }),
      outcome,
    );
  }
}

/** Solver time a frame may use (DR-060: ≤ 4 ms; 1 ms kept for one sim's overshoot). */
export const BOT_FRAME_MS = 3;

/**
 * One frame of the bot's solver (DR-060: ≤ 4 ms a frame). Steps one sim at a
 * time until `frameMs` have passed, so a frame overshoots by at most one sim,
 * whatever the weapon costs (review P-1: an averaged per-sim budget let frames
 * reach 12–35 ms when the search moved from Seed to Pollen). `now` is the
 * scene's clock, passed in so this file reads none; `maxSims` guards a coarse
 * clock. Returns the sims used.
 */
export function thinkFor(
  bot: Pick<BotPlayer, 'thinking' | 'think'>,
  now: () => number,
  frameMs = BOT_FRAME_MS,
  maxSims = BOT_SIMS_PER_FRAME,
): number {
  const t0 = now();
  let used = 0;
  for (let n = 0; n < maxSims && bot.thinking; n++) {
    used += bot.think(1);
    if (now() - t0 >= frameMs) break;
  }
  return used;
}
