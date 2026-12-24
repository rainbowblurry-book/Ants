/**
 * The Column zones on screen (src/render/updraft.ts; DR-125, UI.md §4.5): every level whose wind
 * holds a Column shows it, the boss multiplier reaches the view, and a vent shows only while on.
 */
import { describe, expect, it } from 'vitest';
import { BUILT_LEVELS, campaignMatch, levelDef } from '../src/game/campaign.ts';
import { windChips } from '../src/hud/windChips.ts';
import { FlipWind } from '../src/levels/wind.ts';
import { CHEVRON_GAP, chevronShift, columnState } from '../src/render/updraft.ts';
import { Match } from '../src/sim/match.ts';
import { ColumnWind, CompositeWind, LevelWind } from '../src/sim/wind.ts';

const matchOf = (n: number) =>
  new Match(campaignMatch(levelDef(n) as NonNullable<ReturnType<typeof levelDef>>, false));

describe('column zones (DR-125)', () => {
  it('no level pulls a shot up or down without a sign the player can see', () => {
    let withZone = 0;
    let withChip = 0;
    for (let n = 1; n <= BUILT_LEVELS; n++) {
      const m = matchOf(n);
      const { zones } = columnState(m.world.wind, m.tick);
      if (zones.length > 0) withZone++;
      // The Garden's swirl pulls everywhere: the "Up" / "Down" chip says so, each turn.
      const gauge = m.world.wind.gauge(m.tick);
      if (gauge.nextVertical !== undefined) {
        withChip++;
        const chip = windChips(gauge).some((c) => c.kind === 'up' || c.kind === 'down');
        expect(m.world.wind.accel(480, 200, m.tick).y !== 0, `L${n}`).toBe(chip);
        continue;
      }
      for (let x = 0; x < 960; x += 5) {
        const pull = m.world.wind.accel(x, 200, m.tick).y;
        const seen = zones.some((z) => Math.abs(x - z.x) < z.halfWidth);
        expect(pull !== 0, `L${n} x ${x}`).toBe(seen);
      }
    }
    // The Camp, L21–L30.
    expect(withZone).toBe(10);
    // The Village Garden, L41–L50, and Picnic Park's two twist levels (its swirl again).
    expect(withChip).toBe(12);
  });

  it("Captain S'more's trick shows as ×2 while it blows, and ×1 before", () => {
    const cfg = campaignMatch(levelDef(30) as NonNullable<ReturnType<typeof levelDef>>, false);
    const m = new Match({ ...cfg, rules: { ...cfg.rules, turnTicks: 30 } });
    expect(columnState(m.world.wind, m.tick)).toEqual({
      zones: [{ x: 560, halfWidth: 70, dir: -1 }],
      mul: 1,
    });
    while (!m.boss?.active) m.step();
    expect(columnState(m.world.wind, m.tick).mul).toBe(2);
  });

  it('finds a column inside a flipped wind, and hides a vent on its off turns', () => {
    const vent = new ColumnWind({ x: 300, halfWidth: 70, strength: 500, dir: -1, everyNTurns: 3 });
    const wind = new FlipWind(
      new CompositeWind([new LevelWind({ maxAbs: 0, maxStep: 0, everyNTurns: 1 }), vent]),
      4,
    );
    const on = [0, 1, 2, 3].map((turn) => {
      vent.onTurnStart(turn);
      return columnState(wind, 0).zones.length;
    });
    expect(on).toEqual([1, 0, 0, 1]);
  });

  it('the chevrons wrap within one gap and move faster with the multiplier', () => {
    for (const mul of [1, 2, 3])
      for (const ms of [0, 100, 1499, 1500, 98765]) {
        expect(chevronShift(ms, mul)).toBeGreaterThanOrEqual(0);
        expect(chevronShift(ms, mul)).toBeLessThan(CHEVRON_GAP / mul);
      }
    expect(chevronShift(100, 2)).toBeCloseTo(2 * chevronShift(100, 1), 9);
  });
});
