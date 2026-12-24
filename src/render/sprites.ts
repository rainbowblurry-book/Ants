/**
 * Sprites for ants, projectiles and pickups, drawn from manifest keys
 * (DR-195). Positions are interpolated between the last two sim states
 * (PLAN §1). Ants are 3D renders played as short clips (OVR-061): breathing, blinking, a walk
 * whose feet do not slide, an arm that follows the aim, a hop and a full back-flip.
 */
import * as Phaser from 'phaser';
import { type AntClip, antClipKey, asset, RASTER } from '../assets/manifest';
import type { Ant } from '../sim/movement';
import type { Pickup } from '../sim/pickups';
import type { Body } from '../sim/weapons/index';
import { type AntView, antFrame } from './antClips';
import { landSquash } from './juice';

export interface Snapshot {
  ants: { x: number; y: number }[];
  bodies: WeakMap<Body, { x: number; y: number }>;
}

export function snapshot(ants: readonly Ant[], bodies: readonly Body[]): Snapshot {
  const map = new WeakMap<Body, { x: number; y: number }>();
  for (const b of bodies) map.set(b, { x: b.p.x, y: b.p.y });
  return { ants: ants.map((a) => ({ x: a.x, y: a.y })), bodies: map };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class AntSprite {
  readonly image: Phaser.GameObjects.Image;
  private key = '';
  private wasAir = false;
  private launch = { vx: 0, vy: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    readonly index: number,
    private readonly team: number,
  ) {
    const e = asset(antClipKey(team, 'idle', 0));
    // Every frame has the same scale, so a frame change never disturbs the landing squash.
    this.image = scene.add.image(0, 0, e.atlas, e.frame).setScale(1 / RASTER);
    this.show('idle', 0);
  }

  private show(clip: AntClip, k: number): void {
    const key = antClipKey(this.team, clip, k);
    if (key === this.key) return;
    this.key = key;
    const e = asset(key);
    this.image.setFrame(e.frame).setOrigin(e.originX, e.originY);
  }

  update(a: Ant, prev: { x: number; y: number } | undefined, alpha: number, view: AntView): void {
    const x = prev ? lerp(prev.x, a.x, alpha) : a.x;
    const y = prev ? lerp(prev.y, a.y, alpha) : a.y;
    this.image.setPosition(x, y);
    // The art faces right; mirror for left (DR-027).
    this.image.setFlipX(a.facing < 0);
    const air = a.state === 'air';
    if (air && !this.wasAir) this.launch = { vx: a.vx, vy: a.vy };
    const f = antFrame(a, this.index, x, prev?.x, this.launch, view);
    this.show(f.clip, f.k);
    if (this.wasAir && a.state === 'ground') landSquash(this.scene, this.image);
    this.wasAir = air;
    // Knocked-out ants leave the field (the stretcher animation is a later stage).
    this.image.setVisible(a.state !== 'ko');
  }

  destroy(): void {
    this.image.destroy();
  }
}

/** Projectile art per body kind (Pollen's puffs use the Pollen art). */
function projectileKey(b: Body): string {
  return b.kind === 'puff' ? 'projectile.pollen' : `projectile.${b.kind}`;
}

/** Drawn diameter: the collision ring plus the 4 px centre margin, at least 16 px. */
function projectileSize(b: Body): number {
  return Math.max(16, (b.p.ringR + 4) * 2);
}

export class ShotSprites {
  private pool = new Map<Body, Phaser.GameObjects.Image>();

  constructor(private readonly scene: Phaser.Scene) {}

  update(bodies: readonly Body[], prev: Snapshot | null, alpha: number): void {
    const live = new Set(bodies);
    for (const [b, img] of this.pool) {
      if (!live.has(b)) {
        img.destroy();
        this.pool.delete(b);
      }
    }
    for (const b of bodies) {
      let img = this.pool.get(b);
      if (!img) {
        const e = asset(projectileKey(b));
        img = this.scene.add.image(b.p.x, b.p.y, e.atlas, e.frame).setOrigin(e.originX, e.originY);
        const d = projectileSize(b);
        img.setDisplaySize(d, d);
        this.pool.set(b, img);
      }
      const p = prev?.bodies.get(b);
      img.setPosition(p ? lerp(p.x, b.p.x, alpha) : b.p.x, p ? lerp(p.y, b.p.y, alpha) : b.p.y);
    }
  }

  get count(): number {
    return this.pool.size;
  }
}

export class PickupSprites {
  private images: Phaser.GameObjects.Image[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  update(pickups: readonly Pickup[]): void {
    while (this.images.length > pickups.length) this.images.pop()?.destroy();
    pickups.forEach((p, i) => {
      const key = p.kind === 'honey' ? 'pickup.honey' : 'pickup.seeds';
      const e = asset(key);
      let img = this.images[i];
      if (!img) {
        img = this.scene.add.image(0, 0, e.atlas, e.frame).setOrigin(e.originX, e.originY);
        img.setScale(1 / RASTER);
        this.images.push(img);
      } else if (img.frame.name !== e.frame) {
        img.setFrame(e.frame);
      }
      img.setPosition(p.x, p.y);
    });
  }
}

/** Phaser's GameObject destroy event, re-exported so scenes need one import. */
export const DESTROY = Phaser.GameObjects.Events.DESTROY;
