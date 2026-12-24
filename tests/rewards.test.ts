/**
 * Rewards of Level 0 and L1 to L30 (DR-070, DR-071, DR-141, DR-142, DR-160 to DR-164, J42, J43),
 * the Comic data of Biomes 1 to 3 (DR-110 to DR-112, STORY.md) and the wardrobe rules. Pure, no Phaser.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { levelDef } from '../src/game/campaign.ts';
import {
  comicDef,
  comicFor,
  markComicSeen,
  needsComic,
  revealMs,
  stepPanel,
} from '../src/game/comic.ts';
import { settleCampaign } from '../src/game/matchEnd.ts';
import { campaignResult } from '../src/game/results.ts';
import {
  ALBUM_PAGES,
  ALBUM_SLOTS,
  ALBUM_TOTAL,
  albumCount,
  albumPages,
  applyGrants,
  autoEquip,
  DANCE_ROWS,
  DANCES,
  danceRowBand,
  earnedSlots,
  equipDance,
  equipTrinket,
  GOLD_EXTRA_MS,
  type Grant,
  goldId,
  grantFor,
  grantForPreview,
  itemPage,
  LEVEL_REWARDS,
  NICKNAME_COUNT,
  nickId,
  owns,
  ownsGold,
  PAGER_Y,
  pageOf,
  pageOfReward,
  pageSlots,
  popupMs,
  setNickname,
  sourceLevel,
  TRINKET_CELLS,
  TRINKETS,
  wardrobeSlot,
} from '../src/game/rewards.ts';
import { t } from '../src/i18n/index.ts';
import { freshSave, normalise, type SaveV1 } from '../src/save/schema.ts';
import { SaveService } from '../src/save/service.ts';
import { MemoryStore, SaveStore } from '../src/save/store.ts';
import { type HistoryLike, Nav, type NavAction } from '../src/ui/nav.ts';

/** Wins `level` with `acorns` and writes what it earned, as a Results hand-off does. */
function win(save: SaveV1, level: number, acorns: number): Grant[] {
  const g = grantFor(level, acorns, save);
  applyGrants(save, g);
  return g;
}

describe('the reward table (DR-071)', () => {
  it('has exactly the rewards of the DR-071 table, one entry per level 1 to 10', () => {
    const ids = (n: number) => (LEVEL_REWARDS[n] ?? []).map((d) => d.id);
    expect(ids(1)).toEqual(['trinket.leaf-feather']);
    expect(ids(2)).toEqual(['sticker.page.1']);
    expect(ids(3)).toEqual(['nickname.picker']);
    expect(ids(4)).toEqual(['weapon.dewdrop']);
    expect(ids(5)).toEqual(['dance.wiggle']);
    expect(ids(6)).toEqual(['trinket.seed-pin']);
    expect(ids(7)).toEqual(['sticker.page.2']);
    expect(ids(8)).toEqual(['dance.spin']);
    expect(ids(9)).toEqual(['trinket.coconut-charm']);
    expect(ids(10)).toEqual(['weapon.pollen', 'sticker.page.3']);
  });

  it('L11 to L70 follow the DR-071 rhythm, with Grub at L14, Roller at L24, Plop at L34 (DR-142)', () => {
    const ids = (n: number) => (LEVEL_REWARDS[n] ?? []).map((d) => d.id);
    // Biome 2: page on its first level, a dance mid-biome, a trinket on the rest and the boss.
    expect(ids(11)).toEqual(['sticker.page.4']);
    expect(ids(14)).toEqual(['weapon.grub']);
    expect(ids(15)).toEqual(['dance.shuffle']);
    expect(ids(19)).toEqual(['trinket.wood-chip-charm']);
    expect(ids(20)).toEqual(['trinket.bottle-cap-badge']);
    // Biome 3, the same rhythm.
    expect(ids(21)).toEqual(['sticker.page.5']);
    expect(ids(24)).toEqual(['weapon.roller']);
    expect(ids(25)).toEqual(['dance.bounce']);
    expect(ids(29)).toEqual(['trinket.marshmallow-charm']);
    expect(ids(30)).toEqual(['trinket.smore-pin']);
    // Biome 4.
    expect(ids(31)).toEqual(['sticker.page.6']);
    expect(ids(34)).toEqual(['weapon.plop']);
    expect(ids(35)).toEqual(['dance.stomp']);
    expect(ids(39)).toEqual(['trinket.pebble-charm']);
    expect(ids(40)).toEqual(['trinket.bike-bell']);
    // Biome 5: every weapon is unlocked by now.
    expect(ids(41)).toEqual(['sticker.page.7']);
    expect(ids(44)).toEqual([]);
    expect(ids(45)).toEqual(['dance.sway']);
    expect(ids(49)).toEqual(['trinket.carrot-pin']);
    expect(ids(50)).toEqual(['trinket.sunflower-badge']);
    // Biomes 6 and 7.
    expect(ids(51)).toEqual(['sticker.page.8']);
    expect(ids(55)).toEqual(['dance.jiggle']);
    expect(ids(59)).toEqual(['trinket.jelly-charm']);
    expect(ids(60)).toEqual(['trinket.napkin-flag']);
    expect(ids(61)).toEqual(['sticker.page.9']);
    expect(ids(65)).toEqual(['dance.bow']);
    expect(ids(69)).toEqual(['trinket.button-pin']);
    expect(ids(70)).toEqual(['trinket.house-key']);
    for (const n of [12, 13, 16, 17, 18, 22, 23, 26, 27, 28]) expect(ids(n)).toEqual([]);
    expect(Object.keys(LEVEL_REWARDS).length).toBe(37);
  });

  it('never queues more than 2 per clear, in the DR-141 order (weapon, trinket or dance, sticker, nickname)', () => {
    for (const n of Object.keys(LEVEL_REWARDS).map(Number)) {
      const g = grantFor(n, 3, freshSave());
      expect(g.length).toBeGreaterThan(0);
      expect(g.length).toBeLessThanOrEqual(2);
    }
    expect(grantFor(10, 1, freshSave()).map((g) => g.kind)).toEqual(['weapon', 'sticker']);
  });

  it('pop-up lengths are the DR-071 times, +600 ms for gold (DR-141)', () => {
    const plain = grantFor(1, 1, freshSave())[0] as Grant;
    const gold = grantFor(1, 3, freshSave())[0] as Grant;
    expect(popupMs(1, plain)).toBe(1500);
    expect(popupMs(1, gold)).toBe(1500 + GOLD_EXTRA_MS);
    expect([2, 4, 9, 10].map((n) => popupMs(n, plain))).toEqual([1200, 2200, 1800, 2800]);
    // L11 on: the same length as the same kind of reward in Biome 1.
    expect([11, 14, 15, 19, 20].map((n) => popupMs(n, plain))).toEqual([
      1200, 2200, 1500, 1800, 1500,
    ]);
    for (const ids of [
      [21, 24, 25, 29, 30],
      [31, 34, 35, 39, 40],
    ])
      expect(ids.map((n) => popupMs(n, plain))).toEqual([1200, 2200, 1500, 1800, 1500]);
    for (const b of [40, 50, 60])
      expect([1, 5, 9, 10].map((k) => popupMs(b + k, plain))).toEqual([1200, 1500, 1800, 1500]);
  });
});

describe('grantFor: newly earned, never twice (DR-071, DR-070)', () => {
  it('a first win earns the level reward; a loss (0 acorns) earns nothing', () => {
    const s = freshSave();
    expect(grantFor(1, 0, s)).toEqual([]);
    expect(grantFor(1, 1, s)).toEqual([
      { id: 'trinket.leaf-feather', kind: 'trinket', gold: false, fresh: true },
    ]);
    expect(s.unlocks).toEqual([]); // reading never writes
  });

  it('a replay gives nothing new', () => {
    const s = freshSave();
    expect(win(s, 1, 2).length).toBe(1);
    expect(grantFor(1, 2, s)).toEqual([]);
    expect(grantFor(1, 1, s)).toEqual([]);
    win(s, 1, 1);
    expect(s.unlocks).toEqual(['trinket.leaf-feather']); // no duplicate id
  });

  it('granting twice in a row writes each id once', () => {
    const s = freshSave();
    for (let i = 0; i < 3; i++) win(s, 10, 3);
    expect([...s.unlocks].sort()).toEqual(
      ['weapon.pollen', 'sticker.page.3', 'gold.sticker.page.3'].sort(),
    );
  });

  it('applying the same grants twice (a hand-off that runs again) writes each id once', () => {
    const s = freshSave();
    const g = grantFor(10, 3, s);
    applyGrants(s, g);
    applyGrants(s, g);
    expect(s.unlocks.length).toBe(3);
    expect(new Set(s.unlocks).size).toBe(3);
  });

  it('a 3-acorn first clear earns the item and its gold variant together (same id, gold flag)', () => {
    const s = freshSave();
    const g = win(s, 6, 3);
    expect(g).toEqual([{ id: 'trinket.seed-pin', kind: 'trinket', gold: true, fresh: true }]);
    expect(owns(s, 'trinket.seed-pin')).toBe(true);
    expect(ownsGold(s, 'trinket.seed-pin')).toBe(true);
  });

  it('a later 3-acorn clear adds the gold variant only, once (DR-071 "upgrades the same reward")', () => {
    const s = freshSave();
    win(s, 1, 1);
    expect(ownsGold(s, 'trinket.leaf-feather')).toBe(false);
    expect(grantFor(1, 2, s)).toEqual([]);
    const up = win(s, 1, 3);
    expect(up).toEqual([{ id: 'trinket.leaf-feather', kind: 'trinket', gold: true, fresh: false }]);
    expect(s.unlocks).toEqual(['trinket.leaf-feather', 'gold.trinket.leaf-feather']);
    expect(grantFor(1, 3, s)).toEqual([]); // and not again
  });

  it('weapons, dances and nicknames have no gold variant', () => {
    const s = freshSave();
    for (const n of [3, 4, 5]) {
      const g = grantFor(n, 3, s);
      expect(g.every((x) => !x.gold)).toBe(true);
    }
    win(s, 4, 1);
    expect(grantFor(4, 3, s)).toEqual([]);
  });

  it('levels without a reward in the table give nothing', () => {
    expect(grantFor(12, 3, freshSave())).toEqual([]);
    expect(grantFor(0, 3, freshSave())).toEqual([]);
  });

  it('Level 0 Preview: the win gives the Doorknob Pin, the loss gives Brave Scout, once, never a second', () => {
    const w = freshSave();
    expect(grantForPreview(true, w)).toEqual([
      { id: 'trinket.brass-doorknob-pin', kind: 'trinket', gold: false, fresh: true },
    ]);
    const l = freshSave();
    expect(grantForPreview(false, l)).toEqual([
      { id: 'sticker.brave-scout', kind: 'sticker', gold: false, fresh: true },
    ]);
    // A replay (win after a loss, loss after a win, either twice) gives nothing.
    applyGrants(l, grantForPreview(false, l));
    expect(grantForPreview(true, l)).toEqual([]);
    expect(grantForPreview(false, l)).toEqual([]);
    applyGrants(w, grantForPreview(true, w));
    expect(grantForPreview(true, w)).toEqual([]);
    expect(grantForPreview(false, w)).toEqual([]);
  });

  it('an old save (stage 7: levels cleared, no unlocks) earns the rewards on its next win', () => {
    const old = normalise({
      v: 1,
      progress: { '1': { done: true, goals: 7, skipped: false, losses: 0 } },
      comicsSeen: [],
      unlocks: [],
      wardrobe: {},
    });
    expect(grantFor(1, 3, old).map((g) => g.id)).toEqual(['trinket.leaf-feather']);
  });
});

describe('settleCampaign writes the reward with the result (DR-140)', () => {
  const level = (n: number) => levelDef(n) as NonNullable<ReturnType<typeof levelDef>>;

  it('a win saves the grants and equips the first trinket on ant 0; a replay adds nothing', () => {
    const svc = new SaveService(new SaveStore(new MemoryStore()));
    const r = settleCampaign(svc, level(1), { winner: 0, ownKo: 0, ownTurns: 2 });
    expect(r.rewards?.map((g) => g.id)).toEqual(['trinket.leaf-feather']);
    expect(r.rewards?.[0]?.gold).toBe(true); // clean and in par: 3 acorns
    expect(svc.save.unlocks).toEqual(['trinket.leaf-feather', 'gold.trinket.leaf-feather']);
    expect(svc.save.wardrobe['0']?.trinket).toBe('gold.trinket.leaf-feather');
    const again = settleCampaign(svc, level(1), { winner: 0, ownKo: 0, ownTurns: 2 });
    expect(again.rewards).toEqual([]);
    expect(svc.save.unlocks.length).toBe(2);
  });

  it('a loss earns nothing and leaves the unlocks alone', () => {
    const svc = new SaveService(new SaveStore(new MemoryStore()));
    const r = settleCampaign(svc, level(1), { winner: 1, ownKo: 2, ownTurns: 3 });
    expect(r.rewards).toBeUndefined();
    expect(svc.save.unlocks).toEqual([]);
  });

  it('the grant reads the save before this match: campaignResult is unchanged', () => {
    const r = campaignResult(freshSave(), level(1), { winner: 0, ownKo: 0, ownTurns: 2 });
    expect(r.rewards).toBeUndefined();
  });
});

describe('the wardrobe (DR-161, DR-162, DR-163, DR-164)', () => {
  it('equips only what is owned; the same trinket may be on two ants; none removes it', () => {
    const s = freshSave();
    equipTrinket(s, 0, 'trinket.leaf-feather');
    expect(wardrobeSlot(s, 0).trinket).toBeNull(); // not owned
    win(s, 1, 1);
    equipTrinket(s, 0, 'trinket.leaf-feather');
    equipTrinket(s, 1, 'trinket.leaf-feather');
    expect(wardrobeSlot(s, 0).trinket).toBe('trinket.leaf-feather');
    expect(wardrobeSlot(s, 1).trinket).toBe('trinket.leaf-feather');
    equipTrinket(s, 0, null);
    expect(wardrobeSlot(s, 0).trinket).toBeNull();
  });

  it('the gold variant can be worn only once it is earned', () => {
    const s = freshSave();
    win(s, 1, 1);
    equipTrinket(s, 0, goldId('trinket.leaf-feather'));
    expect(wardrobeSlot(s, 0).trinket).toBeNull();
    win(s, 1, 3);
    equipTrinket(s, 0, goldId('trinket.leaf-feather'));
    expect(wardrobeSlot(s, 0).trinket).toBe('gold.trinket.leaf-feather');
  });

  it('dances and nicknames need their unlock; nicknames are the 12 presets only', () => {
    const s = freshSave();
    equipDance(s, 2, 'dance.wiggle');
    expect(wardrobeSlot(s, 2).dance).toBeNull();
    win(s, 5, 1);
    equipDance(s, 2, 'dance.wiggle');
    expect(wardrobeSlot(s, 2).dance).toBe('dance.wiggle');
    setNickname(s, 2, nickId(6));
    expect(wardrobeSlot(s, 2).nickname).toBeNull(); // the picker is the L3 reward
    win(s, 3, 1);
    setNickname(s, 2, nickId(6));
    setNickname(s, 3, 'nick.13');
    setNickname(s, 3, 'Fluffy');
    expect(wardrobeSlot(s, 2).nickname).toBe('nick.06');
    expect(wardrobeSlot(s, 3).nickname).toBeNull();
  });

  it('a new trinket goes on ant 0 only if it wears nothing yet', () => {
    const s = freshSave();
    const g1 = win(s, 1, 1);
    autoEquip(s, g1);
    expect(wardrobeSlot(s, 0).trinket).toBe('trinket.leaf-feather');
    const g2 = win(s, 6, 1);
    autoEquip(s, g2);
    expect(wardrobeSlot(s, 0).trinket).toBe('trinket.leaf-feather'); // unchanged
  });

  it('the 12 nicknames are in en.json, at most 12 characters each, with Peanut for Pip (J43)', () => {
    expect(NICKNAME_COUNT).toBe(12);
    const names = Array.from({ length: 12 }, (_, i) => t(nickId(i + 1) as 'nick.01'));
    expect(names).toEqual([
      'Biscuit',
      'Noodle',
      'Sprout',
      'Pickle',
      'Waffles',
      'Peanut',
      'Bubbles',
      'Zigzag',
      'Mochi',
      'Dumpling',
      'Turbo',
      'Squeak',
    ]);
    for (const n of names) expect(n.length).toBeLessThanOrEqual(12);
  });

  it('every trinket and dance has a name and a source level', () => {
    for (const x of [...TRINKETS, ...DANCES]) {
      expect(t(x.name).length).toBeGreaterThan(0);
      expect(sourceLevel(x.id)).toBe(x.level);
    }
    expect(sourceLevel('nickname.picker')).toBe(3);
    expect(TRINKETS.map((x) => x.level)).toEqual(
      expect.arrayContaining([19, 20, 29, 30, 39, 40, 49, 50, 59, 60, 69, 70]),
    );
    expect(DANCES.map((x) => x.id)).toEqual([
      'dance.wiggle',
      'dance.spin',
      'dance.shuffle',
      'dance.bounce',
      'dance.stomp',
      'dance.sway',
      'dance.jiggle',
      'dance.bow',
    ]);
  });

  it('dance rows and trinket cells fit the item area, with a pager when they need it (OVR-053)', () => {
    expect([0, 1, 2, 3].map((i) => danceRowBand(i, 4))).toEqual([
      { y: 168, h: 72 },
      { y: 248, h: 72 },
      { y: 328, h: 72 },
      { y: 408, h: 72 },
    ]);
    const check = (rows: number, pager: boolean, bottom: number) => {
      const bands = Array.from({ length: rows }, (_, i) => danceRowBand(i, rows, pager));
      for (const [i, b] of bands.entries()) {
        expect(b.h).toBeGreaterThanOrEqual(64); // DR-082 hit size
        expect(b.y).toBeGreaterThanOrEqual(160);
        expect(b.y + b.h).toBeLessThanOrEqual(bottom);
        const next = bands[i + 1];
        if (next) expect(next.y).toBeGreaterThanOrEqual(b.y + b.h + 4);
      }
    };
    check(DANCE_ROWS.whole, false, 496);
    for (let rows = 1; rows <= DANCE_ROWS.paged; rows++) check(rows, true, PAGER_Y - 8);
    expect(PAGER_Y + 64).toBeLessThanOrEqual(500);
  });

  it('a list opens on the page of the equipped item', () => {
    const { whole, paged } = DANCE_ROWS;
    expect([-1, 0, 3].map((i) => pageOf(i, 8, whole, paged))).toEqual([0, 0, 0]);
    expect([4, 7].map((i) => pageOf(i, 8, whole, paged))).toEqual([1, 1]);
    expect(pageOf(4, 5, whole, paged)).toBe(0);
  });

  it('paging shows every item once, and a page out of range is held in range', () => {
    expect(itemPage(5, 3, 5, 4)).toEqual({ from: 0, to: 5, page: 0, pages: 1 });
    expect(itemPage(7, 0, 5, 4)).toEqual({ from: 0, to: 4, page: 0, pages: 2 });
    expect(itemPage(7, 9, 5, 4)).toEqual({ from: 4, to: 7, page: 1, pages: 2 });
    expect(itemPage(7, -1, 5, 4).page).toBe(0);
    for (let count = 1; count <= 40; count++)
      for (const { whole, paged } of [DANCE_ROWS, TRINKET_CELLS]) {
        const { pages } = itemPage(count, 0, whole, paged);
        const seen = Array.from({ length: pages }, (_, p) => itemPage(count, p, whole, paged));
        expect(seen.flatMap((p) => [p.from, p.to])).toEqual(
          seen.flatMap((_, k) => [
            k * paged,
            Math.min(count, pages === 1 ? count : (k + 1) * paged),
          ]),
        );
      }
  });
});

describe('the sticker album (DR-160)', () => {
  it('is 13 pages of 6 slots: Porch bonus, Jungle 1 to 3 (L2, L7, L10), then biomes 2 to 10', () => {
    const pages = albumPages();
    expect(pages.length).toBe(ALBUM_PAGES);
    // Page 0 holds Brave Scout only (OVR-038): the total is what can be earned, 12 x 6 + 1.
    expect(pages.map(pageSlots)).toEqual([1, ...Array(12).fill(ALBUM_SLOTS)]);
    expect(ALBUM_TOTAL).toBe(pages.reduce((n, p) => n + pageSlots(p), 0));
    expect(ALBUM_TOTAL).toBe(73);
    expect(pages[0]).toMatchObject({ index: 0, level: 0, id: null });
    expect(pages.slice(1, 4).map((p) => [p.id, p.level, p.biome])).toEqual([
      ['sticker.page.1', 2, 1],
      ['sticker.page.2', 7, 1],
      ['sticker.page.3', 10, 1],
    ]);
    expect(pages.slice(4).map((p) => p.level)).toEqual([11, 21, 31, 41, 51, 61, 71, 81, 91]);
    expect(pages.slice(4).map((p) => p.biome)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('the page ids are exactly the ones the L2, L7, L10, L11, L21, L31 and L41 rewards grant', () => {
    const rewardPages = [2, 7, 10, 11, 21, 31, 41].map(
      (n) => (LEVEL_REWARDS[n] ?? []).find((d) => d.kind === 'sticker')?.id,
    );
    expect(rewardPages).toEqual(
      albumPages()
        .slice(1, 8)
        .map((p) => p.id),
    );
    expect(pageOfReward('sticker.page.2')).toBe(2);
    expect(pageOfReward('sticker.page.5')).toBe(5);
    expect(pageOfReward('sticker.brave-scout')).toBe(0);
  });

  it('counts earned slots: a page earns 6, Brave Scout earns 1 on Page 0', () => {
    const s = freshSave();
    expect(albumCount(s)).toBe(0);
    win(s, 2, 1);
    expect(albumCount(s)).toBe(6);
    expect(earnedSlots(s, albumPages()[1] as never)).toEqual(Array(6).fill(true));
    expect(earnedSlots(s, albumPages()[2] as never)).toEqual(Array(6).fill(false));
    expect(earnedSlots(s, albumPages()[0] as never)).toEqual([false]);
    applyGrants(s, grantForPreview(false, s));
    expect(albumCount(s)).toBe(7);
    // Page 0 draws (and earns) its one slot only.
    expect(earnedSlots(s, albumPages()[0] as never)).toEqual([true]);
  });

  it('a full album counts exactly ALBUM_TOTAL', () => {
    const s = freshSave();
    for (const p of albumPages()) if (p.id) s.unlocks.push(p.id);
    applyGrants(s, grantForPreview(false, s));
    expect(albumCount(s)).toBe(ALBUM_TOTAL);
  });
});

describe('save compatibility (ants.save.v1)', () => {
  it('a save with rewards survives a store round trip unchanged', () => {
    const svc = new SaveService(new SaveStore(new MemoryStore()));
    svc.update((s) => {
      applyGrants(s, win(freshSave(), 10, 3));
      applyGrants(s, grantFor(3, 1, s));
      setNickname(s, 0, 'nick.01');
      equipTrinket(s, 0, null);
    });
    const copy = svc.store.load().save;
    expect(copy.unlocks).toEqual(svc.save.unlocks);
    expect(copy.wardrobe).toEqual(svc.save.wardrobe);
  });

  it('wardrobe ids of the wrong shape are dropped, right ones kept', () => {
    const s = normalise({
      v: 1,
      wardrobe: {
        '0': { trinket: 'gold.trinket.seed-pin', dance: 'dance.spin', nickname: 'nick.12' },
        '1': { trinket: 'hat', dance: 'wiggle', nickname: 'Fluffy' },
        '2': { trinket: 'trinket.', dance: 'dance.', nickname: 'nick.13' },
      },
    });
    expect(s.wardrobe['0']).toEqual({
      trinket: 'gold.trinket.seed-pin',
      dance: 'dance.spin',
      nickname: 'nick.12',
    });
    expect(s.wardrobe['1']).toEqual({ trinket: null, dance: null, nickname: null });
    expect(s.wardrobe['2']).toEqual({ trinket: null, dance: null, nickname: null });
  });
});

describe('the Comic (DR-110 to DR-112, STORY.md)', () => {
  it('Biomes 1 to 7 have 3 panels each, The Clearing 4; the comic plays before a biome first level only', () => {
    const built = [1, 2, 3, 4, 5, 6, 7];
    expect(built.map((b) => comicDef(b)?.panels.length)).toEqual([3, 4, 3, 3, 3, 3, 3]);
    expect(built.map((b) => comicFor(b * 10 - 9)?.biome)).toEqual(built);
    for (const id of [2, 5, 10, 12, 20, 22, 30, 32, 40, 50, 60, 70])
      expect(comicFor(id)).toBeNull();
    expect(comicFor(71)).toBeNull(); // Biome 8's panels arrive with its levels
    expect(comicFor(0)).toBeNull();
  });

  it('shows once: a seen biome needs no comic, and marking twice keeps one entry', () => {
    const seen: string[] = [];
    expect(needsComic(seen, 1)).toBe(true);
    markComicSeen(seen, 1);
    markComicSeen(seen, 1);
    expect(seen).toEqual(['1']);
    expect(needsComic(seen, 1)).toBe(false);
    expect(needsComic(seen, 2)).toBe(false);
  });

  it('captions and bubbles are the STORY.md text, word for word, in panel order', () => {
    const story = readFileSync(new URL('../docs/STORY.md', import.meta.url), 'utf8');
    for (const [b, count] of [
      [1, 4],
      [2, 6],
      [3, 4],
      [4, 3],
      [5, 3],
      [6, 3],
      [7, 3],
    ] as const) {
      const part = story.slice(
        story.indexOf(`### Biome ${b}`),
        story.indexOf(`### Biome ${b + 1}`),
      );
      const def = comicDef(b);
      expect(def).not.toBeNull();
      const panels = def?.panels ?? [];
      const texts = panels.flatMap((p) => [
        ...(p.caption ? [t(p.caption)] : []),
        ...(p.bubble ? [t(p.bubble.text)] : []),
      ]);
      expect(texts.length).toBe(count);
      // Panel n's text is on STORY's line "n. ...".
      for (const [i, p] of panels.entries()) {
        const line = part.split('\n').find((l) => l.startsWith(`${i + 1}. `)) ?? '';
        if (p.caption) expect(line).toContain(`"${t(p.caption)}"`);
        if (p.bubble) expect(line).toContain(`"${t(p.bubble.text)}"`);
      }
    }
  });

  it('a panel has a caption or a bubble, and at most 2 bubbles; the bubble tip is inside the text-safe area', () => {
    for (const p of [1, 2, 3, 4, 5, 6, 7].flatMap((b) => comicDef(b)?.panels ?? [])) {
      expect(p.caption !== undefined || p.bubble !== undefined).toBe(true);
      expect(p.bubble ? 1 : 0).toBeLessThanOrEqual(2);
      if (p.bubble) {
        expect(p.bubble.tipX).toBeGreaterThanOrEqual(70);
        expect(p.bubble.tipX).toBeLessThanOrEqual(890);
        expect(p.bubble.tipY).toBeGreaterThanOrEqual(58);
        expect(p.bubble.tipY).toBeLessThanOrEqual(280);
      }
    }
  });

  it('the reveal runs at 40 chars/s, capped at 1.6 s per box (DR-110)', () => {
    expect(revealMs(20)).toBe(500);
    expect(revealMs(200)).toBe(1600);
  });

  it('stepping goes forward and back, and past the last panel ends the comic', () => {
    expect(stepPanel(0, 3, 1)).toBe(1);
    expect(stepPanel(2, 3, 1)).toBeNull();
    expect(stepPanel(1, 3, -1)).toBe(0);
    expect(stepPanel(0, 3, -1)).toBe(0);
  });
});

describe('Back closes the reward pop-up first (DR-090)', () => {
  it('a back step closes the "reward" layer, and only the next one runs the Results rule', () => {
    const calls: string[] = [];
    const hist: HistoryLike = { pushState() {}, replaceState() {}, back() {} };
    const nav = new Nav(hist, (a: NavAction) => calls.push(a.kind));
    nav.scene = 'results';
    let settled = false;
    nav.pushLayer('reward', () => {
      settled = true;
    });
    expect(nav.goBack('esc')).toEqual({ kind: 'closeLayer', id: 'reward' });
    expect(settled).toBe(true);
    expect(calls).toEqual([]);
    nav.goBack('esc');
    expect(calls).toEqual(['resultsExit']);
  });

  it('the Album and the Wardrobe go back to the map', () => {
    for (const scene of ['album', 'wardrobe'] as const) {
      const calls: NavAction[] = [];
      const nav = new Nav({ pushState() {}, replaceState() {}, back() {} }, (a) => calls.push(a));
      nav.scene = scene;
      nav.goBack('esc');
      expect(calls).toEqual([{ kind: 'goto', scene: 'levelSelect' }]);
    }
  });
});
