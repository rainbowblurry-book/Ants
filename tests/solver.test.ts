/**
 * Shot solver and bot turn (DR-060, DR-066, J9, J22; DR-009 bot notes).
 * Headless: the real sim, flat test grids and the M1 stand-in arena.
 * performance.now is used here only, to report the budget (never in src/ai).
 */
import { describe, expect, it } from 'vitest';
import { bisectPower } from '../src/ai/bisect.ts';
import { BOT_SIMS_PER_FRAME, BotDriver, botScript, startBotTurn } from '../src/ai/bot.ts';
import { botParams } from '../src/ai/botParams.ts';
import { drawErrors, isLethalHit, perceivedWind } from '../src/ai/error.ts';
import { simulateShot } from '../src/ai/shotSim.ts';
import {
  MANY_WEAPONS,
  rankCandidates,
  reaimPower,
  SIMS_PER_ANGLE,
  SIMS_PER_PAIR,
  SIMS_PER_PAIR_MANY,
  SIMS_PER_TURN,
  scoreShot,
  searchPowerAt,
  simulateOnScratch,
  simulateWalk,
  solve,
  startSolver,
  TARGETS,
} from '../src/ai/solver.ts';
import { type Candidate, freshMemory } from '../src/ai/types.ts';
import { versusMatch } from '../src/game/twoPlayer.ts';
import type { TwoPlayerSetup } from '../src/save/schema.ts';
import { defaultAmmo, Match, type MatchConfig } from '../src/sim/match.ts';
import { type Ant, createAnt } from '../src/sim/movement.ts';
import { WIND_K } from '../src/sim/physics.ts';
import type { Ammo } from '../src/sim/pickups.ts';
import { Rng } from '../src/sim/rng.ts';
import { Material, TerrainGrid } from '../src/sim/terrain.ts';
import type { WeaponId, World } from '../src/sim/weapons/index.ts';
import { CALM, SwirlWind, type WindField } from '../src/sim/wind.ts';
import { buildScenarios } from './helpers/aiCapSuite.ts';

const GROUND = 400;

function flatGrid(): TerrainGrid {
  const g = new TerrainGrid(960, 540, 'void');
  g.fillRect(0, GROUND, 960, 540 - GROUND, Material.SOIL);
  return g;
}

function worldOf(grid: TerrainGrid, ants: Ant[]): World {
  return {
    grid,
    ants,
    wind: CALM,
    tick: 0,
    spread: Rng.fromString('solver:spread'),
    pickups: [],
    friendlyFire: true,
  };
}

const SETUP = {
  names: ['A', 'B'],
  ants: 2,
  arena: 0,
  timer: 30,
  starter: false,
  pickups: false,
  passPhone: false,
  hitOwnTeam: true,
} as unknown as TwoPlayerSetup;

function arenaMatch(seed: number | string = 1): Match {
  return new Match(versusMatch(SETUP, seed));
}

const ONLY = (w: WeaponId): Ammo => {
  const a: Ammo = { seed: 0, dewdrop: 0, pollen: 0, grub: 0, roller: 0, plop: 0 };
  a[w] = Number.POSITIVE_INFINITY;
  return a;
};

/** The wall arena: a 30 px ROCK wall 200 px tall just in front of the bot. */
function wallGrid(): TerrainGrid {
  const g = flatGrid();
  g.fillRect(235, GROUND - 200, 30, 200, Material.ROCK);
  return g;
}

describe('solver: finding shots (DR-060)', () => {
  it('finds a DR-062 hit with the Seed on flat ground at several distances (zero error)', () => {
    for (const d of [150, 300, 450, 600, 750]) {
      const ants = [createAnt(0, 0, 100, GROUND, -1), createAnt(1, 1, 100 + d, GROUND, -1)];
      const world = worldOf(flatGrid(), ants);
      const r = solve({ world, shooter: 0, ammo: ONLY('seed'), wind: CALM });
      const best = r.ranked[0] as Candidate;
      expect(best.weapon).toBe('seed');
      expect(best.target).toBe(1);
      expect(best.facing).toBe(1); // turned toward the target
      expect(r.move).toBeNull();
      const shooter = { ...(ants[0] as Ant), facing: best.facing };
      const sim = simulateShot({
        world: { ...world, ants: [shooter, ants[1] as Ant] },
        shooter: 0,
        weapon: 'seed',
        angleDeci: best.angleDeci,
        powerMille: best.powerMille,
      });
      expect(isLethalHit(sim, 1, ants[1] as Ant), `d=${d}`).toBe(true);
      expect(sim.damage[1]).toBeGreaterThanOrEqual(19);
      expect(best.score).toBeCloseTo(sim.damage[1] as number, 6);
    }
  });

  it('shoots toward a target on the left too', () => {
    const ants = [createAnt(0, 0, 700, GROUND, 1), createAnt(1, 1, 350, GROUND, 1)];
    const r = solve({
      world: worldOf(flatGrid(), ants),
      shooter: 0,
      ammo: ONLY('seed'),
      wind: CALM,
    });
    expect(r.ranked[0]?.facing).toBe(-1);
    expect(r.ranked[0]?.score).toBeGreaterThanOrEqual(19);
  });

  it('never picks the Plop, even with Plop ammo and nothing else', () => {
    const m = arenaMatch();
    const r = solve({ world: m.world, shooter: 0, ammo: defaultAmmo(), wind: CALM });
    expect(r.simsByWeapon.plop).toBe(0);
    expect(r.ranked.every((c) => c.weapon !== 'plop')).toBe(true);
    const plopOnly = solve({ world: m.world, shooter: 0, ammo: ONLY('plop'), wind: CALM });
    expect(plopOnly.ranked).toEqual([]);
    expect(plopOnly.sims).toBe(0);
  });

  it('prefers 40°–65° within 2 points of the best (J22)', () => {
    const c = (angleDeci: number, score: number): Candidate => ({
      weapon: 'seed',
      target: 1,
      facing: 1,
      angleDeci,
      powerMille: 600,
      score,
      selfDamage: 0,
    });
    expect(rankCandidates([c(300, 36), c(500, 34.5)])[0]?.angleDeci).toBe(500);
    expect(rankCandidates([c(300, 36), c(500, 33.9)])[0]?.angleDeci).toBe(300);
    expect(rankCandidates([c(700, 36), c(650, 36), c(400, 35)])[0]?.angleDeci).toBe(650);
    // On flat ground many angles hit directly: the pick is in the band.
    for (const d of [250, 400, 550]) {
      const ants = [createAnt(0, 0, 100, GROUND, 1), createAnt(1, 1, 100 + d, GROUND, -1)];
      const r = solve({
        world: worldOf(flatGrid(), ants),
        shooter: 0,
        ammo: ONLY('seed'),
        wind: CALM,
      });
      const best = r.ranked[0] as Candidate;
      expect(best.angleDeci).toBeGreaterThanOrEqual(400);
      expect(best.angleDeci).toBeLessThanOrEqual(650);
    }
  });

  it('scores enemy damage, KOs, the HP tie-break, self and ally damage (DR-060)', () => {
    const ants = [
      createAnt(0, 0, 100, GROUND, 1),
      createAnt(1, 0, 300, GROUND, 1),
      createAnt(2, 1, 500, GROUND, -1),
    ];
    (ants[2] as Ant).hp = 50;
    const res = { damage: [4, 10, 50], kos: [2] } as unknown as Parameters<typeof scoreShot>[0];
    const s = scoreShot(res, ants, 0, 2);
    expect(s.score).toBeCloseTo(50 + 20 + 0.2 * 0.5 - 1.5 * 4 - 10, 9);
  });

  it('an ally knock-out costs 20 points, the mirror of an enemy one (OVR-022)', () => {
    const ants = [
      createAnt(0, 0, 100, GROUND, 1),
      createAnt(1, 0, 300, GROUND, 1),
      createAnt(2, 1, 500, GROUND, -1),
    ];
    const res = (damage: number[], kos: number[]) =>
      ({ damage, kos }) as unknown as Parameters<typeof scoreShot>[0];
    // The same 30 damage to the ally, without and with its knock-out.
    const hurt = scoreShot(res([0, 30, 0], []), ants, 0, 2);
    const ko = scoreShot(res([0, 30, 0], [1]), ants, 0, 2);
    expect(hurt.score).toBeCloseTo(-30, 9);
    expect(ko.score).toBeCloseTo(-30 - 20, 9);
    expect(ko.ally).toBe(30);
    // An enemy knock-out still scores +20, and both in one shot cancel out.
    const both = scoreShot(res([0, 30, 40], [1, 2]), ants, 0, 2);
    expect(both.score).toBeCloseTo(40 - 30 + 20 - 20, 9);
  });

  it('the scratch-grid sim equals simulateShot for Pollen and Grub, and restores the grid', () => {
    const m = arenaMatch();
    const scratch = m.world.grid.clone();
    const before = m.world.grid.hash();
    for (const weapon of ['pollen', 'grub'] as const) {
      for (const [angleDeci, powerMille] of [
        [450, 600],
        [300, 800],
        [650, 700],
        [200, 400],
      ] as const) {
        const input = { world: m.world, shooter: 0, weapon, angleDeci, powerMille };
        const a = simulateOnScratch(input, scratch);
        const b = simulateShot(input);
        expect(a.blasts).toEqual(b.blasts);
        expect(a.damage).toEqual(b.damage);
        expect(a.kos).toEqual(b.kos);
        expect(a.ticks).toBe(b.ticks);
        expect(scratch.hash()).toBe(before);
      }
    }
    expect(m.world.grid.hash()).toBe(before);
  });
});

describe('solver: power search precision (DR-060, DR-065; review T-1)', () => {
  // The in-game solver has its own power search (solver.ts), not bisectPower
  // (bisect.ts, the ai-cap test's). On every ai-cap scenario at zero error,
  // Seed only, fixed angle, it must land on the target x as closely as the
  // bisection does. The target ant is taken out of the way (knocked out), so
  // the shot lands on the ground at the target x instead of on the hurtbox:
  // this measures the power search alone, not the hurtbox shape.
  const scenarios = buildScenarios();
  const SEED_ONLY = ONLY('seed');
  function run(k: number) {
    return scenarios.map((s) => {
      const ants = s.world.ants.map((a) => ({ ...a }));
      const target = ants[s.target] as Ant;
      ants[s.target] = { ...target, state: 'ko' };
      const world: World = { ...s.world, ants };
      const solver = searchPowerAt(
        { world, shooter: 0, ammo: SEED_ONLY, wind: world.wind, weapons: ['seed'] },
        s.target,
        s.angleDeci,
        k,
      );
      const bis = bisectPower({
        world,
        shooter: 0,
        weapon: 'seed',
        angleDeci: s.angleDeci,
        tx: target.x,
        ty: target.y,
      });
      const bisErr = bis.sim.impact ? Math.abs(bis.sim.impact.x - target.x) : Number.NaN;
      if (!solver) throw new Error(`scenario ${s.index}: no sim ran`);
      return { s, err: Math.abs(solver.past), sims: solver.sims, bisErr };
    });
  }

  it('lands within 2 px of the target x on every ai-cap scenario, as bisectPower does', () => {
    // With bisectPower's own budget (11 sims), everywhere. 2 px = the 1 px stop + 1.
    const full = run(11);
    expect(full).toHaveLength(144);
    for (const r of full) {
      const tag = `scenario ${r.s.index} (d ${r.s.distance}, h ${r.s.height}, w ${r.s.wind}, ${r.s.angleDeci / 10}°)`;
      expect(r.bisErr, tag).toBeLessThanOrEqual(2);
      expect(r.err, tag).toBeLessThanOrEqual(2);
      expect(r.err, tag).toBeLessThanOrEqual(r.bisErr + 2);
    }
    // With the sweep's in-game budget (8 sims an angle) it converges almost
    // everywhere; d 700, h +60, wind +5, 45° is about 7 px off after 8 sims.
    const game = run(SIMS_PER_ANGLE);
    const off = game.filter((r) => r.err > 2);
    expect(off.length).toBeLessThanOrEqual(2);
    for (const r of game) expect(r.err, `scenario ${r.s.index}`).toBeLessThanOrEqual(8);
    expect(game.reduce((a, r) => a + r.err, 0) / game.length).toBeLessThan(1);
  });
});

describe('solver: budget (DR-060, DR-009)', () => {
  it('respects the per-pair and per-turn sim caps', () => {
    const m = arenaMatch();
    for (const shooter of [0, 1, 2, 3]) {
      const team = (m.world.ants[shooter] as Ant).team;
      const ammo = m.ammo[team] as Ammo;
      const r = solve({ world: m.world, shooter, ammo, wind: m.world.wind });
      expect(r.sims).toBeLessThanOrEqual(SIMS_PER_TURN);
      // 5 weapons (Plop excluded): ≤ 120 per (weapon, target).
      for (const w of ['seed', 'dewdrop', 'pollen', 'grub', 'roller'] as const) {
        expect(r.simsByWeapon[w]).toBeGreaterThan(0);
        expect(r.simsByWeapon[w]).toBeLessThanOrEqual(SIMS_PER_PAIR_MANY * TARGETS + 10);
      }
      const total = Object.values(r.simsByWeapon).reduce((a, b) => a + b, 0);
      expect(total).toBe(r.sims);
    }
    const few = solve({
      world: m.world,
      shooter: 0,
      ammo: { ...defaultAmmo(), grub: 0, roller: 0 },
      wind: m.world.wind,
    });
    expect(MANY_WEAPONS).toBe(5);
    for (const w of ['seed', 'dewdrop', 'pollen'] as const) {
      expect(few.simsByWeapon[w]).toBeLessThanOrEqual(SIMS_PER_PAIR * TARGETS);
    }
    const capped = solve({
      world: m.world,
      shooter: 0,
      ammo: defaultAmmo(),
      wind: CALM,
      maxSims: 150,
    });
    expect(capped.sims).toBeLessThanOrEqual(150);
    expect(capped.sims).toBeGreaterThan(50);
    expect(capped.ranked.length).toBeGreaterThan(0);
  });

  it('a step never runs more sims than asked, and the slicing does not change the result', () => {
    const m = arenaMatch();
    const input = { world: m.world, shooter: 0, ammo: m.ammo[0] as Ammo, wind: m.world.wind };
    const job = startSolver(input);
    let last = 0;
    while (!job.done) {
      job.step(7);
      expect(job.sims - last).toBeLessThanOrEqual(7);
      last = job.sims;
    }
    expect(job.result).toEqual(solve(input));
  });

  it(`a bot turn finishes in ≤ 25 steps at ${BOT_SIMS_PER_FRAME} sims a step (stand-in arena, 5 weapons)`, () => {
    const lines: string[] = [];
    for (const seed of [1, 2, 3]) {
      const m = arenaMatch(seed);
      for (const ant of [0, 1, 2, 3]) {
        const t0 = performance.now();
        const job = startBotTurn({ match: m, ant, params: botParams(100), memory: freshMemory() });
        let steps = 0;
        while (!job.done) {
          job.step(BOT_SIMS_PER_FRAME);
          steps++;
        }
        const ms = performance.now() - t0;
        expect(steps).toBeLessThanOrEqual(25);
        expect(job.simsUsed).toBeLessThanOrEqual(SIMS_PER_TURN);
        lines.push(
          `seed ${seed} ant ${ant}: ${job.simsUsed} sims, ${steps} steps, ${ms.toFixed(1)} ms`,
        );
      }
    }
    console.log(`DR-060 budget (desktop node):\n${lines.join('\n')}`);
  });
});

describe('solver: move first (DR-060)', () => {
  it('walks out from behind a wall when no shot scores 12, and the walk is simulated exactly', () => {
    const ants = [createAnt(0, 0, 200, GROUND, 1), createAnt(1, 1, 500, GROUND, -1)];
    const world = worldOf(wallGrid(), ants);
    const r = solve({ world, shooter: 0, ammo: ONLY('seed'), wind: CALM });
    expect(r.standScore).toBeLessThan(12);
    expect(r.move).not.toBeNull();
    const mv = r.move as NonNullable<typeof r.move>;
    expect(mv.dir).toBe(-1);
    expect(mv.px).toBeLessThanOrEqual(120);
    expect(r.ranked[0]?.score).toBeGreaterThan(r.standScore);
    // The ant itself is untouched.
    expect(ants[0]?.x).toBe(200);

    // Play the plan in a real match: the ant must end exactly where the solver walked it.
    const cfg: MatchConfig = {
      seed: 'wall',
      levelId: 'wall',
      terrain: wallGrid(),
      wind: CALM,
      ants: [createAnt(0, 0, 200, GROUND, 1), createAnt(1, 1, 500, GROUND, -1)],
      ammo: [ONLY('seed'), ONLY('seed')],
    };
    const match = new Match(cfg);
    while (match.phase !== 'aim') match.step();
    const job = startBotTurn({ match, ant: 0, params: botParams(100), memory: freshMemory() });
    job.step(SIMS_PER_TURN);
    const plan = job.plan;
    expect(plan?.move).toEqual(mv);
    const driver = new BotDriver(plan as NonNullable<typeof plan>);
    let firedAt = -1;
    while (match.phase === 'aim' && match.tick < 2000) {
      driver.beforeStep(match);
      match.step();
      if ((match.phase as string) === 'fire') firedAt = match.tick;
    }
    expect(firedAt).toBeGreaterThan(0);
    const me = match.world.ants[0] as Ant;
    expect(me.x).toBe(mv.x);
    expect(me.y).toBe(mv.y);
    expect(me.facing).toBe(plan?.facing);
    expect(match.events.some((e) => e.kind === 'reject')).toBe(false);
  });

  it('moves first when the best standing shot hurts the shooter by more than 5, even scoring ≥ 12', () => {
    // An enemy 30 px away: every standing hit splashes the shooter.
    const near = (gap: number) => {
      const ants = [createAnt(0, 0, 400, GROUND, 1), createAnt(1, 1, 400 + gap, GROUND, -1)];
      const world = worldOf(flatGrid(), ants);
      const stand = solve({ world, shooter: 0, ammo: ONLY('seed'), wind: CALM, allowMove: false });
      const full = solve({ world, shooter: 0, ammo: ONLY('seed'), wind: CALM });
      return { best: stand.ranked[0] as Candidate, full };
    };
    const close = near(30);
    expect(close.best.score).toBeGreaterThanOrEqual(12);
    expect(close.best.selfDamage).toBeGreaterThan(5);
    expect(close.full.standScore).toBeCloseTo(close.best.score, 9);
    expect(close.full.move).not.toBeNull();
    // It walks away from the enemy and the shot from there spares the shooter.
    expect(close.full.move?.dir).toBe(-1);
    expect(close.full.ranked[0]?.selfDamage).toBeLessThan(close.best.selfDamage);
    expect(close.full.ranked[0]?.score).toBeGreaterThan(close.best.score);
    // Self-damage of exactly 5 is not "> 5": with a good score, no move.
    const edge = near(40);
    expect(edge.best.score).toBeGreaterThanOrEqual(12);
    expect(edge.best.selfDamage).toBe(5);
    expect(edge.full.move).toBeNull();
  });

  it('simulateWalk stops at a wall and returns null when it goes nowhere', () => {
    const ant = createAnt(0, 0, 200, GROUND, 1);
    const stopped = simulateWalk(wallGrid(), ant, 1, 40);
    expect(stopped?.move.px).toBeLessThan(40);
    expect(stopped?.move.x).toBeLessThan(235 - 16);
    const pinned = { ...(stopped?.ant as Ant), budget: 160 };
    expect(simulateWalk(wallGrid(), pinned, 1, 40)).toBeNull();
    const w = simulateWalk(flatGrid(), ant, 1, 40);
    expect(w?.move.x).toBeCloseTo(240, 6);
    expect(w?.move.ticks).toBe(30);
    expect(ant.x).toBe(200);
  });
});

describe('bot turn (DR-061, DR-066)', () => {
  it('is deterministic: the same match gives the same plan, whatever the slicing', () => {
    const a = arenaMatch(7);
    const b = arenaMatch(7);
    const ja = startBotTurn({ match: a, ant: 1, params: botParams(40), memory: freshMemory() });
    const jb = startBotTurn({ match: b, ant: 1, params: botParams(40), memory: freshMemory() });
    while (!ja.done) ja.step(1);
    jb.step(SIMS_PER_TURN);
    expect(ja.plan).toEqual(jb.plan);
    expect(a.streams.ai.getState()).toEqual(b.streams.ai.getState());
  });

  it('plans DR-066 timing: think ticks, wobble 3·σ_a capped at 12°, settle 36..72', () => {
    const m = arenaMatch();
    for (const level of [1, 30, 70, 100]) {
      const p = botParams(level);
      const job = startBotTurn({ match: m, ant: 0, params: p, memory: freshMemory() });
      job.step(SIMS_PER_TURN);
      const plan = job.plan as NonNullable<typeof job.plan>;
      expect(plan.thinkTicks).toBe(Math.round(p.thinkS * 60));
      expect(plan.wobbleDeci).toBe(Math.min(120, Math.round(30 * p.sigmaA)));
      expect(plan.settleTicks).toBeGreaterThanOrEqual(36);
      expect(plan.settleTicks).toBeLessThanOrEqual(72);
      if (level >= 90) expect(plan.overshoot).toBe(0);
      else expect(plan.overshoot).toBeGreaterThan(0);
      expect(Number.isInteger(plan.angleDeci) && Number.isInteger(plan.powerMille)).toBe(true);
      const script = botScript(plan);
      expect(script.map((s) => s.cmd.kind)).toEqual(['face', 'fire']);
      expect(script[1]?.at).toBe(plan.thinkTicks + plan.settleTicks);
    }
  });

  it('never shoots its own team on purpose', () => {
    // Stand-in arena with friendly fire on: every candidate aims at an enemy,
    // and the best shot does more to the enemy than to the shooter's side.
    const m = arenaMatch(3);
    for (const shooter of [0, 1, 2, 3]) {
      const me = m.world.ants[shooter] as Ant;
      const r = solve({ world: m.world, shooter, ammo: m.ammo[me.team] as Ammo, wind: CALM });
      for (const c of r.ranked) expect((m.world.ants[c.target] as Ant).team).not.toBe(me.team);
      expect(r.ranked[0]?.score).toBeGreaterThan(0);
    }
    // An ally hugging the enemy: the bot still picks a shot that spares the ally.
    const ants = [
      createAnt(0, 0, 150, GROUND, 1),
      createAnt(1, 0, 470, GROUND, 1),
      createAnt(2, 1, 520, GROUND, -1),
    ];
    const world = worldOf(flatGrid(), ants);
    const r = solve({ world, shooter: 0, ammo: ONLY('seed'), wind: CALM, allowMove: false });
    const best = r.ranked[0] as Candidate;
    expect(best.target).toBe(2);
    const sim = simulateShot({
      world,
      shooter: 0,
      weapon: best.weapon,
      angleDeci: best.angleDeci,
      powerMille: best.powerMille,
    });
    expect(sim.damage[2]).toBeGreaterThan((sim.damage[1] as number) + (sim.damage[0] as number));
    // With the enemy out of reach behind ROCK, it does not settle for hitting the ally.
    const g = flatGrid();
    g.fillRect(500, 0, 460, GROUND, Material.ROCK);
    g.fillRect(560, GROUND - 60, 400, 60, Material.EMPTY);
    const hidden = [
      createAnt(0, 0, 150, GROUND, 1),
      createAnt(1, 0, 420, GROUND, 1),
      createAnt(2, 1, 700, GROUND, -1),
    ];
    const r2 = solve({ world: worldOf(g, hidden), shooter: 0, ammo: ONLY('seed'), wind: CALM });
    const b2 = r2.ranked[0] as Candidate;
    const s2 = simulateShot({
      world: worldOf(g, hidden),
      shooter: 0,
      weapon: 'seed',
      angleDeci: b2.angleDeci,
      powerMille: b2.powerMille,
    });
    expect(s2.damage[1]).toBe(0);
  });
});

describe('late solve: re-aim at the real fire tick (OVR-021 known limit)', () => {
  /** A wind that grows with the sim tick, so the tick a shot leaves at matters. */
  const RAMP: WindField = {
    onTurnStart() {},
    accel: (_x, _y, tick) => ({ x: 0.5 * tick, y: 0 }),
    gauge: () => ({ level: 0 }) as ReturnType<WindField['gauge']>,
  };
  const LATE = 120;

  function setup(wind: WindField) {
    const ants = [createAnt(0, 0, 100, GROUND, 1), createAnt(1, 1, 500, GROUND, -1)];
    const world: World = { ...worldOf(flatGrid(), ants), wind };
    const input = { world, shooter: 0, ammo: ONLY('seed'), wind, fireDelay: 0, allowMove: false };
    const best = solve(input).ranked[0] as Candidate;
    const missAt = (delay: number, powerMille: number) => {
      const shooter = { ...(ants[0] as Ant), facing: best.facing };
      const sim = simulateShot({
        world: { ...world, ants: [shooter, ants[1] as Ant], tick: delay },
        shooter: 0,
        weapon: 'seed',
        angleDeci: best.angleDeci,
        powerMille,
        wind,
      });
      return Math.abs((sim.impact?.x ?? 1e9) - 500);
    };
    return { input, best, missAt };
  }

  it('a tick-dependent wind makes the planned shot miss when it leaves late', () => {
    const { best, missAt } = setup(RAMP);
    expect(missAt(0, best.powerMille)).toBeLessThan(6);
    expect(missAt(LATE, best.powerMille)).toBeGreaterThan(12);
  });

  it('reaimPower finds a power that hits at the real fire tick, in a few sims', () => {
    const { input, best, missAt } = setup(RAMP);
    const re = reaimPower(input, null, best, LATE);
    expect(re.powerMille).not.toBe(best.powerMille);
    expect(missAt(LATE, re.powerMille)).toBeLessThan(6);
    expect(re.sims).toBeLessThanOrEqual(2 + SIMS_PER_ANGLE);
  });

  it('with a wind that does not depend on the tick it keeps the power (two sims)', () => {
    const { input, best } = setup(CALM);
    const re = reaimPower(input, null, best, LATE);
    expect(re.powerMille).toBe(best.powerMille);
    expect(re.sims).toBe(2);
    expect(reaimPower(input, null, best, 0)).toEqual({ powerMille: best.powerMille, sims: 0 });
  });

  it('BotPlanJob.reaim: on time it is the same plan, late it moves the fired power with the shot', () => {
    const m = arenaMatch(3);
    m.world.wind = RAMP;
    const params = botParams(100, { boss: true, rattled: false });
    const job = startBotTurn({ match: m, ant: 0, params, memory: freshMemory(), allowMove: false });
    while (!job.done) job.step(BOT_SIMS_PER_FRAME);
    const plan = job.plan as NonNullable<typeof job.plan>;
    expect(plan.chosen).not.toBeNull();
    expect(job.reaim(plan.thinkTicks)).toBe(plan);
    const late = job.reaim(plan.thinkTicks + LATE);
    expect(late.chosen?.powerMille).not.toBe(plan.chosen?.powerMille);
    const dp = (late.chosen?.powerMille ?? 0) - (plan.chosen?.powerMille ?? 0);
    expect(late.powerMille - plan.powerMille).toBe(dp);
    expect(late.angleDeci).toBe(plan.angleDeci);
  });
});

describe('the wind a bot believes in (DR-061)', () => {
  it('misreads the level part only: the up and down part of a swirl is exact, so bots can aim in it', () => {
    const e = drawErrors(Rng.fromString('bot-wind'), botParams(45));
    expect(e.windScale !== 1 || e.windOffset !== 0).toBe(true);
    for (let start = 0; start < 8; start++) {
      const swirl = new SwirlWind({ magnitude: 3, start });
      const real = swirl.accel();
      const seen = perceivedWind(swirl, e).accel(480, 200, 0);
      expect(seen.y, `start ${start}`).toBe(real.y);
      expect(seen.x).toBeCloseTo(real.x * e.windScale + e.windOffset * WIND_K, 9);
    }
  });
});
