/**
 * The living backdrop of a biome with 3D art (OVR-059): a far and a middle layer that slide a little
 * with the camera, drifting clouds, a soft sunbeam, leaves in the top corners and small plants that
 * lean with the match's wind. Render only: it reads the match and never changes it.
 *
 * Reduced motion: nothing moves by itself; the layers stay put.
 */
import type * as Phaser from 'phaser';
import type { Ant } from '../sim/movement';
import { isSolidMaterial, type TerrainGrid } from '../sim/terrain';
import { color } from '../ui/theme';
import { mix } from '../ui/tint';
import { artKey, type SceneryName } from './biomeArt';

/** The layer pictures are 1024 wide for the 960 px world: 32 px spare on each side. */
const SPARE = 32;
/** How far each layer slides for a camera at the world's edge, in px (less than SPARE). */
export const SLIDE = { back: 26, mid: 12, canopy: -14 } as const;

export interface Mood {
  /** The view mirrored left to right. */
  flip: boolean;
  /** The light: a colour every picture is multiplied with, and one for the ground. */
  sky: number;
  ground: number;
}

/**
 * One view serves a biome's ten levels, so each gets its own light: morning, a mirrored noon, a warm
 * afternoon, and a golden evening for the boss.
 */
export function moodOf(levelInBiome: number): Mood {
  const white = color['meaning-white'];
  const warm = (a: number, b: number): Omit<Mood, 'flip'> => ({
    sky: mix(white, color.secondary, a),
    ground: mix(white, color.secondary, b),
  });
  if (levelInBiome >= 10) {
    const dusk = mix(color.secondary, color.action, 0.35);
    return { flip: true, sky: mix(white, dusk, 0.55), ground: mix(white, dusk, 0.3) };
  }
  if (levelInBiome >= 7) return { flip: false, ...warm(0.45, 0.2) };
  return { flip: levelInBiome >= 4, ...warm(levelInBiome >= 4 ? 0 : 0.12, 0) };
}

export interface Plant {
  name: 'tuft' | 'sprout' | 'bloom';
  x: number;
  y: number;
  /** Shown size in px (the pictures are square). */
  size: number;
  flip: boolean;
}

/** Where plants look for ground, with their picture and size. */
const PLANTS: readonly [number, Plant['name'], number][] = [
  [34, 'tuft', 34],
  [176, 'sprout', 40],
  [330, 'tuft', 30],
  [412, 'bloom', 58],
  [560, 'tuft', 32],
  [612, 'sprout', 36],
  [690, 'bloom', 52],
  [752, 'tuft', 34],
  [918, 'sprout', 42],
];

/**
 * Plants stand on level ground, away from where an ant starts, so nothing hides behind them.
 * `grid` is the level's whole ground.
 */
export function plantSpots(
  grid: Pick<TerrainGrid, 'solidAt' | 'h'>,
  isSoil: (x: number, y: number) => boolean,
  ants: readonly Pick<Ant, 'x'>[],
): Plant[] {
  const top = (x: number): number => {
    for (let y = 60; y < grid.h; y++) if (grid.solidAt(x, y)) return y;
    return -1;
  };
  const out: Plant[] = [];
  PLANTS.forEach(([x0, name, size], i) => {
    for (const dx of [0, 14, -14, 28, -28]) {
      const x = x0 + dx;
      const y = top(x);
      if (y < 0 || !isSoil(x, y)) continue;
      const [l, r] = [top(x - 8), top(x + 8)];
      if (l < 0 || r < 0 || Math.abs(l - y) > 6 || Math.abs(r - y) > 6) continue;
      if (ants.some((a) => Math.abs(a.x - x) < 44)) continue;
      out.push({ name, x, y, size, flip: i % 2 === 1 });
      return;
    }
  });
  return out;
}

/** The lean of a plant in degrees: with the wind, plus a slow sway of its own. */
export function lean(wind: number, time: number, phase: number, still: boolean): number {
  const w = Math.max(-6, Math.min(6, wind));
  if (still) return w * 2.4;
  return w * 2.4 + Math.sin(time / 620 + phase) * (1.6 + Math.abs(w) * 0.7);
}

/** The lowest row with a gap in the ground: the scenery below it can never be seen. */
export function lowestGap(grid: TerrainGrid): number {
  for (let i = grid.w * grid.h - 1; i >= 0; i--)
    if (!isSolidMaterial(grid.cells[i] as number)) return Math.floor(i / grid.w);
  return 0;
}

export class SceneryView {
  private back: Phaser.GameObjects.Image;
  private mid: Phaser.GameObjects.Image;
  private beams: Phaser.GameObjects.Image[];
  private clouds: { img: Phaser.GameObjects.Image; x: number; speed: number }[];
  private canopy: Phaser.GameObjects.Image[] = [];
  private plants: { spot: Plant; img: Phaser.GameObjects.Image; gone: boolean }[];
  private bend = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    biome: number,
    spots: readonly Plant[],
    private readonly still: boolean,
    mood: Mood,
  ) {
    const add = (n: SceneryName, x: number, y: number) =>
      scene.add.image(x, y, artKey(biome, n)).setOrigin(0, 0).setTint(mood.sky);
    this.back = add('back', -SPARE, -18);
    this.back.setDisplaySize(1024, 576).setFlipX(mood.flip);
    this.clouds = [
      [120, 96, 0.3, 3.2],
      [520, 128, 0.22, 2.2],
      [830, 84, 0.34, 4],
    ].map(([x = 0, y = 0, s = 1, speed = 0]) => ({
      img: add('cloud', x, y).setScale(s).setAlpha(0.72),
      x,
      speed,
    }));
    this.beams = [250, 610].map((x, i) =>
      add('beam', x, -20)
        .setDisplaySize(230 - i * 40, 400)
        .setAlpha(0.3)
        .setBlendMode('ADD'),
    );
    this.mid = add('mid', -SPARE, -18);
    this.mid.setDisplaySize(1024, 576).setFlipX(mood.flip);
    for (const right of [false, true]) {
      const c = add('canopy', right ? 960 : 0, 0).setFlipX(right);
      c.setOrigin(right ? 1 : 0, 0).setDisplaySize(150, 133);
      this.canopy.push(c);
    }
    this.plants = spots.map((spot) => {
      const img = add(spot.name, spot.x, spot.y + 7)
        .setOrigin(0.5, 1)
        .setFlipX(spot.flip);
      img.setDisplaySize(spot.size, spot.size);
      return { spot, img, gone: false };
    });
  }

  /** Leaves out what the ground hides. Call at the start and when the ground changes. */
  fit(grid: TerrainGrid): void {
    const h = Math.min(576, lowestGap(grid) + 18 + 8);
    for (const img of [this.back, this.mid]) {
      const f = img.frame;
      img.setCrop(0, 0, f.width, Math.ceil((h * f.height) / 576));
    }
  }

  /** `camX` is the camera's centre, `wind` the level now. */
  update(time: number, delta: number, camX: number, wind: number, grid: TerrainGrid): void {
    // −1 to 1 over the world, eased by the camera itself.
    const k = this.still ? 0 : (camX - 480) / 480;
    this.back.x = -SPARE + k * SLIDE.back;
    this.mid.x = -SPARE + k * SLIDE.mid;
    if (!this.still) {
      for (const c of this.clouds) {
        c.x += ((c.speed * (wind < 0 ? -1 : 1) + wind * 1.6) * delta) / 1000;
        const w = c.img.displayWidth;
        if (c.x > 980) c.x = -w - 20;
        else if (c.x < -w - 20) c.x = 980;
        c.img.x = c.x + k * SLIDE.back;
      }
      this.beams.forEach((b, i) => {
        b.setAlpha(0.26 + 0.1 * Math.sin(time / 2300 + i * 2));
        b.x = 250 + i * 360 + k * SLIDE.mid;
      });
    }
    // Plants take about a third of a second to answer a change of wind.
    this.bend += (wind - this.bend) * Math.min(1, delta / 320);
    this.canopy.forEach((c, i) => {
      c.x = (i ? 960 + 6 : -6) + k * SLIDE.canopy;
      c.angle = lean(this.bend, time, i * 2.1, this.still) * -0.35;
    });
    for (const p of this.plants) {
      p.img.angle = lean(this.bend, time, p.spot.x, this.still);
      if (p.gone || grid.solidAt(p.spot.x, p.spot.y + 2)) continue;
      // The ground under it is gone: it tumbles into the crater and fades.
      p.gone = true;
      this.scene.tweens.add({
        targets: p.img,
        y: p.img.y + (this.still ? 0 : 26),
        alpha: 0,
        duration: 380,
        ease: 'Quad.easeIn',
        onComplete: () => p.img.setVisible(false),
      });
    }
  }
}
