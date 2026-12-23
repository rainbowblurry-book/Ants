/**
 * CP1 review fixes in the HUD and Level 0 (pure parts): the tray sized from the level kit (A3),
 * the campaign's scripted Dot moments (A1), the Level 0 keys (B12), the Dot queue's scripted
 * cards and stable view (A1, C7), the sign plate and the Ready card body (B8), the first-Part-1
 * rule of the Ready card (B5), the per-tick trialsDone (C7) and the sneak copy keys (B10).
 */
import { describe, expect, it } from 'vitest';
import { campaignMatch, level0Match, levelDef } from '../src/game/campaign.ts';
import {
  practiceFirst,
  READY_BODY,
  READY_BUTTONS_Y,
  READY_CARD,
  SIGN_PLATE,
  signPlateWidth,
  trialsDone,
  trialsDoneAt,
} from '../src/game/level0.ts';
import { tipFor } from '../src/game/results.ts';
import {
  type CampaignInput,
  campaignPlan,
  hintText,
  isStringKey,
  SEEN,
  suggestedWeapon,
  WIND_TIP,
} from '../src/hud/campaignTips.ts';
import { DotTipQueue, TIP } from '../src/hud/dotTipQueue.ts';
import { hudLayout } from '../src/hud/layout.ts';
import { trayWeapons } from '../src/hud/tray.ts';
import en from '../src/i18n/en.json';
import { actionOf } from '../src/input/keys.ts';
import { levelKey } from '../src/levels/catalog.ts';
import type { LevelFile } from '../src/levels/schema.ts';
import { loadedLevel } from '../src/levels/store.ts';
import { freshSave } from '../src/save/schema.ts';
import { Match } from '../src/sim/match.ts';
import { WEAPON_IDS } from '../src/sim/weapons/types.ts';
import { tokens } from '../src/ui/theme.ts';

const M16 = { top: 16, right: 16, bottom: 16, left: 16 };

const fileOf = (id: number): LevelFile => {
  const f = loadedLevel(levelKey(id))?.file;
  if (!f) throw new Error(`no level ${id}`);
  return f;
};

describe('A3: the tray holds the level kit (DR-072, DR-124)', () => {
  for (const id of [1, 2, 3]) {
    it(`L${id}: Seed only, one slot in a one-row tray`, () => {
      const kit = new Match(campaignMatch(levelDef(id) ?? fail(), false)).kit;
      const tray = trayWeapons(kit);
      expect(tray).toEqual(['seed']);
      const L = hudLayout(M16, 'right', { weapons: tray.length });
      const slot = tokens.component.weaponSlot;
      expect(L.slots).toHaveLength(1);
      expect(L.rects.tray).toMatchObject({ w: slot.size + 16, h: slot.size + 16 });
      expect(L.rects.slot1).toBeUndefined();
    });
  }

  it('L4–L10: Seed and Dewdrop, two slots', () => {
    for (let id = 4; id <= 10; id++) {
      const kit = new Match(campaignMatch(levelDef(id) ?? fail(), false)).kit;
      expect(trayWeapons(kit)).toEqual(['seed', 'dewdrop']);
    }
  });

  it('Practice: the 3-weapon kit, then the 3 Sneak Shot chips once offered (DR-152)', () => {
    const kit = new Match(level0Match('practice', false)).kit;
    expect(trayWeapons(kit)).toEqual(['seed', 'dewdrop', 'pollen']);
    expect(trayWeapons(kit, ['grub', 'roller', 'plop'])).toEqual([...WEAPON_IDS]);
    expect(hudLayout(M16, 'right', { weapons: 3 }).slots).toHaveLength(3);
    expect(hudLayout(M16, 'right', { weapons: 6 }).slots).toHaveLength(6);
  });

  it('a match with no kit (two-player) has every weapon', () => {
    expect(trayWeapons(undefined)).toEqual([...WEAPON_IDS]);
  });
});

describe('A1: the campaign scripted Dot moments', () => {
  const input = (id: number, over: Partial<CampaignInput> = {}): CampaignInput => {
    const f = fileOf(id);
    return {
      level: { id, slot: f.slot, kit: f.kit, hint: f.hint ?? null },
      hintRetry: false,
      resumed: false,
      showTips: true,
      unlocks: [],
      losses: 0,
      relaxed: false,
      ...over,
    };
  };

  it('L1: the tutorial card (the DR-143 wind line) and the gauge highlight; once', () => {
    expect(campaignPlan(input(1))).toMatchObject({
      cards: ['teach'],
      gaugeRing: true,
      weaponCard: null,
      newWeapon: null,
      pulse: null,
    });
    expect(WIND_TIP).toBe('results.tipWind');
    expect(campaignPlan(input(1, { unlocks: [SEEN.teach] }))).toMatchObject({
      cards: [],
      gaugeRing: true,
    });
  });

  it('L2, L3 (teach): the gauge highlight, no card (DR-071); L5 (test): nothing', () => {
    for (const id of [2, 3])
      expect(campaignPlan(input(id))).toMatchObject({ cards: [], gaugeRing: true });
    expect(campaignPlan(input(5))).toMatchObject({
      cards: [],
      gaugeRing: false,
      weaponCard: null,
      newWeapon: null,
    });
  });

  it('L4: the Dewdrop card at the start, its Dot card, and the "New!" tag (DR-142, DR-124)', () => {
    expect(campaignPlan(input(4))).toMatchObject({
      cards: ['dewdrop'],
      weaponCard: 'dewdrop',
      newWeapon: 'dewdrop',
      gaugeRing: false,
    });
    // Seen once: no card again; the tag stays until Dewdrop is first picked.
    const seen = campaignPlan(input(4, { unlocks: [SEEN.card('dewdrop')] }));
    expect(seen).toMatchObject({ cards: [], weaponCard: null, newWeapon: 'dewdrop' });
    const picked = campaignPlan(
      input(4, { unlocks: [SEEN.card('dewdrop'), SEEN.isNew('dewdrop')] }),
    );
    expect(picked.newWeapon).toBeNull();
  });

  it('L14, L24 and L34: the Tunnel Grub, Pill Roller and Mound Plop cards at the start, then "New!" (DR-142)', () => {
    for (const [id, w] of [
      [14, 'grub'],
      [24, 'roller'],
      [34, 'plop'],
    ] as const) {
      expect(campaignPlan(input(id))).toMatchObject({ cards: [w], weaponCard: w, newWeapon: w });
      const seen = campaignPlan(input(id, { unlocks: [SEEN.card(w)] }));
      expect(seen).toMatchObject({ cards: [], weaponCard: null, newWeapon: w });
    }
    // The next levels carry the weapon in the kit, with no card and no tag.
    for (const id of [15, 25, 35])
      expect(campaignPlan(input(id))).toMatchObject({
        cards: [],
        weaponCard: null,
        newWeapon: null,
      });
  });

  it('"Show tips" off: no teach card or highlight; the weapon card (a milestone) stays', () => {
    expect(campaignPlan(input(1, { showTips: false }))).toMatchObject({
      cards: [],
      gaugeRing: false,
    });
    expect(campaignPlan(input(4, { showTips: false }))).toMatchObject({
      cards: [],
      weaponCard: 'dewdrop',
    });
  });

  it('a resumed match scripts nothing', () => {
    for (const id of [1, 4])
      expect(campaignPlan(input(id, { resumed: true }))).toMatchObject({
        cards: [],
        gaugeRing: false,
        weaponCard: null,
      });
  });

  it('hint retry (J41): the hint card and the suggested weapon pulsing, even with tips off', () => {
    const p = campaignPlan(input(4, { hintRetry: true, showTips: false, losses: 3 }));
    expect(p).toMatchObject({ cards: ['hint'], pulse: 'dewdrop', weaponCard: null });
    // No level has a `hint` in the docs: the DR-143 tip of this loss run, as Results picks it.
    expect(p.hintKey).toBe(tipFor({ ownKo: 0, losses: 3 }, false));
    expect(campaignPlan(input(2, { hintRetry: true })).pulse).toBe('seed');
  });

  it('the level hint is a locale key; an unknown key falls back to the DR-143 tip', () => {
    expect(hintText('results.tipShort', 2, false)).toBe('results.tipShort');
    expect(hintText('hint.nope', 2, false)).toBe('results.tipWind');
    expect(hintText(null, 3, true)).toBe(tipFor({ ownKo: 0, losses: 3 }, true));
    expect(isStringKey('_note')).toBe(false);
    expect(suggestedWeapon(['dewdrop', 'seed'])).toBe('dewdrop');
    expect(suggestedWeapon([])).toBe('seed');
  });

  it('no built level carries a hint, tagline or wind hint key yet (the docs give none)', () => {
    for (let id = 1; id <= 50; id++) {
      const f = fileOf(id);
      expect(f.hint ?? null).toBeNull();
    }
  });

  it('every key the cards use exists (no invented copy)', () => {
    for (const k of [
      WIND_TIP,
      'wcard.new',
      'wcard.ribbon',
      'weaponDesc.dewdrop',
      'tip.dewdrop.title',
      'weaponDesc.grub',
      'tip.grub.title',
      'tip.grub.body',
      'weaponDesc.roller',
      'tip.roller.title',
      'tip.roller.body',
      'weaponDesc.plop',
      'tip.plop.title',
      'tip.plop.body',
    ])
      expect(k in en).toBe(true);
  });
});

describe('Dot queue: scripted cards and a stable view', () => {
  it('script() queues cards once each, in order; fire closes the teach and hint cards', () => {
    const q = new DotTipQueue();
    q.script(['teach', 'hint']);
    q.script(['teach']);
    expect(q.update(0)).toEqual({ id: 'teach', mode: 'open' });
    q.input('fire', 100);
    // Firing is what the teach card teaches: it closes at once (no bubble left behind).
    expect(q.view()).toBeNull();
    expect(q.update(100 + TIP.gapMs)).toEqual({ id: 'hint', mode: 'open' });
    q.input('fire', 200);
    expect(q.update(10_000)).toBeNull();
  });

  it('the view object stays the same until the card or its mode changes (C7)', () => {
    const q = new DotTipQueue();
    q.script(['teach']);
    const a = q.update(0);
    expect(q.update(16)).toBe(a);
    expect(q.view()).toBe(a);
    q.input('aim', 20);
    const b = q.view();
    expect(b).not.toBe(a);
    expect(b).toEqual({ id: 'teach', mode: 'bubble' });
  });
});

describe('B12: Level 0 keys', () => {
  it('N is Next and H opens or closes the Dot card, clear of the DR-121 keys', () => {
    expect(actionOf({ key: 'n' })).toBe('level0Next');
    expect(actionOf({ key: 'N' })).toBe('level0Next');
    expect(actionOf({ key: 'h' })).toBe('dotCard');
    expect(actionOf({ key: 'n', ctrlKey: true })).toBeNull();
  });
});

describe('B8: the sign plate and the Ready card body', () => {
  it('the plate is 88x24, widens for a long caption, never past the margin', () => {
    expect(SIGN_PLATE).toMatchObject({ w: 88, h: 24 });
    expect(signPlateWidth(70, 128)).toBe(88);
    expect(signPlateWidth(100, 128)).toBe(100 + 2 * SIGN_PLATE.pad);
    expect(signPlateWidth(200, 128)).toBe(128);
  });

  it('the Ready body sits under Dot and the title, and 3 lines end above the buttons', () => {
    const dotBottom = READY_CARD.y + 24 + 96;
    const titleBottom = READY_CARD.y + 48 + 44 + 20; // 2 lines of 40, 44 apart
    expect(READY_BODY.y).toBeGreaterThanOrEqual(Math.max(dotBottom, titleBottom));
    const line = tokens.type.body.size * tokens.type.body.lineHeight;
    expect(READY_BODY.y + 3 * line).toBeLessThanOrEqual(READY_BUTTONS_Y);
    expect(READY_BODY.y + READY_BODY.h).toBeLessThanOrEqual(READY_BUTTONS_Y);
    // The full card width (less 24 each side), not the 408 beside Dot that wrapped to 4 lines.
    expect(READY_BODY.w).toBe(READY_CARD.w - 48);
  });
});

describe('B5: the first Part 1', () => {
  it('only a save with no Part 1 and no campaign progress is a first time', () => {
    const s = freshSave();
    expect(practiceFirst(s)).toBe(true);
    s.level0.p1Done = true;
    expect(practiceFirst(s)).toBe(false);
    const t = freshSave();
    t.progress['1'] = { done: true, goals: 1, skipped: false, losses: 0 } as never;
    expect(practiceFirst(t)).toBe(false);
  });
});

describe('C7: trialsDone once per tick', () => {
  it('trialsDoneAt keeps its answer within a tick and reads again when the sim steps', () => {
    const m = new Match(level0Match('practice', false));
    const p = loadedLevel(levelKey(0, 'practice'))?.file.practice ?? fail();
    expect(trialsDoneAt(m, p)).toBe(false);
    // Every trial spent "by hand" within the same tick: the cached answer holds.
    const pool = m.ammo[0] as Record<string, number>;
    for (const w of ['grub', 'roller', 'plop']) pool[w] = 0;
    m.turns.turnsTaken[0] = 5;
    expect(trialsDone(m, p)).toBe(true);
    expect(trialsDoneAt(m, p)).toBe(false);
    m.step();
    expect(trialsDoneAt(m, p)).toBe(trialsDone(m, p));
    expect(trialsDoneAt(m, p)).toBe(true);
  });
});

describe('B10: the Sneak Shot copy is in en.json', () => {
  it('the chip ribbon and the chip tab join are keys', () => {
    expect(en['hud.sneakRibbon']).toBe('L{n}');
    expect(en['hud.chipTab']).toBe('{name} · {unlocks}');
  });
});

function fail(): never {
  throw new Error('missing');
}
