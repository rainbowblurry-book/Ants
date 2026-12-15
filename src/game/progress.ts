/**
 * Reading the progress save for the menus (DR-093, DR-100, DR-102). Pure.
 */
import { acornCount, type SaveV1 } from '../save/schema.ts';
import { biomeOf, LEVELS_PER_BIOME } from './campaign.ts';

/** True once the player has played anything: Title says "Continue" (DR-093). */
export function hasProgress(save: SaveV1): boolean {
  return Object.keys(save.progress).length > 0 || save.level0.p1Done;
}

/** The first level not cleared or skipped, or the last built one: where the map opens. */
export function frontierLevel(save: SaveV1, built: number): number {
  for (let id = 1; id <= built; id++) {
    const p = save.progress[String(id)];
    if (!p || (!p.done && !p.skipped)) return id;
  }
  return built;
}

/**
 * The level a locked node waits for: the first one not cleared or skipped (never past the
 * node's own predecessor). "Go to Level N" on a locked card jumps there.
 */
export function unlockingLevel(save: SaveV1, id: number, built: number): number {
  return Math.max(1, Math.min(frontierLevel(save, built), id - 1));
}

/** The page keys (Q/E, PageUp/PageDown) and swipes do nothing under a modal or an HTML overlay. */
export function pagerEnabled(modalIsOpen: boolean, overlayIsOpen: boolean): boolean {
  return !modalIsOpen && !overlayIsOpen;
}

/** Acorns earned in one biome, for the header pill ("8 / 30"). */
export function biomeAcorns(save: SaveV1, biome: number): number {
  let n = 0;
  for (let i = 1; i <= LEVELS_PER_BIOME; i++) {
    const id = (biome - 1) * LEVELS_PER_BIOME + i;
    const p = save.progress[String(id)];
    if (p) n += acornCount(p.goals);
  }
  return n;
}

export const BIOME_ACORNS_MAX = LEVELS_PER_BIOME * 3;

export type NodeStatus = 'locked' | 'next' | 'cleared' | 'skipped';

/** DR-101: a cleared level, a skipped one, the next open one, or locked. */
export function nodeStatus(save: SaveV1, id: number, built: number): NodeStatus {
  const p = save.progress[String(id)];
  if (id > built) return 'locked';
  if (p?.done) return 'cleared';
  if (p?.skipped) return 'skipped';
  if (id === 1) return 'next';
  const prev = save.progress[String(id - 1)];
  return prev && (prev.done || prev.skipped) ? 'next' : 'locked';
}

export { biomeOf };
