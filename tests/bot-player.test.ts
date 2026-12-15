/**
 * Stage 6, part 3: the `?bot` switch (proposed OVR-020), the Battle's bot
 * player (DR-066 phase order through the player's command path, played by the
 * AI's own `BotDriver` script) and the DR-129 aim curves. A fake solver job stands in for `startBotTurn`.
 */
import { describe, expect, it, vi } from 'vitest';
import type { BotPlan, BotPlanJob } from '../src/ai/bot.ts';
import { shotOutcome } from '../src/ai/botMatch.ts';
import { botParams } from '../src/ai/botParams.ts';
import type { ShotOutcome } from '../src/ai/error.ts';
import type { BotMove } from '../src/ai/solver.ts';
import { type BotMemory, type BotParams, freshMemory } from '../src/ai/types.ts';
import { settleProgress, shownAim, WOBBLE_CAP_DECI } from '../src/game/botAim.ts';
import { BOT_TEAM, botSetup, parseBotConfig } from '../src/game/botConfig.ts';
import { type BotPhase, BotPlayer, thinkFor } from '../src/game/botPlayer.ts';
import { versusMatch } from '../src/game/twoPlayer.ts';
import { defaultTwoPlayer } from '../src/save/schema.ts';
import { Match } from '../src/sim/match.ts';
import { createAnt } from '../src/sim/movement.ts';
import { Material, TerrainGrid } from '../src/sim/terrain.ts';
import type { Shot, ShotEvent } from '../src/sim/weapons/index.ts';
import { CALM } from '../src/sim/wind.ts';
import { arena } from '../tools/match-fixture.ts';

describe('parseBotConfig (?bot=N, proposed OVR-020)', () => {
  it('reads the level and the boss flag, team 1 is the bot', () => {
    expect(parseBotConfig('?bot=40')).toEqual({ team: 1, level: 40, boss: false });
    expect(parseBotConfig('?seed=3&bot=7&boss=1')).toEqual({ team: 1, level: 7, boss: true });
    expect(BOT_TEAM).toBe(1);
  });
  it('clamps to 0..100', () => {
    expect(parseBotConfig('?bot=150')?.level).toBe(100);
    expect(parseBotConfig('?bot=-3')?.level).toBe(0);
    expect(parseBotConfig('?bot=0')?.level).toBe(0);
  });
  it('a bad value or no parameter means no bot', () => {
    for (const q of [
      '',
      '?seed=1',
      '?bot',
      '?bot=',
      '?bot=abc',
      '?bot=4.5',
      '?bot=1e3',
      '?bot=NaN',
    ])
      expect(parseBotConfig(q), q).toBeNull();
  });
  it('a bot match has no pass-the-phone gate; the hot seat is unchanged', () => {
    const s = { ...defaultTwoPlayer(), passPhone: true };
    expect(botSetup(s, null)).toBe(s);
    expect(botSetup(s, { team: 1, level: 40, boss: false }).passPhone).toBe(false);
  });
});

function plan(over: Partial<BotPlan> = {}): BotPlan {
  return {
    move: null,
    weapon: 'seed',
    facing: -1,
    angleDeci: 400,
    powerMille: 550,
    target: 0,
    thinkTicks: 30,
    wobbleDeci: 60,
    settleTicks: 40,
    overshoot: 0.1,
    debug: { best: null, brainFart: false, sims: 0 },
    memory: { ...freshMemory(), target: 0, shotsAtTarget: 1 },
    chosen: null,
    ranked: [],
    ...over,
  };
}

/** A job that is done after `steps` calls to `step`; `reaimed` stands in for OVR-021's re-aim. */
function fakeJob(p: BotPlan, steps: number, reaimed?: (late: number) => BotPlan): BotPlanJob {
  let n = 0;
  let sims = 0;
  return {
    step(max: number) {
      if (n >= steps) return;
      n++;
      sims += max;
    },
    reaim(late: number) {
      return reaimed ? reaimed(late) : p;
    },
    get done() {
      return n >= steps;
    },
    get plan() {
      return n >= steps ? p : null;
    },
    get simsUsed() {
      return sims;
    },
  };
}

function setup(p: BotPlan, jobSteps = 1, reaimed?: (late: number) => BotPlan) {
  const cfg = { team: 1, level: 40, boss: false };
  const m = new Match(versusMatch(botSetup(defaultTwoPlayer(), cfg), 42));
  const start = vi.fn(() => fakeJob(p, jobSteps, reaimed));
  const after = vi.fn((mem: BotMemory, _p: BotParams, _o: ShotOutcome) => ({
    ...mem,
    rattled: true,
  }));
  const bot = new BotPlayer(cfg, { start, after });
  /** One frame-tick: the scene's tick, a frame of thinking, the sim step. */
  const step = () => {
    bot.tick(m);
    bot.think(10);
    m.step();
  };
  const until = (pred: () => boolean, max = 5000) => {
    for (let i = 0; i < max && !pred(); i++) step();
    return pred();
  };
  return { m, bot, start, after, step, until };
}

/** Plays the human's turn (team 0) with one shot, if the coin gave team 0 the start. */
function humanTurnIfFirst(s: ReturnType<typeof setup>): void {
  const { m, until } = s;
  if (m.turns.team === BOT_TEAM) return;
  expect(until(() => m.phase === 'aim')).toBe(true);
  m.push({ kind: 'fire', weapon: 'seed', angleDeci: 450, powerMille: 300 });
  expect(until(() => m.turns.team === BOT_TEAM)).toBe(true);
}

const fireOf = (m: Match) => m.log.filter((c) => c.kind === 'fire').pop();

describe('BotPlayer (DR-066 timing through the player command path)', () => {
  it('plays think → aim → fire with the plan values, after think and settle ticks', () => {
    // Amber starts facing left; a plan facing right turns with a `face`.
    const p = plan({ facing: 1 });
    const s = setup(p);
    humanTurnIfFirst(s);
    const { m, bot, until } = s;
    expect(bot.controls(m)).toBe(true);
    expect(until(() => m.phase === 'aim')).toBe(true);
    const aimTick = m.tick;
    const phases: (BotPhase | null)[] = [];
    let settled = false;
    expect(
      until(() => {
        if (phases[phases.length - 1] !== bot.phase) phases.push(bot.phase);
        if (bot.phase === 'aim' && bot.aimTicks === p.settleTicks) settled = true;
        return m.phase === 'fire';
      }),
    ).toBe(true);
    expect(bot.history).toEqual(['think', 'aim', 'fire']);
    expect(phases).toEqual([null, 'think', 'aim', 'fire']);
    expect(settled || bot.aimTicks === p.settleTicks).toBe(true);
    const fire = fireOf(m);
    expect(fire).toMatchObject({ weapon: 'seed', angleDeci: 400, powerMille: 550 });
    // Think (solver time included) then the visible aim, then the shot.
    const gap = (fire?.tick ?? 0) - aimTick;
    expect(gap).toBeGreaterThanOrEqual(p.thinkTicks + p.settleTicks);
    expect(gap).toBeLessThanOrEqual(p.thinkTicks + p.settleTicks + 2);
    const kinds = m.log.filter((c) => c.tick > aimTick).map((c) => c.kind);
    expect(kinds).toEqual(['face', 'fire']);
    expect(m.activeAnt?.facing).toBe(1);
    expect(m.turns.timerStarted).toBe(true);
    expect(s.start).toHaveBeenCalledTimes(1);
  });

  it('updates the memory from the plan after the shot and keeps it for the next turn', () => {
    const s = setup(plan());
    humanTurnIfFirst(s);
    const { m, bot, until, after } = s;
    expect(until(() => m.phase === 'turnEnd' && m.turns.team === BOT_TEAM)).toBe(true);
    s.step();
    expect(after).toHaveBeenCalledTimes(1);
    // afterShot gets the memory the plan's fire values left (E_n, bracketing).
    expect(after.mock.calls[0]?.[0]).toMatchObject({ target: 0, shotsAtTarget: 1 });
    const outcome = after.mock.calls[0]?.[2] as ShotOutcome;
    expect(outcome.target).toBe(0);
    expect(outcome.enemyMaxHp).toBe(100);
    expect(outcome.enemyAntsLeft).toBeGreaterThan(0);
    expect(typeof outcome.hit).toBe('boolean');
    expect(Number.isFinite(outcome.missPower)).toBe(true);
    expect(outcome.missAngle).toBe(0);
    expect(bot.lastOutcome).toEqual(outcome);
    expect(bot.memory.rattled).toBe(true);
    // Back to the human; the player lets go and keeps the memory.
    expect(until(() => m.turns.team !== BOT_TEAM)).toBe(true);
    s.step();
    expect(bot.controls(m)).toBe(false);
    expect(bot.phase).toBeNull();
    expect(bot.memory).toMatchObject({ rattled: true, shotsAtTarget: 1 });
  });

  it('a rattled outcome makes the next turn plan with rattled params (DR-067)', () => {
    const cfg = { team: 1, level: 10, boss: false };
    const m = new Match(versusMatch(botSetup(defaultTwoPlayer(), cfg), 42));
    const p = plan();
    const start = vi.fn((_input: { params: BotParams }) => fakeJob(p, 1));
    const params = vi.fn(botParams);
    // Every shot rattles the bot (as a ≥ 50% hit would, DR-067).
    const after = vi.fn((mem: BotMemory) => ({ ...mem, rattled: true }));
    const bot = new BotPlayer(cfg, { start, after, params });
    const step = () => {
      bot.tick(m);
      bot.think(10);
      m.step();
    };
    const until = (pred: () => boolean, max = 5000) => {
      for (let i = 0; i < max && !pred(); i++) step();
      return pred();
    };
    const humanFires = () => {
      expect(until(() => m.turns.team !== BOT_TEAM && m.phase === 'aim')).toBe(true);
      m.push({ kind: 'fire', weapon: 'seed', angleDeci: 450, powerMille: 300 });
      expect(until(() => m.turns.team === BOT_TEAM)).toBe(true);
    };
    if (m.turns.team !== BOT_TEAM) humanFires();
    expect(until(() => start.mock.calls.length === 1)).toBe(true);
    expect(bot.memory.rattled).toBe(false);
    expect(start.mock.calls[0]?.[0].params).toEqual(botParams(10, { boss: false, rattled: false }));
    humanFires();
    expect(after).toHaveBeenCalledTimes(1);
    expect(bot.memory.rattled).toBe(true);
    expect(until(() => start.mock.calls.length === 2)).toBe(true);
    // The second turn asked for, and planned with, the rattled parameters.
    expect(params).toHaveBeenCalledWith(10, { boss: false, rattled: true });
    const rattled = start.mock.calls[1]?.[0].params as BotParams;
    expect(rattled).toEqual(botParams(10, { boss: false, rattled: true }));
    expect(rattled.sigmaP).toBeGreaterThan(botParams(10).sigmaP);
  });

  it('a solve past thinkTicks keeps the rest of the spacing', () => {
    const p = plan({ thinkTicks: 5 });
    const s = setup(p, 40);
    humanTurnIfFirst(s);
    const { m, until } = s;
    expect(until(() => m.phase === 'aim')).toBe(true);
    const aimTick = m.tick;
    expect(until(() => m.phase === 'fire')).toBe(true);
    expect((fireOf(m)?.tick ?? 0) - aimTick).toBeGreaterThanOrEqual(40 + p.settleTicks);
  });

  it('a late solve fires the plan re-aimed for the ticks already gone (OVR-021)', () => {
    const p = plan({ thinkTicks: 5 });
    const lates: number[] = [];
    const s = setup(p, 40, (late) => {
      lates.push(late);
      return { ...p, powerMille: 610 };
    });
    humanTurnIfFirst(s);
    const { m, until } = s;
    expect(until(() => m.phase === 'fire')).toBe(true);
    expect(lates.length).toBe(1);
    expect(lates[0]).toBeGreaterThan(p.thinkTicks);
    expect(fireOf(m)).toMatchObject({ angleDeci: 400, powerMille: 610 });
  });

  it('walks with walk, then walk 0 after move.ticks, then faces and aims', () => {
    const move: BotMove = { dir: -1, px: 30, ticks: 20, restTicks: 6, x: 0, y: 0 };
    const p = plan({ move, facing: 1 });
    const s = setup(p);
    humanTurnIfFirst(s);
    const { m, bot, until } = s;
    expect(until(() => m.phase === 'aim')).toBe(true);
    const x0 = m.activeAnt?.x ?? 0;
    const budget0 = m.activeAnt?.budget ?? 0;
    const aimTick = m.tick;
    expect(until(() => m.phase === 'fire')).toBe(true);
    expect(bot.history).toEqual(['think', 'move', 'aim', 'fire']);
    const cmds = m.log.filter((c) => c.tick > aimTick);
    expect(cmds.map((c) => c.kind)).toEqual(['walk', 'walk', 'face', 'fire']);
    const [w1, w0, face] = cmds;
    expect(w1).toMatchObject({ dir: -1 });
    expect(w0).toMatchObject({ dir: 0 });
    expect((w0?.tick ?? 0) - (w1?.tick ?? 0)).toBe(move.ticks);
    expect((face?.tick ?? 0) - (w0?.tick ?? 0)).toBe(move.restTicks);
    expect(m.activeAnt?.x).toBeLessThan(x0);
    expect(m.activeAnt?.budget).toBeLessThan(budget0);
  });

  it('a Pause cancel mid-walk is held again', () => {
    const move: BotMove = { dir: -1, px: 30, ticks: 30, restTicks: 6, x: 0, y: 0 };
    const s = setup(plan({ move }));
    humanTurnIfFirst(s);
    const { m, bot, until, step } = s;
    expect(until(() => bot.phase === 'move')).toBe(true);
    step();
    step();
    m.push({ kind: 'cancel' });
    step();
    // Review L-3: the walk is held again on the same tick the cancel applies,
    // so no walk tick is lost (the cancel drains first, then the re-hold).
    expect(m.turns.heldDir).toBe(-1);
    step();
    expect(m.turns.heldDir).toBe(-1);
    expect(until(() => m.phase === 'fire')).toBe(true);
    expect(bot.history).toEqual(['think', 'move', 'aim', 'fire']);
  });
});

describe('shotOutcome (DR-061, DR-062, DR-067; review T-9)', () => {
  // arena(): ants 0 and 2 are team 0 (x 150, 250), 1 and 3 team 1 (x 800, 700), feet y 400.
  const blast = (x: number, y: number, direct = -1): ShotEvent => ({
    tick: 1,
    kind: 'blast',
    weapon: 'seed',
    blast: { x, y, r: 28, base: 30, direct, fill: false },
    hits: [],
  });
  const fizzle = (x: number, y: number): ShotEvent => ({
    tick: 1,
    kind: 'fizzle',
    weapon: 'seed',
    x,
    y,
    why: 'water',
  });
  const shot = (events: ShotEvent[], dealt = [0, 0, 0, 0]) =>
    ({ weapon: 'seed', shooter: 0, bodies: [], dealt, events }) as Shot;
  const at = { x: 800, y: 400 };
  const out = (m: Match, s: Shot | undefined, targetAt: { x: number; y: number } | null = at) =>
    shotOutcome(m, plan({ target: 1, powerMille: 700 }), 0, 150, targetAt, s);

  it('a blast within half its radius of the target hurtbox is a DR-062 hit; farther is a miss', () => {
    const m = arena();
    // The capsule top is at y 362: 14 px above it is d = 0.5·r for the Seed.
    const hit = out(m, shot([blast(800, 348)], [0, 30, 0, 0]));
    expect(hit.hit).toBe(true);
    expect(hit.outcome.hit).toBe(true);
    expect(hit.outcome.missPower).toBeCloseTo(0, 9);
    expect(out(m, shot([blast(800, 347)])).hit).toBe(false);
    // A direct hit counts wherever the blast is.
    expect(out(m, shot([blast(900, 200, 1)])).hit).toBe(true);
    // Only the first blast counts.
    expect(out(m, shot([blast(900, 380), blast(800, 360)])).hit).toBe(false);
    // A long miss is a positive power correction, a short one negative.
    const long = out(m, shot([blast(880, 395)])).outcome;
    const short = out(m, shot([blast(720, 395)])).outcome;
    expect(long.hit).toBe(false);
    expect(long.missPower).toBeGreaterThan(0);
    expect(short.missPower).toBeLessThan(0);
    expect(long.missAngle).toBe(0);
  });

  it('a fizzle first is a miss with no correction, even with a blast on the target after it', () => {
    const m = arena();
    const r = out(m, shot([fizzle(820, 520), blast(800, 360)]));
    expect(r.hit).toBe(false);
    expect(r.outcome.hit).toBe(false);
    expect(r.outcome.missPower).toBe(0);
    // The blast after the fizzle gives no bracketing correction either.
    expect(out(m, shot([fizzle(820, 520), blast(880, 395)])).outcome.missPower).toBe(0);
    // No shot, or no target left to aim at: a miss with no correction.
    expect(out(m, undefined).outcome).toMatchObject({ hit: false, missPower: 0, damageToEnemy: 0 });
    expect(out(m, shot([blast(800, 360)]), null).outcome).toMatchObject({
      hit: false,
      missPower: 0,
    });
  });

  it('counts damage to the other team only, and the enemy ants still standing', () => {
    const m = arena();
    // Shooter 5 (self), enemy 1: 30, ally 2: 20, enemy 3: 10.
    const r = out(m, shot([blast(800, 360)], [5, 30, 20, 10])).outcome;
    expect(r.damageToEnemy).toBe(40);
    expect(r.enemyMaxHp).toBe(100);
    expect(r.enemyAntsLeft).toBe(2);
    expect(r.target).toBe(1);
    const third = m.ants[3];
    if (third) third.state = 'ko';
    expect(out(m, shot([blast(800, 360)], [0, 0, 60, 0])).outcome).toMatchObject({
      damageToEnemy: 0,
      enemyAntsLeft: 1,
    });
  });
});

describe('bot aim curves (DR-129, cosmetic)', () => {
  const p = plan({
    angleDeci: 300,
    powerMille: 600,
    wobbleDeci: 90,
    settleTicks: 60,
    overshoot: 0.1,
  });

  it('ends exactly on the fired values', () => {
    for (const reduced of [false, true]) {
      expect(shownAim(p, 60, reduced)).toEqual({ angleDeci: 300, powerMille: 600 });
      expect(shownAim(p, 1000, reduced)).toEqual({ angleDeci: 300, powerMille: 600 });
    }
  });

  it('wobbles within ±wobbleDeci, capped at 12°, and overshoots the power a little', () => {
    let maxA = 0;
    let maxP = 0;
    for (let t = 0; t < 60; t++) {
      const s = shownAim(p, t, false);
      maxA = Math.max(maxA, Math.abs(s.angleDeci - 300));
      maxP = Math.max(maxP, s.powerMille);
    }
    expect(maxA).toBeGreaterThan(60);
    expect(maxA).toBeLessThanOrEqual(90);
    expect(maxP).toBeGreaterThan(600);
    expect(maxP).toBeLessThanOrEqual(660);
    const big = plan({ wobbleDeci: 400 });
    expect(Math.abs(shownAim(big, 0, false).angleDeci - big.angleDeci)).toBeLessThanOrEqual(
      WOBBLE_CAP_DECI,
    );
  });

  it('reduced motion: half the wobble, a shorter settle, no overshoot', () => {
    expect(Math.abs(shownAim(p, 0, true).angleDeci - 300)).toBeLessThanOrEqual(45);
    expect(settleProgress(p, 36, true)).toBe(1);
    expect(settleProgress(p, 36, false)).toBeLessThan(1);
    for (let t = 0; t < 60; t++) expect(shownAim(p, t, true).powerMille).toBeLessThanOrEqual(600);
  });
});

describe('thinkFor (DR-060: ≤ 4 ms a frame, review P-1)', () => {
  /** A fake bot whose every sim costs `cost(n)` ms on a fake clock. */
  function fake(sims: number, cost: (n: number) => number) {
    let t = 0;
    let left = sims;
    let n = 0;
    const bot = {
      get thinking() {
        return left > 0;
      },
      think(k: number) {
        expect(k).toBe(1);
        left--;
        t += cost(n++);
        return 1;
      },
    };
    return { bot, now: () => t, ran: () => n };
  }

  it('stops at the first sim that crosses the deadline, whatever a sim costs', () => {
    // Cheap sims (Seed), then a 2 ms sim (a heavy Pollen sim) mid-frame.
    const f = fake(500, (n) => (n < 10 ? 0.1 : 2));
    const used = thinkFor(f.bot, f.now, 3, 48);
    expect(used).toBe(11); // 10 × 0.1 ms + one 2 ms sim = 3 ms
    expect(f.now()).toBeLessThanOrEqual(3 + 2); // over by at most one sim
  });

  it('caps the sims of a frame when the clock does not move', () => {
    const f = fake(500, () => 0);
    expect(thinkFor(f.bot, f.now, 3, 48)).toBe(48);
  });

  it('stops when the job finishes', () => {
    const f = fake(5, () => 0.01);
    expect(thinkFor(f.bot, f.now, 3, 48)).toBe(5);
    expect(f.bot.thinking).toBe(false);
  });
});

describe('BotPlayer: a rejected fire is not a shot (review L-8)', () => {
  it('a fire the sim rejects (no ammo) does not reach afterShot or change the memory', () => {
    const s = setup(plan({ weapon: 'dewdrop' }));
    humanTurnIfFirst(s);
    const { m, bot, after, until } = s;
    (m.ammo[BOT_TEAM] as (typeof m.ammo)[number]).dewdrop = 0;
    const before = bot.memory;
    expect(until(() => fireOf(m) !== undefined && m.turns.team === BOT_TEAM)).toBe(true);
    // The fire was logged and refused; the bot's turn runs out without a shot.
    expect(until(() => m.turns.team !== BOT_TEAM, 4000)).toBe(true);
    expect(m.shots.every((sh) => m.ants[sh.shooter]?.team !== BOT_TEAM)).toBe(true);
    expect(after).not.toHaveBeenCalled();
    expect(bot.lastOutcome).toBeNull();
    expect(bot.memory).toBe(before);
  });
});

describe('BotPlayer review fixes (L-3, L-4)', () => {
  function pauseRun(pauseAt: number | null): number | null {
    const g = new TerrainGrid(960, 540, 'void');
    g.fillRect(0, 400, 960, 140, Material.SOIL);
    const ants = [createAnt(0, 0, 200, 400, 1), createAnt(1, 1, 700, 400, -1)];
    const m = new Match({
      seed: 1,
      levelId: 't',
      terrain: g,
      wind: CALM,
      ants,
      rules: { firstTeam: 1, timerOnInput: true },
    });
    const move: BotMove = { dir: -1, px: 40, ticks: 30, restTicks: 0, x: 660, y: 400 };
    const plan = {
      move,
      weapon: 'seed',
      facing: -1,
      angleDeci: 450,
      powerMille: 600,
      target: 0,
      thinkTicks: 10,
      wobbleDeci: 0,
      settleTicks: 36,
      overshoot: 0,
      debug: { best: null, brainFart: false, sims: 0 },
      memory: freshMemory(),
      chosen: null,
      ranked: [],
    } as unknown as BotPlan;
    const job = {
      step() {},
      done: true,
      plan,
      simsUsed: 0,
      reaim: () => plan,
    } as unknown as BotPlanJob;
    const bot = new BotPlayer({ team: 1, level: 50, boss: false }, { start: () => job });
    let aim = 0;
    let fireX: number | null = null;
    for (let i = 0; i < 400 && m.phase !== 'resolve'; i++) {
      if (m.phase === 'aim') {
        if (aim === pauseAt) m.push({ kind: 'cancel' }); // what Battle.resumePlay sends
        aim++;
      }
      bot.tick(m);
      m.step();
      if (m.phase === 'fire' && fireX === null) fireX = m.ants[1]?.x ?? null;
    }
    return fireX;
  }

  it('a Pause during the bot walk does not change where it fires from (L-3)', () => {
    const plain = pauseRun(null);
    expect(plain).not.toBeNull();
    expect(pauseRun(20)).toBe(plain);
  });

  it('does not start a turn for a knocked-out ant (L-4)', () => {
    const cfg = versusMatch(defaultTwoPlayer(), 5);
    cfg.rules = { ...cfg.rules, firstTeam: 1 };
    const m = new Match(cfg);
    const start = vi.fn();
    const bot = new BotPlayer({ team: 1, level: 50, boss: false }, { start });
    // Reach the bot's Move/Aim without letting the bot act yet.
    for (let g = 0; g < 10_000 && m.phase !== 'aim'; g++) m.step();
    expect(m.phase).toBe('aim');
    expect(m.turns.team).toBe(1);
    const me = m.ants[m.turns.ant];
    if (!me) throw new Error('no ant');
    me.state = 'ko';
    expect(() => bot.tick(m)).not.toThrow();
    expect(start).not.toHaveBeenCalled();
  });
});
