/**
 * The Village Garden's sunflowers (STORY Biome 5: "sunflowers turn toward the next wind", DR-032:
 * every wind has a visible prop). Each head looks where the wind will blow on the NEXT turn, so
 * the swirl can be read a turn ahead; the wind now is on the HUD. Drawn behind the terrain.
 *
 * Render only: it reads the gauge and never touches the sim. STAND-IN art in the theme colours
 * (the biome art is stage 12).
 */
import type * as Phaser from 'phaser';
import { windAngle } from '../hud/windChips';
import type { WindField } from '../sim/wind';
import { reducedMotion } from '../ui/motion';
import { color } from '../ui/theme';
import { airSpot } from './airSpot';

/** Head centres sit here: under the HUD's chip row, above the Garden's ground and beds. */
export const HEAD_Y = 202;
/** Half the width of open air a head needs, and how far down it must be open. */
const CLEAR = 26;
const CLEAR_DOWN = 20;
/** Where each of the two flowers would like to stand, and the x range it may use. */
const PLOTS = [
  { x: 320, from: 304, to: 340 },
  { x: 640, from: 480, to: 655 },
] as const;

/**
 * The two head x positions on this ground: the free spot nearest to each plot, so that no
 * carrot, radish or pebble hides a face. `solid` is the terrain test.
 */
export function sunflowerSpots(solid: (x: number, y: number) => boolean): number[] {
  return PLOTS.map((p) =>
    airSpot(solid, {
      want: p.x,
      from: p.from,
      to: p.to,
      half: CLEAR,
      top: HEAD_Y - CLEAR,
      bottom: HEAD_Y + CLEAR_DOWN,
    }),
  );
}

const PETALS = 14;
/** A head turns this fast to a new wind, in degrees per ms. */
const TURN_RATE = 0.4;

/**
 * Where the heads look, in degrees on screen (0 right, 90 down), or null when this wind has no
 * up-and-down part to show a turn ahead (every biome but the Garden). A dead calm next is
 * 'calm': the faces look straight out.
 */
export function sunflowerAngle(wind: WindField, tick: number): number | 'calm' | null {
  const g = wind.gauge(tick);
  if (g.nextVertical === undefined || g.next === undefined) return null;
  return windAngle(g.next, g.nextVertical) ?? 'calm';
}

export class SunflowerView {
  private readonly heads: Phaser.GameObjects.Graphics[] = [];
  private readonly stems: Phaser.GameObjects.Graphics;
  private at: number | null = null;
  private calm = false;
  /** The angle the heads look at (or are turning to), null when there are none. */
  shown: number | 'calm' | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly spots: readonly number[],
  ) {
    this.stems = scene.add.graphics();
    for (const x of spots) this.heads.push(scene.add.graphics().setPosition(x, HEAD_Y));
    this.setVisible(false);
  }

  private setVisible(on: boolean): void {
    this.stems.setVisible(on);
    for (const h of this.heads) h.setVisible(on);
  }

  update(target: number | 'calm' | null, delta: number): void {
    this.shown = target;
    if (target === 'calm') {
      if (this.calm) return;
      if (this.at === null) {
        this.drawStems();
        this.setVisible(true);
      }
      this.at ??= 0;
      this.calm = true;
      this.drawHeads(this.at);
      return;
    }
    if (this.calm) {
      this.calm = false;
      if (this.at !== null) this.drawHeads(this.at);
    }
    if (target === null) {
      if (this.at !== null) this.setVisible(false);
      this.at = null;
      return;
    }
    if (this.at === null) {
      this.at = target;
      this.drawStems();
      this.setVisible(true);
      this.drawHeads(target);
      return;
    }
    // The short way round, at a steady rate; at once with reduced motion.
    const gap = ((((target - this.at) % 360) + 540) % 360) - 180;
    if (gap === 0) return;
    const step = reducedMotion() ? Math.abs(gap) : TURN_RATE * delta;
    this.at = Math.abs(gap) <= step ? target : this.at + Math.sign(gap) * step;
    this.drawHeads(this.at);
  }

  private drawStems(): void {
    const g = this.stems.clear();
    const y = HEAD_Y;
    for (const x of this.spots) {
      g.lineStyle(13, color.ink, 1).lineBetween(x, y, x, 540);
      g.lineStyle(7, color['move-fill'], 1).lineBetween(x, y, x, 540);
      for (const s of [-1, 1]) {
        const ly = y + 62 + (s > 0 ? 14 : 0);
        g.fillStyle(color['move-fill'], 1).lineStyle(3, color.ink, 1);
        g.fillEllipse(x + s * 19, ly, 32, 15).strokeEllipse(x + s * 19, ly, 32, 15);
      }
    }
  }

  private drawHeads(deg: number): void {
    const a = (deg * Math.PI) / 180;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    for (const g of this.heads) {
      g.clear();
      const petal = (grow: number, fill: number) => {
        g.fillStyle(fill, 1);
        for (let i = 0; i < PETALS; i++) {
          const p = a + ((i + 0.5) / PETALS) * Math.PI * 2;
          g.fillCircle(Math.cos(p) * 22, Math.sin(p) * 22, 7 + grow);
        }
      };
      petal(3, color.ink);
      petal(0, color.secondary);
      // The face, turned to the next wind: its disc sits off-centre and looks that way.
      const out = this.calm ? 0 : 6;
      const fx = ux * out;
      const fy = uy * out;
      g.fillStyle(color['acorn-cap'], 1).lineStyle(3, color.ink, 1);
      g.fillCircle(fx, fy, 17).strokeCircle(fx, fy, 17);
      if (this.calm) {
        g.fillStyle(color['meaning-white'], 1).fillCircle(fx, fy, 5);
        continue;
      }
      // A whole arrow, shaft and filled head: a bare chevron reads as "7" or "L" on the diagonals.
      const at = (along: number, side: number) =>
        [fx + ux * along - uy * side, fy + uy * along + ux * side] as const;
      g.lineStyle(5, color['meaning-white'], 1).lineBetween(...at(-11, 0), ...at(2, 0));
      g.fillStyle(color['meaning-white'], 1).fillTriangle(...at(0, -9), ...at(0, 9), ...at(13, 0));
    }
  }
}
