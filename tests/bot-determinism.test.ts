/**
 * OVR-024 regression tests (review findings A-1, A-2):
 *  - A bot match is still a pure function of (seed, levelId, command log), so
 *    the DR-047 save-by-replay resumes it (the bot no longer draws from the
 *    hashed `ai` stream).
 *  - A bot plan does not depend on how the solver is sliced while the live
 *    match keeps stepping (the solver plans on a frozen world copy), even with
 *    tick-dependent wind.
 */
import { describe, expect, it } from 'vitest';
import { BotGrids, startBotTurn } from '../src/ai/bot.ts';
import { botParams } from '../src/ai/botParams.ts';
import { simulateShot } from '../src/ai/shotSim.ts';
import { simulateOnScratch } from '../src/ai/solver.ts';
import { freshMemory } from '../src/ai/types.ts';
import { BotPlayer } from '../src/game/botPlayer.ts';
import { versusMatch } from '../src/game/twoPlayer.ts';
import { resumeMatch, slotOf } from '../src/save/matchSlot.ts';
import { defaultTwoPlayer } from '../src/save/schema.ts';
import { Match } from '../src/sim/match.ts';
import { STREAM_NAMES } from '../src/sim/rng.ts';
import { WEAPON_IDS } from '../src/sim/weapons/index.ts';
import { OscillateWind } from '../src/sim/wind.ts';

function planWithSlicing(perTick: number, seed: number, grids?: BotGrids) {
  const cfg = versusMatch(defaultTwoPlayer(), seed);
  cfg.wind = new OscillateWind({ amplitude: 4, periodTicks: 240 });
  const m = new Match(cfg);
  for (let g = 0; m.phase !== 'aim' && g < 10_000; g++) m.step();
  const job = startBotTurn({
    match: m,
    ant: m.turns.ant,
    params: botParams(60),
    memory: freshMemory(),
    grids,
  });
  for (let t = 0; !job.done && t < 5000; t++) {
    job.step(perTick);
    m.step(); // the live match keeps running while the bot thinks, as in Battle
  }
  const p = job.plan;
  if (!p) throw new Error('no plan');
  return { w: p.weapon, a: p.angleDeci, p: p.powerMille, t: p.target, mv: p.move?.px ?? 0 };
}

describe('bot determinism (OVR-024)', () => {
  it('gives the same plan however the solver is sliced, with oscillating wind', () => {
    for (const seed of [11, 12, 13]) {
      const ref = planWithSlicing(96, seed);
      expect(planWithSlicing(12, seed), `seed ${seed}`).toEqual(ref);
      expect(planWithSlicing(48, seed), `seed ${seed}`).toEqual(ref);
    }
  }, 120_000);

  it('reusing BotGrids across turns and matches gives the same plans (review P-2)', () => {
    const grids = new BotGrids();
    for (const seed of [11, 12, 13]) {
      expect(planWithSlicing(48, seed, grids), `seed ${seed}`).toEqual(planWithSlicing(48, seed));
    }
    // The scratch was used by terrain-changing sims and still equals the frozen grid.
    expect(grids.scratch?.hash()).toBe(grids.frozen?.hash());
  }, 120_000);

  it('reused BotGrids follow terrain that changed since the last turn (review P-2)', () => {
    const grids = new BotGrids();
    const planOn = (m: Match, g?: BotGrids) => {
      const job = startBotTurn({
        match: m,
        ant: m.turns.ant,
        params: botParams(60),
        memory: freshMemory(),
        grids: g,
      });
      while (!job.done) job.step(48);
      const p = job.plan;
      if (!p) throw new Error('no plan');
      return { w: p.weapon, a: p.angleDeci, p: p.powerMille, t: p.target, mv: p.move?.px ?? 0 };
    };
    const toAim = (seed: number) => {
      const m = new Match(versusMatch(defaultTwoPlayer(), seed));
      for (let g = 0; m.phase !== 'aim' && g < 10_000; g++) m.step();
      return m;
    };
    // Turn 1 fills the reused grids with the untouched arena.
    planOn(toAim(21), grids);
    // Then the terrain changes: big craters under and around every ant.
    for (const seed of [21, 22]) {
      const m = toAim(seed);
      for (const a of m.ants) if (a) m.world.grid.erase(a.x, a.y + 10, 46);
      const reused = planOn(m, grids);
      expect(grids.frozen?.hash()).toBe(m.world.grid.hash());
      expect(grids.scratch?.hash()).toBe(m.world.grid.hash());
      expect(reused, `seed ${seed}`).toEqual(planOn(m));
    }
  }, 120_000);

  it('a bot-vs-bot match resumes from its command log at every TurnEnd', () => {
    const setup = defaultTwoPlayer();
    const mk = () => new Match(versusMatch(setup, 777));
    const m = mk();
    const bots = [
      new BotPlayer({ team: 0, level: 40, boss: false }),
      new BotPlayer({ team: 1, level: 40, boss: false }),
    ];
    let seen = 0;
    let checked = 0;
    for (let t = 0; t < 60_000 && !m.over && checked < 6; t++) {
      for (const b of bots) {
        b.tick(m);
        b.think(48);
      }
      m.step();
      for (; seen < m.events.length; seen++) {
        const e = m.events[seen];
        if (e?.kind === 'phase' && e.phase === 'turnEnd') {
          const slot = slotOf(m, 'dev', { mode: 'versus', setup, terrainSeed: 0 });
          const res = resumeMatch(slot, 'dev', mk);
          expect(res.ok, `turnEnd at tick ${m.tick}`).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBe(6);
  }, 120_000);
});

/** Everything of a live match the bot's thinking must leave alone (review T-3). */
function liveState(m: Match) {
  const streams: Record<string, number[]> = {};
  for (const n of STREAM_NAMES) if (n !== 'ai') streams[n] = [...m.streams[n].getState()];
  return {
    streams,
    grid: m.world.grid.hash(),
    ants: m.world.ants.map((a) => ({ ...a })),
    pickups: m.world.pickups.map((p) => ({ ...p })),
    ammo: m.ammo.map((a) => ({ ...a })),
    tick: m.tick,
    worldTick: m.world.tick,
    wind: m.world.wind.gauge(m.tick),
    phase: m.phase,
    pending: m.turns.ring.pending.length,
    log: m.log.length,
    shots: m.shots.length,
  };
}

describe("the bot's thinking leaves the live match untouched (OVR-024, review T-3)", () => {
  it('startBotTurn run to the end changes no stream, cell, ant, pickup, ammo or tick', () => {
    const m = new Match(versusMatch(defaultTwoPlayer(), 31));
    m.world.pickups.push({ kind: 'honey', x: 480, y: 200 }, { kind: 'seeds', x: 300, y: 250 });
    for (let g = 0; m.phase !== 'aim' && g < 10_000; g++) m.step();
    const grids = new BotGrids();
    for (const ant of [0, 1, 2, 3]) {
      const before = liveState(m);
      const ai = m.streams.ai.getState();
      const hash = m.stateHash();
      // Each weapon with ammo is searched: Pollen and Grub change the terrain in their sims.
      const job = startBotTurn({
        match: m,
        ant,
        params: botParams(60),
        memory: freshMemory(),
        grids,
      });
      for (let i = 0; !job.done && i < 1000; i++) job.step(48);
      expect(job.done, `ant ${ant}`).toBe(true);
      expect(job.simsUsed, `ant ${ant}`).toBeGreaterThan(100);
      expect(liveState(m), `ant ${ant}`).toEqual(before);
      // OVR-024: the hashed `ai` stream is not drawn from either.
      expect(m.streams.ai.getState(), `ant ${ant}`).toEqual(ai);
      expect(m.stateHash(), `ant ${ant}`).toBe(hash);
    }
  });

  it("simulateShot and the scratch sim never draw from the world's spread stream", () => {
    const m = new Match(versusMatch(defaultTwoPlayer(), 32));
    const before = liveState(m);
    const scratch = m.world.grid.clone();
    for (const weapon of WEAPON_IDS) {
      for (const [angleDeci, powerMille] of [
        [450, 600],
        [700, 500],
      ] as const) {
        const input = { world: m.world, shooter: 0, weapon, angleDeci, powerMille };
        const sim = simulateShot(input);
        expect(sim.impact, `${weapon} ${angleDeci}/${powerMille}`).not.toBeNull();
        expect(liveState(m), `${weapon} ${angleDeci}/${powerMille}`).toEqual(before);
        if (weapon === 'pollen' || weapon === 'grub') {
          simulateOnScratch(input, scratch);
          expect(liveState(m), `scratch ${weapon}`).toEqual(before);
        }
      }
    }
  });
});
