/**
 * What the wind gauge says beside its level (DR-125), as effects-row chips. Pure: no Phaser.
 *
 * - "Gust": this turn is a gust turn (The Trail's bell, the Porch door). "Gust next": the next
 *   one will be, a turn ahead, with the level it will blow at: its sign is the side (DR-032: the
 *   bell, the kite string or the creak is heard then too).
 * - "Calm next": the next turn's gust cancels the wind out. A gust turn without any wind has no
 *   "Gust" chip.
 * - "Up" / "Down": the wind's vertical part (the Garden's swirl), one chevron per level.
 */
import type { StringKey } from '../i18n/index';
import type { WindGauge } from '../sim/wind';

export type WindChipKind =
  | { kind: 'gust' }
  | { kind: 'gustNext'; level: number }
  | { kind: 'calmNext' }
  | { kind: 'up' | 'down'; level: number };

export function windChips(g: WindGauge): WindChipKind[] {
  const out: WindChipKind[] = [];
  if (g.gust && windAngle(g.level, g.vertical) !== null) out.push({ kind: 'gust' });
  if (g.nextGust)
    out.push(
      windAngle(g.next ?? 0, g.nextVertical ?? 0) === null
        ? { kind: 'calmNext' }
        : { kind: 'gustNext', level: g.next ?? 0 },
    );
  if (g.vertical !== 0)
    out.push({ kind: g.vertical > 0 ? 'up' : 'down', level: Math.abs(Math.round(g.vertical)) });
  return out;
}

/** A wind level as the HUD writes it: "+3", "−3", "0". */
export function signedLevel(level: number): string {
  const lv = Math.round(level);
  return lv > 0 ? `+${lv}` : lv < 0 ? `−${-lv}` : '0';
}

/** The angle the wind blows on screen, in degrees (0 right, 90 down); null when it is calm. */
export function windAngle(level: number, vertical: number): number | null {
  if (level === 0 && vertical === 0) return null;
  return (Math.atan2(0 - vertical, level) * 180) / Math.PI;
}

/**
 * The telegraph banner's line (DR-126): what the coming trick changes. `backLevel` is the level it
 * turns to after a round, null when it blows one way only.
 */
export function cueLine(e: { level: number | null; backLevel: number | null }): StringKey {
  // An updraft trick leaves the wind level alone.
  if (e.level === null) return 'hud.bossTelegraphUpdraft';
  return e.backLevel === null ? 'hud.bossTelegraph' : 'hud.bossTelegraphBack';
}
