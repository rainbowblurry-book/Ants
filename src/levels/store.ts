/**
 * Loaded levels: the parsed level file plus its RLE mask bytes, by key.
 *
 * The game fills this from the Phaser cache after Preload (`src/ui/assets.ts`);
 * Node tests and tools fill it from disk (`tests/helpers/levels.ts`). A file
 * whose mask does not match its checksum is refused here too, so a stale mask
 * can never be played.
 *
 * Only the RLE bytes are kept (a few kB a level): a decoded mask is 518 kB, so
 * keeping every decoded level would hold about 6 MB for 12 levels and about
 * 52 MB at 100 (CP1 review C5). `levelGrid()` decodes a fresh grid when a
 * match or a tool needs one.
 *
 * Pure: no Phaser.
 */
import { decodeRle } from '../sim/terrain.ts';
import { maskChecksum } from './compile.ts';
import { LEVEL_SIZE, type LevelFile, shapeErrors } from './schema.ts';

export interface LoadedLevel {
  key: string;
  file: LevelFile;
  /** The compiled mask as RLE bytes (checked against the checksum). Decode with `levelGrid()`. */
  mask: Uint8Array;
}

const loaded = new Map<string, LoadedLevel>(); // det-ok: keyed lookups only, never iterated.

/** Checks and stores a level. Throws if the file is malformed or the mask does not match. */
export function registerLevel(key: string, raw: unknown, mask: Uint8Array): LoadedLevel {
  const errors = shapeErrors(raw);
  if (errors.length > 0) throw new Error(`level ${key}: ${errors.join('; ')}`);
  const file = raw as LevelFile;
  if (file.size[0] !== LEVEL_SIZE[0] || file.size[1] !== LEVEL_SIZE[1]) {
    throw new Error(`level ${key}: size ${file.size.join('x')} is not 960x540 (DR-020)`);
  }
  const sum = maskChecksum(mask);
  if (sum !== file.checksum) {
    throw new Error(`level ${key}: mask checksum ${sum} != ${file.checksum}`);
  }
  // Decoded once here only to refuse a malformed mask now; the cells are not kept.
  decodeRle(mask, LEVEL_SIZE[0] * LEVEL_SIZE[1]);
  const level = { key, file, mask: mask.slice() };
  loaded.set(key, level);
  return level;
}

export function loadedLevel(key: string): LoadedLevel | null {
  return loaded.get(key) ?? null;
}

export function isLoaded(key: string): boolean {
  return loaded.has(key);
}
