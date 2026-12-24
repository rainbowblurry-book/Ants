/**
 * What the player sees of a wind that is more than one level (DR-125, OVR-052): the "Gust", "Gust
 * next", "Up" and "Down" chips, the gauge's angle, and the Garden's sunflowers a turn ahead.
 */
import { describe, expect, it } from 'vitest';
import { campaignMatch, levelDef } from '../src/game/campaign.ts';
import { signedLevel, windAngle, windChips } from '../src/hud/windChips.ts';
import { KITE_Y, kiteSpot, kiteState } from '../src/render/kite.ts';
import { DOOR_LOW, DOOR_TOP, DOOR_W, doorSpot, doorState } from '../src/render/screenDoor.ts';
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
    // "Gust next" says how hard and to which side: a kite or a door gust can blow either way.
    expect(windChips({ ...g, nextGust: true, next: -4 })).toEqual([
      { kind: 'gustNext', level: -4 },
    ]);
    expect([-4, 0, 5].map(signedLevel)).toEqual(['−4', '0', '+5']);
    expect(windChips({ ...g, gust: true, nextGust: false })).toEqual([{ kind: 'gust' }]);
    expect(windChips({ ...g, gust: true, nextGust: true, next: 5 })).toEqual([
      { kind: 'gust' },
      { kind: 'gustNext', level: 5 },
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

  it('a gust turn is always the one the turn before announced (Trail, Picnic Park, Porch)', () => {
    const all = [31, 34, 37, 51, 54, 57, 58, 61, 64, 67]
      .map((n) => gauges(n, 14))
      .flatMap((g) => g.slice(1).map((x, i) => [g[i]?.nextGust, x.gust]));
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

describe('the kite and the screen door (DR-032)', () => {
  const side = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);

  it('the kite tugs only the turn before a gust, to the side it will blow', () => {
    let tugs = 0;
    for (const n of [51, 53, 55, 57, 60]) {
      const g = gauges(n, 16);
      for (const [i, now] of g.slice(1).entries()) {
        const k = kiteState(g[i] as (typeof g)[number]);
        expect(k.blow).toBe(g[i]?.level);
        expect(k.tug, `L${n} turn ${i}`).toBe(now.gust ? side(now.level) : 0);
        if (k.tug !== 0) tugs++;
      }
    }
    expect(tugs).toBeGreaterThan(5);
  });

  it('the door is shut in a calm, ajar the turn before a wind, open while it blows, on its side', () => {
    const seen = new Set<string>();
    for (const n of [61, 63, 66, 69]) {
      const g = gauges(n, 16);
      for (const [i, now] of g.slice(1).entries()) {
        const d = doorState(g[i] as (typeof g)[number], null);
        expect(d.open).toBe(side(g[i]?.level as number));
        expect(d.ajar).toBe(d.open === 0 ? side(now.level) : 0);
        seen.add(d.open ? 'open' : d.ajar ? 'ajar' : 'shut');
      }
    }
    expect([...seen].sort()).toEqual(['ajar', 'open', 'shut']);
    // Lady Latch's cue props it ajar long before the turn it blows.
    const calm = { level: 0, vertical: 0, gust: false, next: 0 };
    expect(doorState(calm, -3)).toEqual({ open: 0, ajar: -1 });
    expect(doorState({ ...calm, level: 3 }, -3)).toEqual({ open: 1, ajar: 0 });
  });

  it('both stand in open air on every level that has them, the door on whole planks', () => {
    for (let n = 51; n <= 70; n++) {
      const g = matchOf(n).world.grid;
      const solid = (x: number, y: number) => g.solidAt(x, y);
      if (n <= 60) {
        const x0 = kiteSpot(solid);
        for (let x = x0 - 19; x <= x0 + 19; x++)
          for (let y = KITE_Y - 24; y <= KITE_Y + 28; y++)
            expect(solid(x, y), `L${n} kite ${x},${y}`).toBe(false);
        // The twist levels' sunflowers do not stand in front of it.
        if (n === 57 || n === 58)
          for (const f of sunflowerSpots(solid)) expect(Math.abs(f - x0)).toBeGreaterThan(55);
      } else {
        const x0 = doorSpot(solid);
        for (let x = x0 - DOOR_W / 2; x <= x0 + DOOR_W / 2; x++) {
          for (let y = DOOR_TOP; y <= 260; y += 2)
            expect(solid(x, y), `L${n} door ${x},${y}`).toBe(false);
          expect(solid(x, DOOR_LOW), `L${n} under the door ${x}`).toBe(true);
        }
      }
    }
  });
});
