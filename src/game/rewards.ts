/**
 * Rewards of Level 0 and Levels 1 to 70 (DR-071, DR-070, DR-141, DR-142, DR-160 to DR-164,
 * J26, J42, J43). Pure: no Phaser, no clock.
 *
 * Everything earned is a string id in `save.unlocks` (DR-071):
 *   weapon.dewdrop, weapon.pollen,           kit unlocks (DR-142)
 *   weapon.grub, weapon.roller, weapon.plop
 *   trinket.<name>                           cap trinkets (DR-162)
 *   sticker.page.<n>                         a whole album page (DR-160)
 *   sticker.brave-scout                      the Level 0 sticker, on Page 0
 *   dance.wiggle, dance.spin, ...            victory dances (DR-164)
 *   nickname.picker                          the name picker (DR-163), the L3 reward
 * A 3-acorn clear adds `gold.<id>` next to a trinket or a sticker page (the gold-shimmer
 * variant, DR-071, DR-141): the plain id stays, so the reward ids never change.
 *
 * `grantFor` says what a clear newly earns. It never mutates the save and never gives the same
 * thing twice: a replay gives nothing new, and a later 3-acorn clear adds the gold variant only.
 */
import type { SaveV1 } from '../save/schema.ts';

export type RewardKind = 'weapon' | 'trinket' | 'sticker' | 'dance' | 'nickname';

export interface RewardDef {
  id: string;
  kind: RewardKind;
}

export interface Grant {
  id: string;
  kind: RewardKind;
  /** The gold-shimmer variant is earned by this clear (a new gold, or a gold upgrade). */
  gold: boolean;
  /** The plain item is new. False for a pure gold upgrade of something already owned. */
  fresh: boolean;
}

/** Pop-up length per level in ms (DR-071 table); +600 for the gold shimmer (DR-141). */
export const POPUP_MS: Record<number, number> = {
  1: 1500,
  2: 1200,
  3: 1500,
  4: 2200,
  5: 1500,
  6: 1500,
  7: 1200,
  8: 1500,
  9: 1800,
  10: 2800,
  // L11 on (DR-071 rhythm): each length is DR-071's for the same kind of reward (sticker page
  // 1200, weapon 2200, dance 1500, the rest-level trinket 1800 like L9's, a trinket 1500).
  11: 1200,
  14: 2200,
  15: 1500,
  19: 1800,
  20: 1500,
  21: 1200,
  24: 2200,
  25: 1500,
  29: 1800,
  30: 1500,
  31: 1200,
  34: 2200,
  35: 1500,
  39: 1800,
  40: 1500,
  41: 1200,
  45: 1500,
  49: 1800,
  50: 1500,
  51: 1200,
  55: 1500,
  59: 1800,
  60: 1500,
  61: 1200,
  65: 1500,
  69: 1800,
  70: 1500,
};
export const GOLD_EXTRA_MS = 600;

export const NICKNAME_COUNT = 12;
export const nickId = (n: number): string => `nick.${String(n).padStart(2, '0')}`;

/**
 * DR-071's table: the reward(s) of each level. Level 0 is `previewReward`.
 *
 * From L11 (DR-071 rhythm, J26): a biome's sticker page on its first level, a dance on its L5
 * (a nickname is the L3 picker already), a trinket on its rest level (L9) and a big trinket on
 * its boss (L10); the weapon unlocks at L14, L24 and L34 (DR-009, DR-142) add to that. The docs name
 * none of the B2 to B7 trinkets or dances: their names are the builder's (en.json).
 */
export const LEVEL_REWARDS: Readonly<Record<number, readonly RewardDef[]>> = {
  1: [{ id: 'trinket.leaf-feather', kind: 'trinket' }],
  2: [{ id: 'sticker.page.1', kind: 'sticker' }],
  3: [{ id: 'nickname.picker', kind: 'nickname' }],
  4: [{ id: 'weapon.dewdrop', kind: 'weapon' }],
  5: [{ id: 'dance.wiggle', kind: 'dance' }],
  6: [{ id: 'trinket.seed-pin', kind: 'trinket' }],
  7: [{ id: 'sticker.page.2', kind: 'sticker' }],
  8: [{ id: 'dance.spin', kind: 'dance' }],
  9: [{ id: 'trinket.coconut-charm', kind: 'trinket' }],
  10: [
    { id: 'weapon.pollen', kind: 'weapon' },
    { id: 'sticker.page.3', kind: 'sticker' },
  ],
  // Biome 2 · The Clearing (album page 4).
  11: [{ id: 'sticker.page.4', kind: 'sticker' }],
  14: [{ id: 'weapon.grub', kind: 'weapon' }],
  15: [{ id: 'dance.shuffle', kind: 'dance' }],
  19: [{ id: 'trinket.wood-chip-charm', kind: 'trinket' }],
  20: [{ id: 'trinket.bottle-cap-badge', kind: 'trinket' }],
  // Biome 3 · The Camp (album page 5).
  21: [{ id: 'sticker.page.5', kind: 'sticker' }],
  24: [{ id: 'weapon.roller', kind: 'weapon' }],
  25: [{ id: 'dance.bounce', kind: 'dance' }],
  29: [{ id: 'trinket.marshmallow-charm', kind: 'trinket' }],
  30: [{ id: 'trinket.smore-pin', kind: 'trinket' }],
  // Biome 4 · The Trail (album page 6).
  31: [{ id: 'sticker.page.6', kind: 'sticker' }],
  34: [{ id: 'weapon.plop', kind: 'weapon' }],
  35: [{ id: 'dance.stomp', kind: 'dance' }],
  39: [{ id: 'trinket.pebble-charm', kind: 'trinket' }],
  40: [{ id: 'trinket.bike-bell', kind: 'trinket' }],
  // Biome 5 · Village Garden (album page 7).
  41: [{ id: 'sticker.page.7', kind: 'sticker' }],
  45: [{ id: 'dance.sway', kind: 'dance' }],
  49: [{ id: 'trinket.carrot-pin', kind: 'trinket' }],
  50: [{ id: 'trinket.sunflower-badge', kind: 'trinket' }],
  // Biome 6 · Picnic Park (album page 8).
  51: [{ id: 'sticker.page.8', kind: 'sticker' }],
  55: [{ id: 'dance.jiggle', kind: 'dance' }],
  59: [{ id: 'trinket.jelly-charm', kind: 'trinket' }],
  60: [{ id: 'trinket.napkin-flag', kind: 'trinket' }],
  // Biome 7 · The Porch (album page 9).
  61: [{ id: 'sticker.page.9', kind: 'sticker' }],
  65: [{ id: 'dance.bow', kind: 'dance' }],
  69: [{ id: 'trinket.button-pin', kind: 'trinket' }],
  70: [{ id: 'trinket.house-key', kind: 'trinket' }],
};

/** Level 0 Part 2 (DR-070): the win card's trinket and the lose card's sticker. */
export const PREVIEW_WIN: RewardDef = { id: 'trinket.brass-doorknob-pin', kind: 'trinket' };
export const PREVIEW_LOSE: RewardDef = { id: 'sticker.brave-scout', kind: 'sticker' };

/** The kinds that have a gold-shimmer variant: the ones drawn as an item (DR-162). */
const GOLDABLE: ReadonlySet<RewardKind> = new Set(['trinket', 'sticker']);

/** DR-141 queue order: weapon, trinket or dance, sticker, nickname. */
const ORDER: Record<RewardKind, number> = {
  weapon: 0,
  trinket: 1,
  dance: 1,
  sticker: 2,
  nickname: 3,
};

export const goldId = (id: string): string => `gold.${id}`;
export const isGoldId = (id: string): boolean => id.startsWith('gold.');
export const plainId = (id: string): string => (isGoldId(id) ? id.slice(5) : id);

export function owns(save: SaveV1, id: string): boolean {
  return save.unlocks.includes(id);
}

export function ownsGold(save: SaveV1, id: string): boolean {
  return save.unlocks.includes(goldId(id));
}

export function kindOf(id: string): RewardKind {
  const prefix = plainId(id).split('.')[0];
  if (prefix === 'weapon' || prefix === 'trinket' || prefix === 'dance') return prefix;
  if (prefix === 'sticker') return 'sticker';
  return 'nickname';
}

function grantOf(def: RewardDef, acorns: number, save: SaveV1): Grant | null {
  const have = owns(save, def.id);
  const wantGold = acorns >= 3 && GOLDABLE.has(def.kind) && !ownsGold(save, def.id);
  if (have && !wantGold) return null;
  return { id: def.id, kind: def.kind, gold: wantGold, fresh: !have };
}

function sorted(list: Grant[]): Grant[] {
  return list.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
}

/**
 * What a win of `levelId` with `acorns` (0 to 3) newly earns, in pop-up order (DR-141).
 * A level with no reward, a loss (0 acorns) and a replay with nothing new give an empty list.
 */
export function grantFor(levelId: number, acorns: number, save: SaveV1): Grant[] {
  if (acorns < 1) return [];
  const out: Grant[] = [];
  for (const def of LEVEL_REWARDS[levelId] ?? []) {
    const g = grantOf(def, acorns, save);
    if (g) out.push(g);
  }
  return sorted(out);
}

/**
 * The Level 0 Preview card (DR-070): one reward for the first attempt, never a second one on a
 * replay. "First" is read from what is owned, so it does not depend on when `previewResult` is
 * written.
 */
export function grantForPreview(won: boolean, save: SaveV1): Grant[] {
  if (owns(save, PREVIEW_WIN.id) || owns(save, PREVIEW_LOSE.id)) return [];
  const def = won ? PREVIEW_WIN : PREVIEW_LOSE;
  return [{ id: def.id, kind: def.kind, gold: false, fresh: true }];
}

/** Writes grants into the save (ids only; a gold grant adds `gold.<id>`). */
export function applyGrants(save: SaveV1, grants: readonly Grant[]): void {
  for (const g of grants) {
    if (g.fresh && !save.unlocks.includes(g.id)) save.unlocks.push(g.id);
    if (g.gold && !save.unlocks.includes(goldId(g.id))) save.unlocks.push(goldId(g.id));
  }
}

/** Pop-up length of a grant at its level, with the gold extra (DR-071, DR-141). */
export function popupMs(levelId: number, g: Grant): number {
  return (POPUP_MS[levelId] ?? 1500) + (g.gold ? GOLD_EXTRA_MS : 0);
}

// -------------------------------------------------------------- the catalogue

export interface TrinketDef {
  id: string;
  /** i18n key of its name. */
  name:
    | 'trinket.leafFeather'
    | 'trinket.seedPin'
    | 'trinket.coconutCharm'
    | 'trinket.brassDoorknobPin'
    | 'trinket.woodChipCharm'
    | 'trinket.bottleCapBadge'
    | 'trinket.marshmallowCharm'
    | 'trinket.smorePin'
    | 'trinket.pebbleCharm'
    | 'trinket.bikeBell'
    | 'trinket.carrotPin'
    | 'trinket.sunflowerBadge'
    | 'trinket.jellyCharm'
    | 'trinket.napkinFlag'
    | 'trinket.buttonPin'
    | 'trinket.houseKey';
  /** Where it comes from: a level (shown as "Clear Level N"), or 0 for the Level 0 Preview. */
  level: number;
}

export const TRINKETS: readonly TrinketDef[] = [
  { id: 'trinket.leaf-feather', name: 'trinket.leafFeather', level: 1 },
  { id: 'trinket.seed-pin', name: 'trinket.seedPin', level: 6 },
  { id: 'trinket.coconut-charm', name: 'trinket.coconutCharm', level: 9 },
  { id: 'trinket.wood-chip-charm', name: 'trinket.woodChipCharm', level: 19 },
  { id: 'trinket.bottle-cap-badge', name: 'trinket.bottleCapBadge', level: 20 },
  { id: 'trinket.marshmallow-charm', name: 'trinket.marshmallowCharm', level: 29 },
  { id: 'trinket.smore-pin', name: 'trinket.smorePin', level: 30 },
  { id: 'trinket.pebble-charm', name: 'trinket.pebbleCharm', level: 39 },
  { id: 'trinket.bike-bell', name: 'trinket.bikeBell', level: 40 },
  { id: 'trinket.carrot-pin', name: 'trinket.carrotPin', level: 49 },
  { id: 'trinket.sunflower-badge', name: 'trinket.sunflowerBadge', level: 50 },
  { id: 'trinket.jelly-charm', name: 'trinket.jellyCharm', level: 59 },
  { id: 'trinket.napkin-flag', name: 'trinket.napkinFlag', level: 60 },
  { id: 'trinket.button-pin', name: 'trinket.buttonPin', level: 69 },
  { id: 'trinket.house-key', name: 'trinket.houseKey', level: 70 },
  { id: 'trinket.brass-doorknob-pin', name: 'trinket.brassDoorknobPin', level: 0 },
];

export interface DanceDef {
  id: string;
  name:
    | 'dance.wiggle'
    | 'dance.spin'
    | 'dance.shuffle'
    | 'dance.bounce'
    | 'dance.stomp'
    | 'dance.sway'
    | 'dance.jiggle'
    | 'dance.bow';
  level: number;
}

export const DANCES: readonly DanceDef[] = [
  { id: 'dance.wiggle', name: 'dance.wiggle', level: 5 },
  { id: 'dance.spin', name: 'dance.spin', level: 8 },
  { id: 'dance.shuffle', name: 'dance.shuffle', level: 15 },
  { id: 'dance.bounce', name: 'dance.bounce', level: 25 },
  { id: 'dance.stomp', name: 'dance.stomp', level: 35 },
  { id: 'dance.sway', name: 'dance.sway', level: 45 },
  { id: 'dance.jiggle', name: 'dance.jiggle', level: 55 },
  { id: 'dance.bow', name: 'dance.bow', level: 65 },
];

/** The weapons a level reward adds to the kit (DR-142). */
export const WEAPON_REWARDS = {
  'weapon.dewdrop': 'dewdrop',
  'weapon.pollen': 'pollen',
  'weapon.grub': 'grub',
  'weapon.roller': 'roller',
  'weapon.plop': 'plop',
} as const;

/** The level that gives an id ("Clear Level N" in a locked cell). */
export function sourceLevel(id: string): number {
  const plain = plainId(id);
  if (plain === PREVIEW_WIN.id || plain === PREVIEW_LOSE.id) return 0;
  for (const [lvl, defs] of Object.entries(LEVEL_REWARDS)) {
    if (defs.some((d) => d.id === plain)) return Number(lvl);
  }
  return -1;
}

// ------------------------------------------------------------------- the album

export const ALBUM_PAGES = 13;
/** Slots on a full page (3 x 2). */
export const ALBUM_SLOTS = 6;
/** Page 0 (the Porch bonus) holds Brave Scout only (OVR-038). */
export const PORCH_SLOTS = 1;
/**
 * What can be earned, the album's "n / max": 12 full pages plus Brave Scout (73). DR-160's
 * "13 pages x 6 slots" (78) counted five Porch slots that nothing ever fills, so the count
 * could never be completed.
 */
export const ALBUM_TOTAL = (ALBUM_PAGES - 1) * ALBUM_SLOTS + PORCH_SLOTS;

export interface AlbumPageDef {
  /** 0 to 12. */
  index: number;
  /** Biome of its theme (page 0 is the Porch, DR-160). */
  biome: number;
  /** For the Jungle Home pages 1 to 3: 1 to 3, else 0. */
  jungleNo: number;
  /** The level whose clear (or first play, from biome 2) reveals it. */
  level: number;
  /** The unlock id of the page. Page 0 has none: its one sticker is `sticker.brave-scout`. */
  id: string | null;
}

/**
 * DR-160: Page 0 "The Porch" (the Level 0 sticker), Jungle Home pages 1 to 3 (the L2, L7 and
 * L10 rewards), then one page per biome 2 to 10 on that biome's first level (L11, L21, ...).
 */
export function albumPages(): AlbumPageDef[] {
  const pages: AlbumPageDef[] = [{ index: 0, biome: 7, jungleNo: 0, level: 0, id: null }];
  const jungle = [2, 7, 10];
  jungle.forEach((level, i) => {
    pages.push({ index: i + 1, biome: 1, jungleNo: i + 1, level, id: `sticker.page.${i + 1}` });
  });
  for (let b = 2; b <= 10; b++) {
    const index = b + 2;
    pages.push({
      index,
      biome: b,
      jungleNo: 0,
      level: (b - 1) * 10 + 1,
      id: `sticker.page.${index}`,
    });
  }
  return pages;
}

/** How many slots a page draws: Page 0 has the Brave Scout slot only, the rest 6. */
export function pageSlots(page: AlbumPageDef): number {
  return page.index === 0 ? PORCH_SLOTS : ALBUM_SLOTS;
}

/** Which of a page's slots are earned (one per drawn slot). A whole page is earned at once. */
export function earnedSlots(save: SaveV1, page: AlbumPageDef): boolean[] {
  if (page.index === 0) return [owns(save, PREVIEW_LOSE.id)];
  const has = page.id !== null && owns(save, page.id);
  return Array.from({ length: ALBUM_SLOTS }, () => has);
}

export function albumCount(save: SaveV1): number {
  let n = 0;
  for (const p of albumPages()) n += earnedSlots(save, p).filter(Boolean).length;
  return n;
}

/** The page that holds a reward id (for "See in album"). */
export function pageOfReward(id: string): number {
  if (id === PREVIEW_LOSE.id) return 0;
  const m = /^sticker\.page\.(\d+)$/.exec(plainId(id));
  return m ? Number(m[1]) : 0;
}

// ------------------------------------------------------------------ the wardrobe

/** Both teams read slots 0 to 3 of one wardrobe (DR-161). */
export const WARDROBE_SLOTS = 4;

/**
 * Widths of a row of tabs that share `total` px with `gap` between them (the Wardrobe's
 * Trinket / Dance / Name). Each label gets its width plus `pad` on both sides: at full size if
 * every label fits that way, else at the floor size (DR-087); what is left is shared out evenly.
 * Widths are whole px and add up to `total` minus the gaps. If even the floor does not fit, the
 * room is shared in proportion and the label shrinks inside (the fit log reports it).
 */
export function tabWidths(
  full: readonly number[],
  floor: readonly number[],
  total: number,
  gap: number,
  pad: number,
): number[] {
  const n = full.length;
  const room = total - gap * (n - 1);
  const need = (ws: readonly number[]) => ws.map((w) => Math.ceil(w) + 2 * pad);
  const sum = (ws: readonly number[]) => ws.reduce((a, b) => a + b, 0);
  let base = need(full);
  if (sum(base) > room) base = need(floor);
  if (sum(base) > room) {
    const k = room / sum(base);
    base = base.map((w) => Math.floor(w * k));
  }
  const spare = room - sum(base);
  const out = base.map((w, i) => w + Math.floor(spare / n) + (i < spare % n ? 1 : 0));
  return out;
}

/**
 * The Wardrobe's item area is y 160..496 (DR-161). What fits shows at once; more is paged, with
 * a 64-tall pager row at PAGER_Y (OVR-053; the docs' drag scroll was never built).
 */
export const PAGER_Y = 436;

/** Which items page `page` shows (0-based, held in range), of `count`. */
export function itemPage(
  count: number,
  page: number,
  whole: number,
  paged: number,
): { from: number; to: number; page: number; pages: number } {
  if (count <= whole) return { from: 0, to: count, page: 0, pages: 1 };
  const pages = Math.ceil(count / paged);
  const p = Math.max(0, Math.min(pages - 1, page));
  return { from: p * paged, to: Math.min(count, (p + 1) * paged), page: p, pages };
}

/** The page that shows item `index`: where a list opens, so the equipped item is in view. */
export function pageOf(index: number, count: number, whole: number, paged: number): number {
  return count <= whole ? 0 : Math.floor(Math.max(0, index) / paged);
}

/** Trinket cells ("None" included): 4 rows of 4 without a pager, 3 rows with one. */
export const TRINKET_CELLS = { whole: 16, paged: 12 } as const;
/** Dance rows ("None" included): 5 without a pager, 4 with one. */
export const DANCE_ROWS = { whole: 5, paged: 4 } as const;

/**
 * The band of dance row `i` on its page (DR-161, DR-164). Up to 4 rows without a pager are 72 tall
 * and 80 apart from y 168; otherwise 64 tall and 68 apart from y 160 (5 rows, or 4 over the
 * pager), so every hit rect stays 64 (DR-082).
 */
export function danceRowBand(i: number, rows: number, pager = false): { y: number; h: number } {
  return rows > 4 || pager ? { y: 160 + i * 68, h: 64 } : { y: 168 + i * 80, h: 72 };
}

/** What an ant wears: an owned trinket id, a gold one when the player chose it. */
export function equipTrinket(save: SaveV1, slot: number, id: string | null): void {
  const w = wardrobeSlot(save, slot);
  if (id === null) {
    w.trinket = null;
    return;
  }
  const plain = plainId(id);
  if (!owns(save, plain)) return;
  if (isGoldId(id) && !ownsGold(save, plain)) return;
  w.trinket = id;
}

export function equipDance(save: SaveV1, slot: number, id: string | null): void {
  const w = wardrobeSlot(save, slot);
  if (id === null || owns(save, id)) w.dance = id;
}

export function setNickname(save: SaveV1, slot: number, id: string | null): void {
  const w = wardrobeSlot(save, slot);
  if (id === null) {
    w.nickname = null;
    return;
  }
  if (!owns(save, 'nickname.picker')) return;
  if (!/^nick\.(0[1-9]|1[0-2])$/.test(id)) return;
  w.nickname = id;
}

export function wardrobeSlot(save: SaveV1, slot: number): SaveV1['wardrobe'][string] {
  const k = String(Math.max(0, Math.min(WARDROBE_SLOTS - 1, slot)));
  let w = save.wardrobe[k];
  if (!w) {
    w = { trinket: null, dance: null, nickname: null };
    save.wardrobe[k] = w;
  }
  return w;
}

/**
 * A new trinket flies to the hero ant on the Results card (DR-141) and stays there: it is worn by
 * ant 0 if that ant wears nothing yet (the builder's choice, so the flight ends on a real change).
 * Nothing else is equipped by itself.
 */
export function autoEquip(save: SaveV1, grants: readonly Grant[]): void {
  const fresh = grants.find((g) => g.kind === 'trinket' && g.fresh);
  if (!fresh) return;
  const w = wardrobeSlot(save, 0);
  if (w.trinket === null) w.trinket = fresh.gold ? goldId(fresh.id) : fresh.id;
}
