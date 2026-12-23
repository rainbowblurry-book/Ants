/**
 * The campaign's scripted Dot moments (CP1 A1). Pure: no Phaser, no clock.
 *
 * - Teach levels (DR-051, PLAN §6): a turn-1 highlight on the wind gauge; L1 also gets its
 *   tutorial Dot card (DR-071: "no Dot card after L1 unless something is new"). The card's text
 *   is the DR-143 wind tip, the one Dot line the docs give about the wind gauge.
 * - A weapon's first level (DR-052, DR-072, DR-142): the weapon card at level start (Dewdrop at
 *   L4, Tunnel Grub at L14, Pill Roller at L24, Mound Plop at L34), then its Dot card, and a "New!" tag on its tray
 *   slot until it is first picked (DR-124).
 * - "Retry with a hint" (J41, DR-104, DR-143): the level's `hint` as a turn-1 Dot card (the
 *   DR-143 general tip of the loss run when the level has none) and the suggested weapon
 *   pulsing (the newest weapon of the kit).
 *
 * "Seen" marks are `unlocks` entries with the `tip.` prefix, so Settings "Reset tips" brings
 * them back (OVR-036).
 */
import { tipFor } from '../game/results.ts';
import en from '../i18n/en.json';
import type { LevelSlot } from '../levels/schema.ts';
import { WEAPON_IDS, type WeaponId } from '../sim/weapons/types.ts';

/** A weapon's first level (DR-142, DR-072; Pollen joins at L11, DR-052). */
export const FIRST_LEVEL: Readonly<Partial<Record<WeaponId, number>>> = {
  dewdrop: 4,
  pollen: 11,
  grub: 14,
  roller: 24,
  plop: 34,
};

/**
 * The weapons whose card shows at the start of their first level (DR-142: Dewdrop L4, Grub L14,
 * Roller L24, Plop L34). Pollen's card is on the L10 Results instead.
 */
export const CARD_AT_START: readonly WeaponId[] = ['dewdrop', 'grub', 'roller', 'plop'];

/** The `unlocks` marks of what was seen (OVR-036's `tip.` prefix). */
export const SEEN = {
  teach: 'tip.teach.1',
  card: (w: WeaponId) => `tip.wcard.${w}`,
  isNew: (w: WeaponId) => `tip.new.${w}`,
} as const;

/** The DR-143 tip on the wind (also the L1 tutorial card, see above). */
export const WIND_TIP = 'results.tipWind';

export type CampaignCard = 'teach' | 'hint' | 'dewdrop' | 'grub' | 'roller' | 'plop';

export interface CampaignLevel {
  id: number;
  slot: LevelSlot;
  kit: readonly WeaponId[];
  hint?: string | null;
}

export interface CampaignInput {
  level: CampaignLevel;
  /** Started from "Retry with a hint" (DR-104). */
  hintRetry: boolean;
  /** A saved match resumed: its first turn is gone, nothing is scripted. */
  resumed: boolean;
  /** Settings "Show tips". */
  showTips: boolean;
  unlocks: readonly string[];
  /** Losses in a row on this level (the save's `losses`, J48). */
  losses: number;
  relaxed: boolean;
}

export interface CampaignPlan {
  /** Dot cards for the player's first turn, in order (the weapon card's comes after it closes). */
  cards: CampaignCard[];
  /** DR-051: ring the wind gauge during the player's first turn. */
  gaugeRing: boolean;
  /** DR-142: the weapon card at level start, or null. */
  weaponCard: WeaponId | null;
  /** DR-124: the weapon with the "New!" tag, or null. */
  newWeapon: WeaponId | null;
  /** J41: the weapon pulsing on a hint retry, or null. */
  pulse: WeaponId | null;
  /** The text key of the hint card, or null. */
  hintKey: string | null;
}

/** Is `key` a string of the locale file? (A level's `hint` names a key, J48.) */
export function isStringKey(key: string | null | undefined): key is string {
  return typeof key === 'string' && key !== '_note' && key in en;
}

/** The weapon a hint suggests: the newest weapon of the level's kit (the DR-072 unlock order). */
export function suggestedWeapon(kit: readonly WeaponId[]): WeaponId {
  const inKit = WEAPON_IDS.filter((w) => kit.includes(w));
  return inKit[inKit.length - 1] ?? 'seed';
}

/** The hint card's text: the level's `hint` key, else the DR-143 tip of this loss run. */
export function hintText(
  hint: string | null | undefined,
  losses: number,
  relaxed: boolean,
): string {
  if (isStringKey(hint)) return hint;
  // The match log keeps no cause here, so the general tip of this loss run, as Results picks it.
  return tipFor({ ownKo: 0, losses }, relaxed);
}

export function campaignPlan(i: CampaignInput): CampaignPlan {
  const { level } = i;
  const seen = (id: string) => i.unlocks.includes(id);
  const first = WEAPON_IDS.find((w) => FIRST_LEVEL[w] === level.id && level.kit.includes(w));
  const plan: CampaignPlan = {
    cards: [],
    gaugeRing: false,
    weaponCard: null,
    newWeapon: first && !seen(SEEN.isNew(first)) ? first : null,
    pulse: null,
    hintKey: null,
  };
  if (i.resumed) return plan;
  if (first && CARD_AT_START.includes(first) && !i.hintRetry && !seen(SEEN.card(first)))
    plan.weaponCard = first;
  if (i.hintRetry) {
    plan.cards.push('hint');
    plan.hintKey = hintText(level.hint, i.losses, i.relaxed);
    plan.pulse = suggestedWeapon(level.kit);
    return plan;
  }
  if (!i.showTips) return plan;
  const teach = level.slot === 'teach';
  plan.gaugeRing = teach;
  if (teach && level.id === 1 && !seen(SEEN.teach)) plan.cards.push('teach');
  const w = plan.weaponCard;
  if (w === 'dewdrop' || w === 'grub' || w === 'roller' || w === 'plop') plan.cards.push(w);
  return plan;
}
