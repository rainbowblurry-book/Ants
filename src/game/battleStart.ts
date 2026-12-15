/**
 * Small rules a Battle reads at its start (pure: no Phaser).
 *
 * - `teamMaxHp`: the full length of a HUD team bar (DR-128) is the team's real starting HP, so
 *   60 HP Porch Scouts and a 300 HP boss show a full bar at the start (not ants × 100).
 * - `startWeapon`: "Try it" on a weapon card (DR-142) passes a weapon; it is pre-selected only if
 *   the level's kit holds it (DR-072: a level fixes its own kit) and the team has ammo for it.
 */
import type { Match } from '../sim/match.ts';
import type { WeaponId } from '../sim/weapons/types.ts';

/** The sum of the team's starting HP (Match.startHp), at least 1. */
export function teamMaxHp(match: Match, team: number): number {
  let sum = 0;
  match.ants.forEach((a, i) => {
    if (a.team === team) sum += match.startHp[i] ?? 0;
  });
  return Math.max(1, sum);
}

/** The weapon a team starts with: the asked one if the kit holds it and it has ammo, else Seed. */
export function startWeapon(match: Match, team: number, wanted: WeaponId | undefined): WeaponId {
  if (!wanted) return 'seed';
  if (match.kit && !match.kit.includes(wanted)) return 'seed';
  const ammo = match.ammo[team]?.[wanted] ?? 0;
  return ammo > 0 ? wanted : 'seed';
}
