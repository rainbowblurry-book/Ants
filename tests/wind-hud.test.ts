/**
 * What the player sees of a wind that is more than one level (DR-125, OVR-052): the "Gust", "Gust
 * next", "Up" and "Down" chips, the gauge's angle, and the Garden's sunflowers a turn ahead.
 */
import { describe, expect, it } from 'vitest';
import { campaignMatch, levelDef } from '../src/game/campaign.ts';
import { windAngle, windChips } from '../src/hud/windChips.ts';
import { HEAD_Y, sunflowerAngle, sunflowerSpots } from '../src/render/sunflower.ts';
import { Match } from '../src/sim/match.ts';

const matchOf = (n: number, turnTicks = 30) => {
  const cfg = campaignMatch(levelDef(n) as NonNullable<ReturnType<typeof levelDef>>, false);
  return new Match({ ...cfg, rules: { ...cfg.rules, turnTicks } });
};

/** Steps a match with nobody firing, and gives the gauge at each new turn. */
function gauges(n: number, turns: number) {
  const m = matchOf(n);
  const out = [{ ...m.world.wind.gauge(m.tick), flower: sunflowerAngle(m.world.wind, m.tick) }];
  let turn = m.turns.turn;
  for (let i = 0; i < 60_000 && out.length < turns; i++) {
    m.step();
    if (m.turns.turn === turn) continue;
    turn = m.turns.turn;
    out.push({ ...m.world.wind.gauge(m.tick), flower: sunflowerAngle(m.world.wind, m.tick) });
  }
  return out;
}

describe('wind chips (DR-125)', () => {
  it('a gust turn says "Gust", the turn before says "Gust next"', () => {
    const g = { level: 3, vertical: 0, gust: false };
    expect(windChips(g)).toEqual([]);
    expect(windChips({ ...g, nextGust: true })).toEqual([{ kind: 'gustNext' }]);
    expect(windChips({ ...g, gust: true, nextGust: false })).toEqual([{ kind: 'gust' }]);
    expect(windChips({ ...g, gust: true, nextGust: true })).toEqual([
      { kind: 'gust' },
      { kind: 'gustNext' },
    ]);
  });

  it('the vertical part is "Up" or "Down" with its size', () => {
    expect(windChips({ level: 0, vertical: 3, gust: false })).toEqual([{ kind: 'up', level: 3 }]);
    expect(windChips({ level: 2, vertical: -2, gust: false })).toEqual([
      { kind: 'down', level: 2 },
    ]);
  });

  it('the gauge points where the wind blows on screen, and only no wind at all is calm', () => {
    expect(windAngle(0, 0)).toBeNull();
    expect(windAngle(3, 0)).toBeCloseTo(0);
    expect(Math.abs(windAngle(-3, 0) as number)).toBeCloseTo(180);
    expect(windAngle(0, 3)).toBeCloseTo(-90); // up on screen
    expect(windAngle(0, -3)).toBeCloseTo(90);
    expect(windAngle(2, 2)).toBeCloseTo(-45);
  });

  it('The Trail: a gust turn is always the one the turn before announced', () => {
    const all = Array.from({ length: 8 }, (_, k) => gauges(31 + k, 14)).flatMap((g) =>
      g.slice(1).map((x, i) => [g[i]?.nextGust, x.gust]),
    );
    for (const [told, blew] of all) expect(blew).toBe(told);
    expect(all.some(([, blew]) => blew)).toBe(true);
    expect(all.some(([, blew]) => !blew)).toBe(true);
  });
});

describe('the sunflowers (DR-032)', () => {
  it('only the Garden has them', () => {
    for (const n of [1, 15, 25, 35]) {
      const m = matchOf(n);
      expect(sunflowerAngle(m.world.wind, m.tick), `L${n}`).toBeNull();
    }
  });

  it('the heads stand clear of the ground and of every starting ant, on every Garden level', () => {
    for (let n = 41; n <= 50; n++) {
      const m = matchOf(n);
      const spots = sunflowerSpots((x, y) => m.world.grid.solidAt(x, y));
      expect(spots).toHaveLength(2);
      expect((spots[1] as number) - (spots[0] as number)).toBeGreaterThan(130);
      for (const x0 of spots) {
        // The face (17 px, 6 off centre) is in the open, below the HUD's chip row.
        for (let x = x0 - 23; x <= x0 + 23; x += 1)
          for (let y = HEAD_Y - 23; y <= HEAD_Y + 20; y += 1)
            expect(m.world.grid.solidAt(x, y), `L${n} ${x},${y}`).toBe(false);
        for (const a of m.ants) {
          const apart = Math.abs(a.x - x0) > 40 || a.y - 48 > HEAD_Y + 26;
          expect(apart, `L${n} ant ${a.x},${a.y} flower ${x0}`).toBe(true);
        }
      }
    }
  });

  it('they look where the wind blows on the next turn', () => {
    const g = gauges(41, 10);
    expect(g.length).toBe(10);
    for (const [i, now] of g.slice(1).entries())
      expect(g[i]?.flower).toBeCloseTo(windAngle(now.level, now.vertical) as number, 6);
    expect(new Set(g.map((x) => Math.round(x.flower as number))).size).toBe(8);
  });

  it("while Rosa's vane is told or holds, they still look at the next wind", () => {
    const g = gauges(50, 24);
    let held = 0;
    for (const [i, now] of g.slice(1).entries()) {
      expect(g[i]?.flower).toBeCloseTo(windAngle(now.level, now.vertical) as number, 6);
      if (now.vertical === 0 && Math.abs(now.level) >= 4) held++;
    }
    expect(held).toBeGreaterThan(0);
  });
});
