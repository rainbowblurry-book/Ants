/**
 * The Village Garden's sunflowers (STORY Biome 5: "sunflowers turn toward the next wind", DR-032:
 * every wind has a visible prop). Each head looks where the wind will blow on the NEXT turn, so
 * the swirl can be read a turn ahead; the wind now is on the HUD. Drawn behind the terrain.
 *
 * Render only: it reads the gauge and never touches the sim. STAND-IN art in the theme colours
 * (the biome art is stage 12).
 */
import type * as Phaser from 'phaser';
import type { WindField } from '../sim/wind';
import { reducedMotion } from '../ui/motion';
import { color } from '../ui/theme';

/** Head centres in the world: between the teams' starting spots, above every Garden hill and bed. */
export const SUNFLOWERS: readonly { x: number; y: number }[] = [
  { x: 306, y: 166 },
  { x: 640, y: 158 },
];
const PETALS = 14;
/** A head turns this fast to a new wind, in degrees per ms. */
const TURN_RATE = 0.4;

/**
 * Where the heads look, in degrees on screen (0 right, 90 down), or null when this wind has no
 * up-and-down part to show a turn ahead (every biome but the Garden).
 */
export function sunflowerAngle(wind: WindField, tick: number): number | null {
  const g = wind.gauge(tick);
  if (g.nextVertical === undefined || g.next === undefined) return null;
  return (Math.atan2(0 - g.nextVertical, g.next) * 180) / Math.PI;
}

export class SunflowerView {
  private readonly heads: Phaser.GameObjects.Graphics[] = [];
  private readonly stems: Phaser.GameObjects.Graphics;
  private at: number | null = null;
  /** The angle the heads look at (or are turning to), null when there are none. */
  shown: number | null = null;

  constructor(scene: Phaser.Scene) {
    this.stems = scene.add.graphics();
    for (const s of SUNFLOWERS) this.heads.push(scene.add.graphics().setPosition(s.x, s.y));
    this.setVisible(false);
  }

  private setVisible(on: boolean): void {
    this.stems.setVisible(on);
    for (const h of this.heads) h.setVisible(on);
  }

  update(target: number | null, delta: number): void {
    this.shown = target;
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
    for (const { x, y } of SUNFLOWERS) {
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
      const fx = ux * 6;
      const fy = uy * 6;
      g.fillStyle(color['acorn-cap'], 1).lineStyle(3, color.ink, 1);
      g.fillCircle(fx, fy, 17).strokeCircle(fx, fy, 17);
      g.fillStyle(color['meaning-white'], 1);
      // An arrowhead on the face, the same white chevron as the wind readout.
      g.lineStyle(5, color['meaning-white'], 1);
      const tip = { x: fx + ux * 8, y: fy + uy * 8 };
      for (const s of [-1, 1])
        g.lineBetween(tip.x, tip.y, tip.x - ux * 10 - uy * 9 * s, tip.y - uy * 10 + ux * 9 * s);
      g.fillCircle(tip.x, tip.y, 2.5);
    }
  }
}
