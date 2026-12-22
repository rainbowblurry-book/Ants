/**
 * Headless bot-vs-bot matches on the M1 stand-in arena (src/ai/botMatch.ts).
 * The runner drives Match.push / step with the plans' walk, face and fire
 * commands, as the Battle scene will.
 */
import { describe, expect, it } from 'vitest';
import { runBotMatch } from '../src/ai/botMatch.ts';
import { versusMatch } from '../src/game/twoPlayer.ts';
import type { TwoPlayerSetup } from '../src/save/schema.ts';
import type { MatchConfig } from '../src/sim/match.ts';
import { createAnt } from '../src/sim/movement.ts';
import { Material, TerrainGrid } from '../src/sim/terrain.ts';
import type { WindField } from '../src/sim/wind.ts';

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

describe('headless bot match', () => {
  it('plays a full match to a result, every shot fired, deterministically', () => {
    const run = () =>
      runBotMatch({ config: versusMatch(SETUP, 'bots-1'), sides: [{ level: 90 }, { level: 30 }] });
    const a = run();
    expect(a.result).not.toBeNull();
    expect(a.result?.reason).toBe('eliminated');
    expect(a.shots.length).toBeGreaterThan(1);
    // Every planned turn fired (no timeouts, no rejected commands).
    expect(a.timeouts).toBe(0);
    expect(a.rejects).toBe(0);
    for (const s of a.shots) expect(s.plan.debug.sims).toBeGreaterThan(0);
    expect(a.shots.length).toBe(a.sims.length);
    for (const n of a.sims) expect(n).toBeLessThanOrEqual(1200);
    const b = run();
    expect(b.stateHash).toBe(a.stateHash);
    expect(b.ticks).toBe(a.ticks);
  }, 20_000);
});

describe('headless bot match: a late solve re-aims at the real fire tick (OVR-021, CP1 C6)', () => {
  /** RAMP-style: the wind grows with the sim tick, so the tick a shot leaves at matters. */
  const RAMP: WindField = {
    onTurnStart() {},
    accel: (_x, _y, tick) => ({ x: Math.max(-1500, Math.min(1500, 3 * tick - 600)), y: 0 }),
    gauge: () => ({ level: 0, vertical: 0, gust: false }),
  };

  /** Flat floor, one ant each, Seed only: the first shot is the bot's aim and nothing else. */
  function flat(seed: string): MatchConfig {
    const g = new TerrainGrid(960, 540, 'floor');
    g.fillRect(0, 400, 960, 140, Material.SOIL);
    const ammo = {
      seed: Number.POSITIVE_INFINITY,
      dewdrop: 0,
      pollen: 0,
      grub: 0,
      roller: 0,
      plop: 0,
    };
    return {
      seed,
      levelId: 'reaim',
      terrain: g,
      wind: RAMP,
      ants: [createAnt(0, 0, 200, 400, 1), createAnt(1, 1, 700, 400, -1)],
      ammo: [{ ...ammo }, { ...ammo }],
      kit: ['seed'],
      rules: { firstTeam: 0, gate: false, timerOnInput: false },
    };
  }

  it('one sim a tick makes the solve run past the think time; the first shots still hit', () => {
    const SEEDS = 12;
    let hits = 0;
    let late = 0;
    for (let i = 0; i < SEEDS; i++) {
      const r = runBotMatch({
        config: flat(`reaim-${i}`),
        sides: [
          { level: 100, boss: true },
          { level: 100, boss: true },
        ],
        simsPerFrame: 1,
        maxTicks: 450,
      });
      const first = r.shots[0];
      expect(first?.team).toBe(0);
      // The solve took more ticks than the planned think: the shot leaves late.
      if ((r.sims[0] ?? 0) > (first?.plan.thinkTicks ?? 0)) late++;
      if (first?.hit) hits++;
    }
    expect(late).toBe(SEEDS);
    // Measured: 9 of 12 hit with the re-aim, 1 of 12 without it (job.plan fired as planned).
    expect(hits).toBeGreaterThanOrEqual(8);
  });
});
