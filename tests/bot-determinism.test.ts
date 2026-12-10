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
import { freshMemory } from '../src/ai/types.ts';
import { BotPlayer } from '../src/game/botPlayer.ts';
import { versusMatch } from '../src/game/twoPlayer.ts';
import { resumeMatch, slotOf } from '../src/save/matchSlot.ts';
import { defaultTwoPlayer } from '../src/save/schema.ts';
import { Match } from '../src/sim/match.ts';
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
