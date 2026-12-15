/**
 * HUD team bar max (DR-128), kit-only Seed Bundle restock (DR-048 J11 with DR-052 / DR-072) and
 * the "Try it" weapon pre-select (DR-142, DR-072).
 */
import { describe, expect, it } from 'vitest';
import { startWeapon, teamMaxHp } from '../src/game/battleStart.ts';
import { campaignMatch, level0Match, levelDef } from '../src/game/campaign.ts';
import { levelMatchConfig } from '../src/levels/match.ts';
import { loadedLevel } from '../src/levels/store.ts';
import { defaultAmmo, Match } from '../src/sim/match.ts';
import { createAnt } from '../src/sim/movement.ts';
import { ANT_CAPSULE } from '../src/sim/physics.ts';
import { applyPickup } from '../src/sim/pickups.ts';
import { eventsOf, runToAim } from '../tools/match-fixture.ts';

const def = (n: number) => {
  const d = levelDef(n);
  if (!d) throw new Error(`no level ${n}`);
  return d;
};

describe('HUD team bar max: the real starting HP of the team (DR-128)', () => {
  it('Preview rivals are 2 × 60, the player 3 × 100', () => {
    const m = new Match(level0Match('preview', false));
    expect(teamMaxHp(m, 0)).toBe(300);
    expect(teamMaxHp(m, 1)).toBe(120);
  });

  it('L10: the 300 HP boss and its 100 HP escort', () => {
    const m = new Match(campaignMatch(def(10), false));
    expect(teamMaxHp(m, 1)).toBe(400);
    expect(teamMaxHp(m, 0)).toBe(200);
  });

  it('it is the starting HP: damage, honey or a resume later do not change it', () => {
    const m = new Match(level0Match('preview', false));
    for (const a of m.ants) a.hp = 10;
    expect(teamMaxHp(m, 1)).toBe(120);
  });
});

describe('Seed Bundle restocks only the level kit (DR-048 J11, DR-052, DR-072)', () => {
  it('with a kit, only kit weapons get ammo; without one (two-player), both', () => {
    const ant = createAnt(0, 0, 100, 400, 1);
    const ammo = { ...defaultAmmo(), dewdrop: 9, pollen: 0 };
    applyPickup('seeds', ant, ammo, ['seed', 'dewdrop']);
    expect([ammo.dewdrop, ammo.pollen]).toEqual([11, 0]);
    applyPickup('seeds', ant, ammo, ['seed', 'dewdrop', 'pollen']);
    expect([ammo.dewdrop, ammo.pollen]).toEqual([13, 1]);
    applyPickup('seeds', ant, ammo);
    expect([ammo.dewdrop, ammo.pollen]).toEqual([15, 2]);
  });

  for (const n of [9, 10]) {
    it(`L${n}: a bundle walked onto gives +2 Dewdrop and no Pollen (Pollen joins at L11)`, () => {
      const cfg = campaignMatch(def(n), false);
      expect(cfg.kit).toEqual(['seed', 'dewdrop']);
      const m = new Match(cfg);
      runToAim(m, 0);
      const a = m.activeAnt;
      if (!a) throw new Error('ant');
      const pool = m.ammo[a.team];
      const before = { dew: pool?.dewdrop, pollen: pool?.pollen };
      m.world.pickups.push({ kind: 'seeds', x: a.x, y: a.y - ANT_CAPSULE.centreUp });
      m.step();
      expect(eventsOf(m, 'pickup').map((e) => e.pickup)).toEqual(['seeds']);
      expect(pool?.dewdrop).toBe((before.dew ?? 0) + 2);
      expect(pool?.pollen).toBe(0);
      expect(before.pollen).toBe(0);
    });
  }
});

describe('"Try it" pre-selects the weapon only if the kit holds it (DR-142, DR-072)', () => {
  it('Pollen is not in the L1 to L10 kits: Seed; Dewdrop on L4: Dewdrop', () => {
    const l9 = new Match(campaignMatch(def(9), false));
    expect(startWeapon(l9, 0, 'pollen')).toBe('seed');
    const l4 = new Match(campaignMatch(def(4), false));
    expect(startWeapon(l4, 0, 'dewdrop')).toBe('dewdrop');
    expect(startWeapon(l4, 0, undefined)).toBe('seed');
  });

  it('ammo alone is not enough: a weapon outside the kit is never pre-selected', () => {
    const cfg = campaignMatch(def(9), false);
    const m = new Match({ ...cfg, ammo: cfg.ammo?.map((a) => ({ ...a, pollen: 3 })) });
    expect(m.ammo[0]?.pollen).toBe(3);
    expect(startWeapon(m, 0, 'pollen')).toBe('seed');
  });

  it('a kit with Pollen (the L11 kit, here on a copy of L10) pre-selects it', () => {
    const l10 = loadedLevel(def(10).key);
    if (!l10) throw new Error('L10');
    const file = {
      ...l10.file,
      kit: [...l10.file.kit, 'pollen' as const],
      ammo: { ...l10.file.ammo, pollen: 3 },
    };
    const m = new Match(
      levelMatchConfig({ ...l10, file }, { levelId: 'x', seed: 1, relaxed: false }),
    );
    expect(startWeapon(m, 0, 'pollen')).toBe('pollen');
    // In the kit but used up: Seed.
    const pool = m.ammo[0];
    if (pool) pool.pollen = 0;
    expect(startWeapon(m, 0, 'pollen')).toBe('seed');
  });
});
