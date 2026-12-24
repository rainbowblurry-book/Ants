/**
 * What the wind gauge says beside its level (DR-125), as effects-row chips. Pure: no Phaser.
 *
 * - "Gust": this turn is a gust turn (The Trail's bell, the Porch door). "Gust next": the next
 *   one will be, a turn ahead, with the level it will blow at: its sign is the side (DR-032: the
 *   bell, the kite string or the creak is heard then too).
 * - "Up" / "Down": the wind's vertical part (the Garden's swirl), one chevron per level.
 */
import type { WindGauge } from '../sim/wind';

export type WindChipKind =
  | { kind: 'gust' }
  | { kind: 'gustNext'; level: number }
  | { kind: 'up' | 'down'; level: number };

export function windChips(g: WindGauge): WindChipKind[] {
  const out: WindChipKind[] = [];
  if (g.gust) out.push({ kind: 'gust' });
  if (g.nextGust) out.push({ kind: 'gustNext', level: g.next ?? 0 });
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
