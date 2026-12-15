/**
 * What the weapon tray holds (DR-124, DR-152, DR-072). Pure: no Phaser.
 *
 * A level fixes its own kit (DR-072), so the tray shows the kit's weapons only: Seed alone in
 * L1–L3 is one slot, a one-row tray (DR-124: 1–3 weapons one row, 4–6 two rows of 3). Level 0
 * Practice adds the Sneak Shot chips once the offer comes (DR-152: 3 slots, then 6). A match
 * without a kit (two-player) has every weapon. Slots keep the WEAPON_IDS order, so keys 1–6
 * pick the tray's slots in reading order.
 */
import { WEAPON_IDS, type WeaponId } from '../sim/weapons/types.ts';

export function trayWeapons(
  kit: readonly WeaponId[] | undefined,
  sneak: readonly WeaponId[] = [],
): WeaponId[] {
  return WEAPON_IDS.filter((w) => !kit || kit.includes(w) || sneak.includes(w));
}
