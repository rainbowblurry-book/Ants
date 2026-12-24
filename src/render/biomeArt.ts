/**
 * The 3D biome art (OVR-059): which biomes have it, where the files are, and the ground textures as
 * pixels. The pictures come from `art/blender`. A biome without art keeps the flat look.
 */
import type * as Phaser from 'phaser';
import type { TerrainPalette } from '../assets/manifest';
import { Material } from '../sim/terrain';
import type { GroundArt, Pixels } from './terrainHd';

/** Pictures the scene shows, and pictures only the ground painter reads. */
export const SCENERY = [
  'back',
  'mid',
  'canopy',
  'cloud',
  'tuft',
  'sprout',
  'bloom',
  'beam',
] as const;
export type SceneryName = (typeof SCENERY)[number];

interface BiomeArt {
  tiles: { [Material.SOIL]: string } & Partial<Record<number, string>>;
  turf: string;
}

export const BIOME_ART: Readonly<Record<number, BiomeArt>> = {
  1: {
    tiles: { [Material.SOIL]: 'soil', [Material.SOFT]: 'leaves', [Material.HARD]: 'bark' },
    turf: 'turf',
  },
};

export const artKey = (biome: number, name: string): string => `biome-${biome}-${name}`;
/** Relative: the game's loader already starts at the site's base path. */
export const artUrl = (biome: number, name: string): string => `assets/biome/${biome}/${name}.webp`;

/** Every ground texture a biome reads. */
export function groundNames(biome: number): string[] {
  const a = BIOME_ART[biome];
  return a ? [...new Set([...(Object.values(a.tiles) as string[]), a.turf])] : [];
}

/** Ground textures read so far: they stay out of the graphics memory. */
const pixels = new Map<string, Pixels>();

/** Queues what a biome still needs (call in a scene's preload). */
export function loadBiomeArt(scene: Phaser.Scene, biome: number): void {
  if (!BIOME_ART[biome]) return;
  for (const n of [...SCENERY, ...groundNames(biome)]) {
    const key = artKey(biome, n);
    if (!pixels.has(key) && !scene.textures.exists(key)) scene.load.image(key, artUrl(biome, n));
  }
}

/** Drops the pictures of every other biome, so only one biome's are in memory (DR-014). */
export function dropOtherArt(scene: Phaser.Scene, biome: number): void {
  for (const b of Object.keys(BIOME_ART).map(Number)) {
    if (b === biome) continue;
    for (const n of SCENERY) {
      const key = artKey(b, n);
      if (scene.textures.exists(key)) scene.textures.remove(key);
    }
    for (const n of groundNames(b)) pixels.delete(artKey(b, n));
  }
}

function read(scene: Phaser.Scene, key: string): Pixels | null {
  const known = pixels.get(key);
  if (known) return known;
  if (!scene.textures.exists(key)) return null;
  const src = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(src, 0, 0);
  const px = new Uint32Array(ctx.getImageData(0, 0, c.width, c.height).data.buffer);
  const out = { w: c.width, h: c.height, px };
  pixels.set(key, out);
  scene.textures.remove(key);
  return out;
}

/** The ground painter's textures, or null when the biome has none or a file did not load. */
export function groundArt(
  scene: Phaser.Scene,
  biome: number,
  flat: TerrainPalette,
): GroundArt | null {
  const a = BIOME_ART[biome];
  if (!a || !SCENERY.every((n) => scene.textures.exists(artKey(biome, n)))) return null;
  const turf = read(scene, artKey(biome, a.turf));
  const soil = read(scene, artKey(biome, a.tiles[Material.SOIL]));
  if (!turf || !soil) return null;
  const tiles: GroundArt['tiles'] = { [Material.SOIL]: soil };
  for (const [m, n] of Object.entries(a.tiles)) {
    const p = read(scene, artKey(biome, n as string));
    if (!p) return null;
    tiles[Number(m)] = p;
  }
  return { tiles, turf, flat: flat.fill, ink: flat.ink };
}
