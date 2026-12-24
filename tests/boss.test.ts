/**
 * The boss loop (src/sim/boss.ts; DR-053, DR-037, DR-126, PLAN §7, HANDOFF stage 9):
 * the telegraph shows one full turn before the trick, the trick sets the wind, the cluster
 * fires, phase 2 refills the escorts, the table holds bosses 1–7, Level 10 plays it, the bot
 * plays boss turns, and a boss match replays exactly.
 */
import { describe, expect, it } from 'vitest';
import { runBotMatch } from '../src/ai/botMatch.ts';
import { simulateOnScratch } from '../src/ai/solver.ts';
import { campaignMatch, levelDef } from '../src/game/campaign.ts';
import { bossErrors } from '../src/levels/schema.ts';
import { GustWind } from '../src/levels/wind.ts';
import {
  BOSS_IDS,
  type BossId,
  bossDef,
  bossView,
  bossWeapons,
  clusterFor,
  trickValue,
} from '../src/sim/boss.ts';
import { Match, type MatchConfig } from '../src/sim/match.ts';
import { createAnt } from '../src/sim/movement.ts';
import { WIND_K } from '../src/sim/physics.ts';
import { runLog } from '../src/sim/replay.ts';
import { Material } from '../src/sim/terrain.ts';
import {
  ColumnWind,
  CompositeWind,
  LevelWind,
  SwirlWind,
  type WindField,
  type WindGauge,
} from '../src/sim/wind.ts';
import { eventsOf, flatGrid, GROUND_Y, plentyAmmo } from '../tools/match-fixture.ts';

type Ev<K extends string> = Extract<Match['events'][number], { kind: K }>;

/** Two player ants on the left; the boss at x 760 and its escorts behind it on the right. */
function bossConfig(id: BossId, o: { escorts?: number; wind?: WindField } = {}): MatchConfig {
  const def = bossDef(id);
  if (!def) throw new Error(id);
  const n = o.escorts ?? def.escorts;
  const ants = [createAnt(0, 0, 120, GROUND_Y, 1), createAnt(1, 0, 220, GROUND_Y, 1)];
  const boss = createAnt(2, 1, 760, GROUND_Y, -1);
  boss.hp = def.hp;
  ants.push(boss);
  for (let i = 0; i < n; i++) ants.push(createAnt(3 + i, 1, 840 + 50 * i, GROUND_Y, -1));
  return {
    seed: `boss-${id}`,
    levelId: 'B',
    terrain: flatGrid('floor'),
    wind: o.wind ?? new LevelWind({ maxAbs: 4, maxStep: 3, everyNTurns: 1 }),
    ants,
    ammo: [plentyAmmo(), plentyAmmo()],
    // Short turns: every turn times out, nothing is fired, nobody is hurt.
    rules: { turnTicks: 30 },
    boss: { id, ant: 2 },
  };
}

interface TickRow {
  tick: number;
  turn: number;
  team: number;
  /** The cued trick's level / multiplier as the HUD sees it, or null. */
  next: { level: number | null; mul: number } | null;
}

/** Steps until `tricks` tricks have fired, recording what the HUD would show each tick. */
function play(m: Match, tricks: number, each?: (m: Match) => void): TickRow[] {
  const rows: TickRow[] = [];
  for (let n = 0; n < 200000 && !m.over; n++) {
    if (eventsOf(m, 'bossTrick').length >= tricks) break;
    m.step();
    each?.(m);
    const v = bossView(m.boss as NonNullable<Match['boss']>);
    rows.push({
      tick: m.tick,
      turn: m.turns.turn,
      team: m.turns.team,
      next: v.next ? { level: v.next.level, mul: v.next.mul } : null,
    });
  }
  return rows;
}

/**
 * The player's (team 0) turns lying wholly between the cue and the trick: TurnStart after the
 * cue, TurnEnd before the trick.
 */
function fullTurnsBetween(m: Match, cue: Ev<'bossTelegraph'>, trick: Ev<'bossTrick'>): number[] {
  const ph = eventsOf(m, 'phase');
  const out: number[] = [];
  for (const s of ph) {
    if (s.phase !== 'turnStart' || s.team !== 0 || s.tick <= cue.tick) continue;
    const end = ph.find((e) => e.phase === 'turnEnd' && e.turn === s.turn);
    if (end && end.tick < trick.tick) out.push(s.turn);
  }
  return out;
}

/** Every cue is followed by its trick with at least one full player turn in between, cued all along. */
function expectFullTurnBeforeEachTrick(m: Match, rows: TickRow[]): void {
  const cues = eventsOf(m, 'bossTelegraph');
  const tricks = eventsOf(m, 'bossTrick');
  expect(tricks.length).toBeGreaterThan(0);
  expect(cues.length).toBeGreaterThanOrEqual(tricks.length);
  tricks.forEach((trick, i) => {
    const cue = cues[i] as Ev<'bossTelegraph'>;
    expect(cue.tick).toBeLessThan(trick.tick);
    expect(cue.trick).toBe(trick.trick);
    const turns = fullTurnsBetween(m, cue, trick);
    expect(turns.length, `trick ${i}: a full player turn after the cue`).toBeGreaterThanOrEqual(1);
    // The cue shows through all of that turn (the Next chip and the ghost arrow, DR-126).
    for (const r of rows.filter((x) => turns.includes(x.turn))) {
      expect(r.next).toEqual({ level: cue.level, mul: cue.mul });
    }
  });
}

describe('boss telegraph: one full turn before the trick (HANDOFF stage 9, DR-053)', () => {
  for (const id of BOSS_IDS) {
    it(`${id} with its escorts`, () => {
      const m = new Match(bossConfig(id));
      const rows = play(m, 3);
      expectFullTurnBeforeEachTrick(m, rows);
    });

    it(`${id} alone (escorts out): still a full turn between cue and trick`, () => {
      const m = new Match(bossConfig(id, { escorts: 0 }));
      const rows = play(m, 3);
      expectFullTurnBeforeEachTrick(m, rows);
    });
  }

  it('boss.biome3 phase 2 (the shorter loop) keeps the rule', () => {
    const m = new Match(bossConfig('boss.biome3'));
    // Drop the boss to half HP after its first trick: phase 2 starts at the next TurnEnd.
    const rows = play(m, 4, (mm) => {
      const b = mm.ants[2];
      if (b && eventsOf(mm, 'bossTrick').length >= 1 && mm.boss?.phase === 1) b.hp = 180;
    });
    expect(eventsOf(m, 'bossPhase').map((e) => e.phase)).toEqual([2]);
    expectFullTurnBeforeEachTrick(m, rows);
  });
});

describe('boss loop: plain, telegraph, trick, cluster on the boss own turns (DR-053)', () => {
  it('the boss turns run plain → telegraph → trick → cluster, and the cue comes just before the telegraph turn', () => {
    const m = new Match(bossConfig('boss.biome1'));
    const steps: string[] = [];
    let last = -1;
    play(m, 2, (mm) => {
      const b = mm.boss;
      if (b?.current && mm.turns.turn !== last) {
        last = mm.turns.turn;
        steps.push(b.current);
      }
    });
    expect(steps.slice(0, 5)).toEqual(['plain', 'telegraph', 'trick', 'cluster', 'plain']);
    // The cue is in the TurnEnd of the turn right before the boss's telegraph turn.
    const cue = eventsOf(m, 'bossTelegraph')[0] as Ev<'bossTelegraph'>;
    const nextStart = eventsOf(m, 'phase').find(
      (e) => e.phase === 'turnStart' && e.turn === cue.turn + 1,
    );
    expect(nextStart?.ant).toBe(2);
  });

  it('the trick sets the wind exactly as telegraphed, the gauge shows it a turn ahead, and it lasts its rounds', () => {
    const m = new Match(bossConfig('boss.biome1'));
    const gauges: {
      turn: number;
      level: number;
      next: number | undefined;
      ax: number;
      on: boolean;
    }[] = [];
    const record = (mm: Match) => {
      const g = mm.world.wind.gauge(mm.tick);
      gauges.push({
        turn: mm.turns.turn,
        level: g.level,
        next: g.next,
        ax: mm.world.wind.accel(300, 300, mm.tick).x,
        on: mm.boss?.active != null,
      });
    };
    play(m, 1, record);
    // Play on so the trick's rounds run out.
    for (let i = 0; i < 4000; i++) {
      m.step();
      record(m);
    }
    const cue = eventsOf(m, 'bossTelegraph')[0] as Ev<'bossTelegraph'>;
    const trick = eventsOf(m, 'bossTrick')[0] as Ev<'bossTrick'>;
    // Leaf gust: 3 levels away from the boss (she stands on the right, so it blows left).
    expect(cue.level).toBe(-3);
    const on = gauges.filter((g) => g.turn === trick.turn || g.turn === trick.turn + 1);
    for (const g of on) {
      expect(g.level).toBe(-3);
      expect(g.ax).toBe(-3 * WIND_K);
    }
    // Exact telegraph: the turn before the trick shows it as `next`.
    const before = gauges.filter((g) => g.turn === trick.turn - 1);
    expect(before.at(-1)?.next).toBe(-3);
    // 1 round = the trick turn and the next one; then the level's wind blows again.
    expect(on.every((g) => g.on)).toBe(true);
    const after = gauges.filter((g) => g.turn === trick.turn + 2);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((g) => !g.on)).toBe(true);
    // Before the trick, the level's own wind blew (no override).
    expect(gauges.filter((g) => g.turn < trick.turn).every((g) => !g.on)).toBe(true);
  });

  it('the cluster turn arms the cluster: the boss FIRE launches a 5-pellet pod of 8-damage pellets', () => {
    const m = new Match(bossConfig('boss.biome1', { escorts: 0 }));
    let fired = false;
    for (let n = 0; n < 60000 && !fired; n++) {
      if (m.phase === 'aim' && m.boss?.current === 'cluster' && m.turns.ant === 2) {
        expect(m.world.cluster).toEqual({ ant: 2, spec: m.boss.def.cluster });
        m.push({ kind: 'fire', weapon: 'seed', angleDeci: 600, powerMille: 600 });
        fired = true;
      } else if (m.phase === 'aim' && m.turns.ant !== 2) {
        // Not armed for anyone else.
        expect(m.world.cluster ?? null).toBeNull();
      }
      m.step();
    }
    expect(fired).toBe(true);
    while (m.shot === null) m.step();
    const shot = m.shot as NonNullable<Match['shot']>;
    expect(shot.weapon).toBe('pollen');
    const pod = shot.bodies[0];
    expect(pod?.kind).toBe('pollen');
    expect(pod && 'cl' in pod ? pod.cl : null).toEqual(clusterFor(1, 'seed'));
    while (m.shot !== null) m.step();
    const done = m.shots.at(-1) as NonNullable<Match['shot']>;
    expect(done.events.filter((e) => e.kind === 'burst')).toHaveLength(1);
    const blasts = done.events.filter((e) => e.kind === 'blast');
    expect(blasts).toHaveLength(5);
    for (const b of blasts)
      if (b.kind === 'blast') expect([b.blast.base, b.blast.r]).toEqual([8, 20]);
  });

  it('Foreman Chip flips the wind blowing at the cue (3 the other way)', () => {
    const away = -1;
    const flip = (bossDef('boss.biome2') as NonNullable<ReturnType<typeof bossDef>>).phases[0];
    const t = flip?.trick as NonNullable<typeof flip>['trick'];
    expect(trickValue(t, away, 2).level).toBe(-3);
    expect(trickValue(t, away, -4).level).toBe(3);
    // Calm at the cue: it blows away from the boss.
    expect(trickValue(t, away, 0).level).toBe(-3);
    expect(trickValue(t, 1, 0).level).toBe(3);
  });

  it("Captain S'more doubles the updraft for the trick, and the horizontal wind is untouched", () => {
    const column = new ColumnWind({ x: 480, halfWidth: 70, strength: 500, dir: -1 });
    const level = new LevelWind({ maxAbs: 1, maxStep: 1, everyNTurns: 1 });
    const m = new Match(bossConfig('boss.biome3', { wind: new CompositeWind([level, column]) }));
    const seen: { ay: number; ax: number; active: boolean }[] = [];
    play(m, 1);
    for (let i = 0; i < 3; i++) {
      const a = m.world.wind.accel(480, 300, m.tick);
      seen.push({ ay: a.y, ax: a.x, active: m.boss?.active !== null });
      m.step();
    }
    const cue = eventsOf(m, 'bossTelegraph')[0] as Ev<'bossTelegraph'>;
    expect([cue.level, cue.mul]).toEqual([null, 2]);
    expect(seen[0]?.active).toBe(true);
    expect(seen[0]?.ay).toBe(-1000);
    expect(seen[0]?.ax).toBe(level.current * WIND_K);
  });

  it('Rancher Rosa ties the weather vane: the swirl stands still, no up or down, told a turn ahead', () => {
    const m = new Match(
      bossConfig('boss.biome5', { wind: new SwirlWind({ magnitude: 3, start: 1 }) }),
    );
    const rows: { turn: number; g: WindGauge; a: { x: number; y: number }; on: boolean }[] = [];
    const record = (mm: Match) =>
      rows.push({
        turn: mm.turns.turn,
        g: mm.world.wind.gauge(mm.tick),
        a: mm.world.wind.accel(480, 300, mm.tick),
        on: mm.boss?.active != null,
      });
    play(m, 1, record);
    for (let i = 0; i < 600; i++) {
      m.step();
      record(m);
    }
    const trick = eventsOf(m, 'bossTrick')[0] as Ev<'bossTrick'>;
    const on = rows.filter((r) => r.on);
    expect(on.length).toBeGreaterThan(60);
    for (const r of on) {
      expect([r.g.level, r.g.vertical]).toEqual([-4, 0]);
      expect(r.a).toEqual({ x: -4 * WIND_K, y: 0 });
    }
    const before = rows.filter((r) => r.turn === trick.turn - 1).at(-1);
    expect([before?.g.next, before?.g.nextVertical]).toEqual([-4, 0]);
    // The swirl itself blew up or down on other turns.
    expect(rows.some((r) => !r.on && r.g.vertical !== 0 && r.a.y !== 0)).toBe(true);
  });

  it('a trick that holds the wind level holds a gust turn too: no "Gust" chip under the vane (OVR-052)', () => {
    // A bell that rings every turn, under Rosa's vane.
    const gusty = () =>
      new CompositeWind([
        new LevelWind({ maxAbs: 0, maxStep: 0, everyNTurns: 1 }),
        new GustWind(100, 2),
      ]);
    const m = new Match(bossConfig('boss.biome5', { wind: gusty() }));
    const rows: { turn: number; g: WindGauge; on: boolean }[] = [];
    const record = (mm: Match) =>
      rows.push({
        turn: mm.turns.turn,
        g: mm.world.wind.gauge(mm.tick),
        on: mm.boss?.active != null,
      });
    play(m, 1, record);
    for (let i = 0; i < 600; i++) {
      m.step();
      record(m);
    }
    const trick = eventsOf(m, 'bossTrick')[0] as Ev<'bossTrick'>;
    expect(rows.some((r) => !r.on && r.g.gust && r.g.nextGust)).toBe(true);
    for (const r of rows.filter((x) => x.on)) expect(r.g.gust).toBe(false);
    expect(rows.filter((r) => r.turn === trick.turn - 1).at(-1)?.g.nextGust).toBe(false);
  });

  /** The level that blows each turn of the first trick, and what the turn before announced. */
  const trickTurns = (id: BossId) => {
    const m = new Match(
      bossConfig(id, { wind: new LevelWind({ maxAbs: 0, maxStep: 0, everyNTurns: 1 }) }),
    );
    const rows: { level: number; next: number | undefined; accel: number; seen: number | null }[] =
      [];
    let turn = -1;
    while (m.boss?.current !== 'cluster' && !m.over) {
      m.step();
      if (m.turns.turn === turn || m.phase !== 'aim') continue;
      turn = m.turns.turn;
      const g = m.world.wind.gauge(m.tick);
      rows.push({
        level: g.level,
        next: g.next,
        accel: m.world.wind.accel(480, 200, m.tick).x,
        seen: bossView(m.boss as NonNullable<Match['boss']>).active?.level ?? null,
      });
    }
    return { m, rows };
  };

  it("the Duke of Crumbs' flag blows 4 away for a round, then 3 back for a round, told exactly", () => {
    const { m, rows } = trickTurns('boss.biome6');
    // The boss stands on the right: away from it is −.
    expect(rows.map((r) => r.level).filter((v) => v !== 0)).toEqual([-4, -4, 3, 3]);
    for (const [i, r] of rows.entries()) {
      expect(r.accel).toBe(r.level * WIND_K);
      expect(r.seen ?? 0).toBe(r.level);
      if (i > 0) expect(rows[i - 1]?.next, `turn ${i}`).toBe(r.level);
    }
    // The cue says both gusts, for the banner.
    const cue = eventsOf(m, 'bossTelegraph')[0];
    expect([cue?.level, cue?.backLevel]).toEqual([-4, 3]);
  });

  it('a Duke left alone blows one gust only, and the banner and the chip say so', () => {
    const run = (escorts: number) => {
      const m = new Match(
        bossConfig('boss.biome6', {
          escorts,
          wind: new LevelWind({ maxAbs: 0, maxStep: 0, everyNTurns: 1 }),
        }),
      );
      const blew = new Set<number>();
      const told = new Set<number | null>();
      const chip = new Set<number | null>();
      while (m.boss?.current !== 'cluster' && !m.over) {
        m.step();
        const v = bossView(m.boss as NonNullable<Match['boss']>);
        if (v.next) told.add(v.next.backLevel);
        if (v.active) chip.add(v.active.backLevel);
        if (m.phase === 'aim') blew.add(m.world.wind.gauge(m.tick).level);
      }
      return { blew: [...blew], told: [...told], chip: [...chip] };
    };
    expect(run(2)).toEqual({ blew: [0, -4, 3], told: [3], chip: [3, null] });
    expect(run(0)).toEqual({ blew: [0, -4], told: [null], chip: [null] });
  });

  it('Lady Latch props the door: 3 away for three whole rounds', () => {
    const { m, rows } = trickTurns('boss.biome7');
    expect(rows.map((r) => r.level).filter((v) => v !== 0)).toEqual(Array(6).fill(-3));
    for (const [i, r] of rows.entries())
      if (i > 0) expect(rows[i - 1]?.next, `turn ${i}`).toBe(r.level);
    expect(eventsOf(m, 'bossTelegraph')[0]?.backLevel).toBeNull();
  });

  it('peas bounce once at half the speed, then pop; gravel pops on the first hit (DR-037)', () => {
    const shoot = (id: BossId) => {
      const m = new Match(bossConfig(id, { escorts: 0 }));
      while (!(m.phase === 'aim' && m.boss?.current === 'cluster')) m.step();
      m.push({ kind: 'fire', weapon: 'seed', angleDeci: 600, powerMille: 500 });
      while (m.shot === null) m.step();
      const vy: number[] = [];
      let last = Number.NaN;
      let hash = 0;
      while (m.shot !== null) {
        const b = m.shot.bodies.find((x) => x.kind === 'puff') as
          | { p: { vy: number }; bounced?: boolean }
          | undefined;
        if (b?.bounced && Number.isNaN(vy[1] ?? Number.NaN)) {
          vy.push(last, b.p.vy);
          // The bounce is sim state: it is in the replay hash.
          const h = m.stateHash();
          b.bounced = false;
          hash = h === m.stateHash() ? 0 : 1;
          b.bounced = true;
        }
        if (b) last = b.p.vy;
        m.step();
      }
      const ev = (m.shots.at(-1) as NonNullable<Match['shot']>).events;
      return {
        r: [...new Set(ev.flatMap((e) => (e.kind === 'blast' ? [e.blast.r] : [])))],
        bounces: ev.filter((e) => e.kind === 'bounce').length,
        blasts: ev.filter((e) => e.kind === 'blast').length,
        vy,
        hash,
      };
    };
    const pea = shoot('boss.biome5');
    expect(pea.blasts).toBe(6);
    expect(pea.bounces).toBeGreaterThan(0);
    expect(pea.bounces).toBeLessThanOrEqual(6);
    // Flat ground: half of the falling speed comes back up.
    expect((pea.vy[1] as number) / (pea.vy[0] as number)).toBeCloseTo(-0.5, 1);
    expect(pea.hash).toBe(1);
    const button = shoot('boss.biome7');
    expect(button.blasts).toBe(7);
    expect((button.vy[1] as number) / (button.vy[0] as number)).toBeCloseTo(-0.6, 1);
    const sesame = shoot('boss.biome6');
    expect([sesame.blasts, sesame.bounces, sesame.r]).toEqual([8, 0, [14]]);
    expect(button.r).toEqual([20]);
    const gravel = shoot('boss.biome4');
    expect([gravel.blasts, gravel.bounces]).toEqual([6, 0]);
  });

  it('a pea that lands on a slope bounces away from the slope, not straight up (DR-037)', () => {
    const terrain = flatGrid('floor');
    // A roof-shaped hill, 0.4 px up per px, between the two sides.
    for (let x = 260; x < 740; x++) {
      const up = Math.round(0.4 * Math.min(x - 260, 740 - x));
      terrain.fillRect(x, GROUND_Y - up, 1, up, Material.SOIL);
    }
    const m = new Match({ ...bossConfig('boss.biome5', { escorts: 0 }), terrain });
    while (!(m.phase === 'aim' && m.boss?.current === 'cluster')) m.step();
    m.push({ kind: 'fire', weapon: 'seed', angleDeci: 600, powerMille: 500 });
    while (m.shot === null) m.step();
    const turned: number[] = [];
    let last: number[] = [];
    while (m.shot !== null) {
      const puffs = m.shot.bodies.filter((x) => x.kind === 'puff') as unknown as {
        p: { vx: number };
        bounced?: boolean;
      }[];
      const now = m.shot.events.filter((e) => e.kind === 'bounce').length;
      if (now > turned.length && puffs.length === last.length)
        turned.push(Math.max(...puffs.map((b, i) => Math.abs(b.p.vx - (last[i] as number)))));
      last = puffs.map((b) => b.p.vx);
      m.step();
    }
    expect(turned.length).toBeGreaterThan(0);
    expect(Math.max(...turned)).toBeGreaterThan(40);
  });

  it('a boss knocked out with a trick cued takes the warning with it (no stale Next chip)', () => {
    const m = new Match(bossConfig('boss.biome1'));
    const fight = m.boss as NonNullable<Match['boss']>;
    while (!fight.pending) m.step();
    expect(bossView(fight).next).toMatchObject({ name: 'leafGust', level: -3 });
    const boss = m.ants[fight.ant] as NonNullable<Match['ants'][number]>;
    boss.hp = 0;
    boss.state = 'ko';
    boss.koBy = 'hp';
    // The escort plays on: no trick ever fires and the warning never comes back.
    const until = m.turns.turn + 8;
    while (!m.over && m.turns.turn < until) {
      expect(bossView(fight).next).toBeNull();
      m.step();
    }
    expect(m.over).toBe(false);
    expect(eventsOf(m, 'bossTrick')).toHaveLength(0);
  });

  it('phase 2 (boss.biome3 at 50% HP): own banner event, escorts back at full HP, 3-step loop, trick +1', () => {
    const m = new Match(bossConfig('boss.biome3'));
    play(m, 1);
    const escort = m.ants[3] as NonNullable<Match['ants'][number]>;
    escort.state = 'ko';
    escort.koBy = 'hp';
    escort.hp = 0;
    escort.y = 900;
    // It went down in a puddle: the lost turn goes with it.
    escort.skipNextTurn = true;
    (m.ants[4] as NonNullable<Match['ants'][number]>).hp = 40;
    (m.ants[2] as NonNullable<Match['ants'][number]>).hp = 180;
    while (eventsOf(m, 'bossPhase').length === 0) m.step();
    const fight = m.boss as NonNullable<Match['boss']>;
    expect(fight.phase).toBe(2);
    expect(fight.loop).toEqual(['telegraph', 'trick', 'cluster']);
    expect(escort.state).not.toBe('ko');
    expect(escort.hp).toBe(100);
    expect(escort.x).toBe(840);
    expect(escort.skipNextTurn).toBe(false);
    expect(m.ants[4]?.hp).toBe(100);
    play(m, 2);
    const cues = eventsOf(m, 'bossTelegraph');
    expect(cues.at(-1)?.mul).toBe(3);
    // The refilled escort counts as knocked out again if it falls (the machine re-armed it).
    const before = m.turns.koCount[1];
    escort.hp = 0;
    escort.state = 'ko';
    m.step();
    expect(m.turns.koCount[1]).toBe((before ?? 0) + 1);
  });
});

describe('boss rules a player relies on (CP2 review)', () => {
  type Fight = NonNullable<Match['boss']>;
  /** Knocks an ant out the way damage does. */
  const ko = (m: Match, i: number) => {
    const a = m.ants[i] as NonNullable<Match['ants'][number]>;
    a.hp = 0;
    a.state = 'ko';
    a.koBy = 'hp';
  };

  for (const [id, escorts] of [
    ['boss.biome1', 1],
    ['boss.biome1', 0],
    ['boss.biome2', 1],
    ['boss.biome2', 0],
    ['boss.biome3', 2],
    ['boss.biome3', 1],
    ['boss.biome3', 0],
    ['boss.biome4', 2],
    ['boss.biome4', 0],
    ['boss.biome5', 2],
    ['boss.biome5', 0],
    ['boss.biome6', 2],
    ['boss.biome6', 0],
    ['boss.biome7', 3],
    ['boss.biome7', 1],
    ['boss.biome7', 0],
  ] as const) {
    it(`${id}, ${escorts} escorts: the chips count the turns that really come`, () => {
      const m = new Match({
        ...bossConfig(id, { escorts }),
        rules: { turnTicks: 30, dewFromRound: 99 },
      });
      const fight = m.boss as Fight;
      const rows: { team: number; inTurns: number | null; left: number | null }[] = [];
      let seen = -1;
      while (eventsOf(m, 'bossTrick').length < 3 && !m.over) {
        m.step();
        if (m.phase !== 'aim' || m.turns.turn === seen) continue;
        seen = m.turns.turn;
        const v = bossView(fight);
        rows.push({
          team: m.turns.team,
          inTurns: v.next?.inTurns ?? null,
          left: v.active?.roundsLeft ?? null,
        });
      }
      expect(rows.some((r) => r.inTurns !== null)).toBe(true);
      expect(rows.some((r) => r.left !== null)).toBe(true);
      rows.forEach((r, i) => {
        if (r.inTurns !== null) {
          const end = rows.findIndex((x, k) => k > i && x.inTurns === null);
          if (end < 0) return;
          const mine = rows.slice(i, end).filter((x) => x.team === 0).length;
          expect(r.inTurns, `cue row ${i}`).toBe(mine);
        }
        if (r.left !== null) {
          const end = rows.findIndex((x, k) => k > i && x.left === null);
          if (end < 0) return;
          expect(r.left, `trick row ${i}`).toBe(Math.ceil((end - i) / 2));
        }
      });
    });
  }

  it('the cluster turn ends the trick, however many rounds it had left (OVR-045)', () => {
    // Foreman Chip alone: 2 rounds of trick, but his cluster turn comes after one.
    const m = new Match(bossConfig('boss.biome2', { escorts: 0 }));
    const fight = m.boss as Fight;
    while (fight.current !== 'trick') m.step();
    expect(fight.active?.turnsLeft).toBe(4);
    while ((fight.current as string) !== 'cluster') m.step();
    expect(fight.active).toBeNull();
  });

  it("the bot's solver simulates the armed cluster, not the Seed it is told to fire", () => {
    const m = new Match(bossConfig('boss.biome1', { escorts: 0 }));
    while (!(m.phase === 'aim' && m.boss?.current === 'cluster')) m.step();
    const sim = simulateOnScratch(
      { world: m.world, shooter: 2, weapon: 'seed', angleDeci: 600, powerMille: 600 },
      m.world.grid.clone(),
    );
    expect(sim.blasts).toHaveLength(5);
  });

  it('a cluster flies with its own gravity and wind factor (DR-037 flavours)', () => {
    const far = (over: Partial<ReturnType<typeof clusterFor>>) => {
      const m = new Match(
        bossConfig('boss.biome1', {
          escorts: 0,
          wind: new LevelWind({ maxAbs: 4, maxStep: 0, everyNTurns: 1, start: -4 }),
        }),
      );
      while (!(m.phase === 'aim' && m.boss?.current === 'cluster')) m.step();
      const spec = { ...clusterFor(1, 'seed'), ...over };
      m.world.cluster = { ant: 2, spec };
      m.push({ kind: 'fire', weapon: 'seed', angleDeci: 600, powerMille: 500 });
      while (m.shot === null) m.step();
      for (let i = 0; i < 20; i++) m.step();
      const p = m.shot.bodies[0]?.p as { x: number; y: number };
      return { x: p.x, y: p.y };
    };
    const base = far({});
    expect(far({ gravityMul: 1.2 }).y).toBeGreaterThan(base.y);
    expect(far({ windFactor: 0 }).x).toBeGreaterThan(base.x);
  });

  it('a phase change while a trick is cued still fires that trick', () => {
    const m = new Match(bossConfig('boss.biome3'));
    const fight = m.boss as Fight;
    while (!fight.pending) m.step();
    const cue = eventsOf(m, 'bossTelegraph')[0] as Ev<'bossTelegraph'>;
    (m.ants[2] as NonNullable<Match['ants'][number]>).hp = 150;
    while (eventsOf(m, 'bossPhase').length === 0) m.step();
    expect(eventsOf(m, 'bossTrick')).toHaveLength(0);
    while (fight.ownTurns < 6 && eventsOf(m, 'bossTrick').length === 0) m.step();
    const trick = eventsOf(m, 'bossTrick')[0];
    expect(trick?.trick).toBe(cue.trick);
    // The cue came before the boss's second own turn; the trick is on the third, not later.
    expect(fight.ownTurns).toBe(3);
  });

  it('Foreman Chip flips the wind that really blows in the match', () => {
    for (const start of [2, -2]) {
      const wind = new LevelWind({ maxAbs: 2, maxStep: 0, everyNTurns: 1, start });
      const m = new Match(bossConfig('boss.biome2', { wind }));
      while (eventsOf(m, 'bossTelegraph').length === 0) m.step();
      expect(eventsOf(m, 'bossTelegraph')[0]?.level).toBe(start > 0 ? -3 : 3);
    }
  });

  it('a knocked-out boss never changes phase and never brings its escorts back', () => {
    const m = new Match(bossConfig('boss.biome3'));
    while (m.phase !== 'aim') m.step();
    ko(m, 2);
    ko(m, 3);
    const until = m.turns.turn + 6;
    while (!m.over && m.turns.turn < until) m.step();
    expect(eventsOf(m, 'bossPhase')).toHaveLength(0);
    expect(m.ants[3]?.state).toBe('ko');
  });

  it('the cued trick and its turns left are in the replay hash', () => {
    const m = new Match(bossConfig('boss.biome2'));
    const fight = m.boss as Fight;
    while (!fight.pending) m.step();
    const cued = m.stateHash();
    const p = fight.pending;
    fight.pending = null;
    expect(m.stateHash()).not.toBe(cued);
    fight.pending = p;
    expect(m.stateHash()).toBe(cued);
    while (!fight.active) m.step();
    const blowing = m.stateHash();
    fight.active.turnsLeft -= 1;
    expect(m.stateHash()).not.toBe(blowing);
  });
});

describe('boss state is sim state (DR-011, DR-047)', () => {
  it('two matches that differ only in the boss loop hash differently', () => {
    const a = new Match(bossConfig('boss.biome1'));
    const b = new Match(bossConfig('boss.biome1'));
    expect(a.stateHash()).toBe(b.stateHash());
    (b.boss as NonNullable<Match['boss']>).step = 2;
    expect(a.stateHash()).not.toBe(b.stateHash());
  });
});

describe('boss table (DR-053, DR-037, PLAN §7)', () => {
  it('holds bosses 1–7 with the docs numbers', () => {
    const rows = BOSS_IDS.map((id) => {
      const d = bossDef(id) as NonNullable<ReturnType<typeof bossDef>>;
      return [
        d.hp,
        d.phases.length,
        d.escorts,
        d.phases[0]?.trick.strength,
        d.phases[0]?.trick.rounds,
      ];
    });
    expect(rows).toEqual([
      [300, 1, 1, 3, 1],
      [330, 1, 1, 3, 2],
      [360, 2, 2, 2, 2],
      [390, 2, 2, 5, 1],
      [420, 2, 2, 4, 2],
      [450, 2, 2, 4, 2],
      [480, 2, 3, 3, 3],
    ]);
    expect(BOSS_IDS.map((id) => bossDef(id)?.level)).toEqual([10, 20, 30, 40, 50, 60, 70]);
    expect(bossDef('boss.biome1')?.cluster).toEqual({
      count: 5,
      dmg: 8,
      r: 20,
      windFactor: 0.8,
      speedMul: 0.7,
      gravityMul: 1,
    });
    expect(bossDef('boss.biome2')?.cluster).toMatchObject({ count: 5, dmg: 8, gravityMul: 1 });
    expect(bossDef('boss.biome2')?.cluster.windFactor).toBeCloseTo(0.96, 12);
    expect(bossDef('boss.biome3')?.cluster).toMatchObject({ count: 5, dmg: 9, gravityMul: 0.6 });
    expect(bossDef('boss.biome3')?.phases[1]).toMatchObject({ fromHp: 180, refill: true });
    expect(bossDef('boss.biome4')?.cluster).toEqual({
      count: 6,
      dmg: 9,
      r: 20,
      windFactor: 0.4,
      speedMul: 0.7,
      gravityMul: 1.2,
    });
    expect(bossDef('boss.biome5')?.cluster).toEqual({
      count: 6,
      dmg: 10,
      r: 20,
      windFactor: 0.8,
      speedMul: 0.7,
      gravityMul: 1,
      bounce: 0.5,
    });
    // Sesame: count +2, damage −2, r 14. Button: one bounce at 0.6.
    expect(bossDef('boss.biome6')?.cluster).toEqual({
      count: 8,
      dmg: 8,
      r: 14,
      windFactor: 0.8,
      speedMul: 0.7,
      gravityMul: 1,
    });
    expect(bossDef('boss.biome7')?.cluster).toEqual({
      count: 7,
      dmg: 11,
      r: 20,
      windFactor: 0.8,
      speedMul: 0.7,
      gravityMul: 1,
      bounce: 0.6,
    });
    // The Duke's flag: +4 then −3, and one level more each way in phase 2.
    const flag = bossDef('boss.biome6')?.phases.map((p) => p.trick) ?? [];
    expect(flag.map((k) => trickValue(k, -1, 0)).map((v) => [v.level, v.backLevel])).toEqual([
      [-4, 3],
      [-5, 4],
    ]);
    expect(bossDef('boss.biome7')?.phases[1]?.trick).toMatchObject({ strength: 4, rounds: 3 });
    // Phase 2: Gravel's gust is at DR-032's cap already, Rosa's vane goes to 5.
    expect(bossDef('boss.biome4')?.phases[1]).toMatchObject({ fromHp: 195, refill: true });
    expect(bossDef('boss.biome5')?.phases[1]?.trick.strength).toBe(5);
    const g = bossDef('boss.biome4')?.phases[1]?.trick;
    expect(trickValue(g as NonNullable<typeof g>, -1, 4).level).toBe(-5);
    expect(bossDef('boss.nope')).toBeNull();
  });

  it('DR-037 counts and damage for later bosses: 5, 6, 7, 8 pellets and 8..12 damage', () => {
    expect([1, 4, 7, 10].map((b) => clusterFor(b, 'seed').count)).toEqual([5, 6, 7, 8]);
    expect([1, 3, 5, 7, 9].map((b) => clusterFor(b, 'seed').dmg)).toEqual([8, 9, 10, 11, 12]);
  });

  it('a level boss block is just a table id, with one boss spawn and the row escorts', () => {
    const spawns = [
      { team: 0, x: 100 },
      { team: 1, x: 700, boss: true },
      { team: 1, x: 800 },
    ];
    expect(bossErrors({ id: 'boss.biome2' }, spawns)).toEqual([]);
    expect(bossErrors({ id: 'boss.biome3' }, spawns)).toEqual([
      'spawns: 1 escorts, the boss table says 2',
    ]);
    expect(bossErrors({ id: 'boss.nine' }, spawns)).toEqual([
      'boss.id: boss.nine is not a boss id',
    ]);
    expect(bossErrors({ id: 'boss.biome1', hp: 300 }, spawns)[0]).toMatch(/^boss\.hp/);
    expect(bossErrors(null, spawns)).toEqual([
      'spawns: a boss spawn on a level with no boss block',
    ]);
    expect(bossErrors({ id: 'boss.biome1' }, spawns.slice(0, 1))[0]).toMatch(/one team 1 boss/);
  });
});

describe('Level 10: Big Mama Leafy plays the boss loop, the bot plays her turns', () => {
  const l10 = () => levelDef(10) as NonNullable<ReturnType<typeof levelDef>>;

  it('the L10 match carries boss.biome1 on the marked spawn', () => {
    const m = new Match(campaignMatch(l10(), false));
    const fight = m.boss as NonNullable<Match['boss']>;
    expect(fight.def.id).toBe('boss.biome1');
    expect(fight.ant).toBe(2);
    expect(m.ants[2]?.hp).toBe(300);
    expect(fight.escorts).toEqual([3]);
    expect(bossWeapons(fight, 2)).toEqual(['seed']);
    expect(bossWeapons(fight, 3)).toBeNull();
  });

  it('bots play it out: cue, leaf gust and cluster fire, the boss fires only its plain shot and the cluster, and it replays exactly', () => {
    const hashes = new Map<number, number>();
    const r = runBotMatch({
      config: campaignMatch(l10(), false),
      sides: [{ level: 30 }, { level: 10, boss: true }],
      onStep: (mm) => {
        if (mm.tick % 50 === 0) hashes.set(mm.tick, mm.stateHash());
      },
    });
    const m = r.match;
    expect(r.result).not.toBeNull();
    expect(r.timeouts).toBe(0);
    expect(r.rejects).toBe(0);
    expect(eventsOf(m, 'bossTelegraph').length).toBeGreaterThan(0);
    expect(eventsOf(m, 'bossTelegraph').every((e) => e.level === -3)).toBe(true);
    expect(eventsOf(m, 'bossTrick').length).toBeGreaterThan(0);
    const clusters = eventsOf(m, 'bossCluster').map((e) => e.turn);
    expect(clusters.length).toBeGreaterThan(0);
    // The boss's shots: Seed on plain turns, the cluster pod on cluster turns, nothing else.
    const byBoss = m.shots.filter((s) => s.shooter === 2);
    expect(byBoss.length).toBeGreaterThan(2);
    for (const s of byBoss) expect(['seed', 'pollen']).toContain(s.weapon);
    const pods = byBoss.filter((s) => s.weapon === 'pollen');
    expect(pods.length).toBe(clusters.length);
    // Replay (DR-047): the log on a fresh match gives the same state at every 50th tick
    // (through cues, tricks and clusters) and at the end.
    const again = new Match(campaignMatch(l10(), false));
    let checked = 0;
    for (const [tick, h] of hashes) {
      runLog(again, m.log, tick);
      expect(again.stateHash(), `tick ${tick}`).toBe(h);
      checked++;
    }
    expect(checked).toBeGreaterThan(100);
    runLog(again, m.log, m.tick);
    while (!again.over && again.tick < m.tick) again.step();
    expect(again.stateHash()).toBe(m.stateHash());
    expect(again.boss?.stateNumbers()).toEqual(m.boss?.stateNumbers());
    // A correctness check, not a speed one: ~1.7 s alone, past 5 s on CI beside the bot suites.
  }, 20_000);
});

describe("Level 30: Captain S'more's updraft acts on the level's smoke Column (DR-032, DR-053)", () => {
  /** L30 as the campaign plays it, with short turns: every turn times out, nobody is hurt. */
  function l30(): Match {
    const cfg = campaignMatch(levelDef(30) as NonNullable<ReturnType<typeof levelDef>>, false);
    return new Match({ ...cfg, rules: { ...cfg.rules, turnTicks: 30 } });
  }

  it('the cue puts ×2 in the gauge (nextColumnMul), then the Column pulls twice as hard, and only the Column', () => {
    const m = l30();
    const fight = m.boss as NonNullable<Match['boss']>;
    expect(fight.def.id).toBe('boss.biome3');
    // The level's real wind: a Level field plus the smoke Column at x 560 (500 px/s², up).
    const [col] = fight.wind.columns;
    expect(fight.wind.columns.length).toBe(1);
    expect(col?.spec).toMatchObject({ x: 560, halfWidth: 70, strength: 500, dir: -1 });
    const rows: { mul: number | undefined; next: number | undefined; active: boolean }[] = [];
    const sample: { ay: number; ax: number; base: number; edge: number; edgeBase: number }[] = [];
    play(m, 1, (mm) => {
      const g = mm.world.wind.gauge(mm.tick);
      rows.push({ mul: g.columnMul, next: g.nextColumnMul, active: fight.active !== null });
    });
    const cue = eventsOf(m, 'bossTelegraph')[0] as Ev<'bossTelegraph'>;
    expect([cue.trick, cue.level, cue.mul]).toEqual(['smokeThickens', null, 2]);
    // From the cue to the trick the gauge telegraphs ×2 exactly, and nothing is multiplied yet.
    const cued = rows.slice(rows.findIndex((r) => r.next !== undefined));
    expect(cued.length).toBeGreaterThan(60);
    for (const r of cued.slice(0, -1))
      expect(r).toEqual({ mul: undefined, next: 2, active: false });
    // Trick on: sample the Column's centre and edge against the level's own wind.
    for (let i = 0; i < 3; i++) {
      const a = m.world.wind.accel(560, 300, m.tick);
      const inner = fight.wind.inner.accel(560, 300, m.tick);
      const e = m.world.wind.accel(600, 300, m.tick);
      const eIn = fight.wind.inner.accel(600, 300, m.tick);
      sample.push({ ay: a.y, ax: a.x - inner.x, base: inner.y, edge: e.y, edgeBase: eIn.y });
      m.step();
    }
    expect(fight.active?.mul).toBe(2);
    expect(m.world.wind.gauge(m.tick).columnMul).toBe(2);
    for (const s of sample) {
      expect(s.base).toBe(-500);
      expect(s.ay).toBe(-1000);
      expect(s.ax).toBe(0);
      expect(s.edgeBase).toBeLessThan(0);
      expect(s.edge).toBeCloseTo(2 * s.edgeBase, 9);
    }
    // Outside the Column there is nothing to multiply.
    expect(m.world.wind.accel(200, 300, m.tick).y).toBe(0);
  });

  it('phase 2 cues ×3 on the same Column, and the gauge shows it', () => {
    const m = l30();
    const fight = m.boss as NonNullable<Match['boss']>;
    const boss = m.ants[fight.ant] as NonNullable<Match['ants'][number]>;
    play(m, 1);
    boss.hp = 170;
    while (eventsOf(m, 'bossPhase').length === 0) m.step();
    const nexts = new Set<number | undefined>();
    play(m, 2, (mm) => nexts.add(mm.world.wind.gauge(mm.tick).nextColumnMul));
    expect(eventsOf(m, 'bossTelegraph').at(-1)?.mul).toBe(3);
    expect(nexts.has(3)).toBe(true);
    expect(fight.active?.mul).toBe(3);
    expect(m.world.wind.accel(560, 300, m.tick).y).toBe(-1500);
  });
});
