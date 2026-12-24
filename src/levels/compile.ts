/**
 * The level compiler core (DR-025, J19): recipe → material cells → RLE mask.
 *
 * Used at build time by `tools/mask-compiler.ts` (which writes the `.mask`
 * and the checksum) and by the validator (which recompiles and compares).
 * The game never compiles: it decodes the checked-in mask.
 *
 * Integer maths only, so the same recipe gives the same bytes everywhere.
 * Pure: no Phaser.
 */
import { encodeRle, Material } from '../sim/terrain.ts';
import { CAMP } from './kits/camp.ts';
import { CLEARING } from './kits/clearing.ts';
import { type Canvas, type Kit, newCanvas } from './kits/common.ts';
import { GARDEN } from './kits/garden.ts';
import { JUNGLE } from './kits/jungle.ts';
import { PICNIC } from './kits/picnic.ts';
import { PORCH } from './kits/porch.ts';
import { TRAIL } from './kits/trail.ts';
import { type KitId, LEVEL_SIZE, type LevelFile } from './schema.ts';

export const KITS: Readonly<Record<KitId, Kit>> = {
  jungle: JUNGLE,
  clearing: CLEARING,
  camp: CAMP,
  trail: TRAIL,
  garden: GARDEN,
  picnic: PICNIC,
  porch: PORCH,
};

/** Compiles a level's terrain recipe to cells (row-major material ids). */
export function compileCells(level: Pick<LevelFile, 'terrain' | 'seed' | 'bottom' | 'waterY'>) {
  const [w, h] = LEVEL_SIZE;
  const kit = KITS[level.terrain.kit];
  if (!kit) throw new Error(`compile: unknown kit ${level.terrain.kit}`);
  const { preset, baseY, amp, rough } = level.terrain.base;
  const fn = kit.presets[preset];
  if (!fn) throw new Error(`compile: kit ${level.terrain.kit} has no preset ${preset}`);
  const c: Canvas = newCanvas(w, h);
  for (let x = 0; x < w; x++) {
    const top = baseY + fn(x, w, level.seed, amp, rough);
    for (let y = Math.max(0, top); y < h; y++) c.cells[y * w + x] = kit.ground;
  }
  for (const s of level.terrain.stamps) {
    const stamp = kit.stamps[s.id];
    if (!stamp) throw new Error(`compile: kit ${level.terrain.kit} has no stamp ${s.id}`);
    stamp(c, s);
  }
  if (level.bottom === 'water' && level.waterY !== null) {
    for (let y = level.waterY; y < h; y++)
      for (let x = 0; x < w; x++)
        if (c.cells[y * w + x] === Material.EMPTY) c.cells[y * w + x] = Material.WATER;
  }
  return c.cells;
}

/** FNV-1a 32 of the bytes, as 8 lowercase hex digits. */
export function maskChecksum(bytes: Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i] as number;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Compiles a level to its RLE mask bytes. */
export function compileMask(level: Pick<LevelFile, 'terrain' | 'seed' | 'bottom' | 'waterY'>) {
  return encodeRle(compileCells(level));
}
