/**
 * Which level files exist: Level 0's two parts, Biome 1 (L1–L10, stage 8), The Clearing and
 * The Camp (L11–L30, stage 9 batch 1), The Trail and Village Garden (L31–L50, batch 2),
 * Picnic Park and The Porch (L51–L70, batch 3).
 *
 * Files live in `public/levels/<key>.json` and `<key>.mask`, so the game
 * fetches them with the Phaser loader (Preload) and the Node tools and tests
 * read them from disk. This list is the one place that names them; the
 * compiler and the validator fail on a file that is not listed here.
 *
 * Pure: no Phaser.
 */
import type { Level0Part } from './schema.ts';

/** Folder under `public/` (and the URL path under the base URL). */
export const LEVEL_DIR = 'levels';

/** The key of a level file: "001".."100", or "000-practice" / "000-preview". */
export function levelKey(id: number, part?: Level0Part): string {
  const n = String(id).padStart(3, '0');
  return part ? `${n}-${part}` : n;
}

/** Campaign levels with a level file (L1 to L70: Biomes 1 to 7). */
export const CAMPAIGN_FILES = 70;

export const LEVEL_KEYS: readonly string[] = [
  levelKey(0, 'practice'),
  levelKey(0, 'preview'),
  ...Array.from({ length: CAMPAIGN_FILES }, (_, i) => levelKey(i + 1)),
];

export function levelJsonPath(key: string): string {
  return `${LEVEL_DIR}/${key}.json`;
}

export function levelMaskPath(key: string): string {
  return `${LEVEL_DIR}/${key}.mask`;
}
