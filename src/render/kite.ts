/**
 * Picnic Park's kite (STORY Biome 6: "short strong bursts, shown by the kite tugging"; DR-032:
 * every wind has a visible prop). Its tail streams with the wind that blows now. When the NEXT
 * turn is a gust turn it tugs at its string toward the side the gust will blow, so the gust and
 * its side can be read a turn ahead. Drawn behind the terrain.
 *
 * Render only: it reads the gauge and never touches the sim. STAND-IN art in the theme colours
 * (the biome art is stage 12).
 */
import type * as Phaser from 'phaser';
import type { WindGauge } from '../sim/wind';
import { reducedMotion } from '../ui/motion';
import { color } from '../ui/theme';
import { airSpot } from './airSpot';

/** The kite's middle sits here: under the HUD's chip row, over the sandwiches' shoulders. */
export const KITE_Y = 216;
export const KITE_BIOME = 6;
/** A tug: how far it jumps (px) and how often (ms). */
const TUG = 9;
const TUG_MS = 420;

export interface KiteState {
  /** The wind level blowing now, −5..5: how the tail streams. */
  blow: number;
  /** The side the next turn's gust (or the boss's) blows to, or 0 when the next turn has none. */
  tug: -1 | 0 | 1;
}

export function kiteState(g: WindGauge): KiteState {
  const next = g.nextGust || g.nextTrick ? (g.next ?? 0) : 0;
  return { blow: g.level, tug: next > 0 ? 1 : next < 0 ? -1 : 0 };
}

/** The kite's x on this ground: clear of the sandwiches, and of the twist levels' sunflowers. */
export function kiteSpot(solid: (x: number, y: number) => boolean): number {
  return airSpot(solid, { want: 440, from: 392, to: 570, half: 24, top: 188, bottom: 246 });
}

export class KiteView {
  private readonly string: Phaser.GameObjects.Graphics;
  private readonly tail: Phaser.GameObjects.Graphics;
  private readonly body: Phaser.GameObjects.Graphics;
  /** What it shows now (also the test hook), null while there is no kite. */
  shown: KiteState | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly x: number,
  ) {
    this.string = scene.add.graphics();
    this.tail = scene.add.graphics();
    this.body = scene.add.graphics();
    const g = this.body;
    const [w, up, low] = [19, 24, 28];
    g.fillStyle(color.action, 1).fillTriangle(0, -up, w, 0, 0, 0).fillTriangle(0, low, -w, 0, 0, 0);
    g.fillStyle(color.secondary, 1).fillTriangle(0, -up, -w, 0, 0, 0);
    g.fillTriangle(0, low, w, 0, 0, 0);
    g.lineStyle(3, color.ink, 1);
    for (const [x0, y0, x1, y1] of [
      [0, -up, w, 0],
      [w, 0, 0, low],
      [0, low, -w, 0],
      [-w, 0, 0, -up],
      [0, -up, 0, low],
      [-w, 0, w, 0],
    ] as const)
      g.lineBetween(x0, y0, x1, y1);
  }

  update(state: KiteState, time: number): void {
    this.shown = state;
    // A tug: a quick jump and a slow way back, twice a second; held at its far end when still.
    const beat = reducedMotion() ? 0 : (time % TUG_MS) / TUG_MS;
    const pull = state.tug * TUG * (1 - beat);
    const drift = reducedMotion() ? 0 : Math.sin(time / 700) * 2;
    // A tug shows the side to come, so it wins over the lean of the wind that blows now.
    const x = this.x + (state.tug === 0 ? state.blow * 5 : pull);
    const y = KITE_Y + drift - (state.tug === 0 ? 0 : 3 * (1 - beat));
    this.body.setPosition(x, y).setAngle(state.tug === 0 ? state.blow * 6 : state.tug * 26);
    this.drawString(x, y, state.tug !== 0);
    this.drawTail(x, y, state.blow, time);
  }

  /** The string, to a peg that goes deep into the ground: straight when tugged, slack when not. */
  private drawString(x: number, y: number, taut: boolean): void {
    const g = this.string.clear().lineStyle(2, color.ink, 1);
    const [ex, ey] = [this.x, 292];
    g.lineStyle(9, color.ink, 1).lineBetween(ex, ey, ex, 540);
    g.lineStyle(4, color['acorn-shade'], 1).lineBetween(ex, ey + 2, ex, 540);
    g.lineStyle(2, color.ink, 1);
    const sag = taut ? 0 : 8;
    let [px, py] = [x, y];
    for (let i = 1; i <= 10; i++) {
      const k = i / 10;
      const nx = x + (ex - x) * k + Math.sin(k * Math.PI) * sag;
      const ny = y + (ey - y) * k;
      g.lineBetween(px, py, nx, ny);
      [px, py] = [nx, ny];
    }
    if (!taut) return;
    // Two "twang" marks beside a tight string.
    const [mx, my] = [(x + ex) / 2, (y + ey) / 2 - 14];
    for (const s of [-1, 1]) g.lineBetween(mx + s * 9, my - 6, mx + s * 9, my + 6);
  }

  /** Three bows on a line that hangs in a calm and streams level at ±4. */
  private drawTail(x: number, y: number, blow: number, time: number): void {
    const g = this.tail.clear();
    const a = Math.PI / 2 - Math.max(-1, Math.min(1, blow / 4)) * 1.35;
    const wave = (k: number) =>
      reducedMotion() ? 0 : Math.sin(time / 160 - k * 4) * 4 * k * Math.min(1, 0.3 + blow ** 2);
    const at = (k: number) => {
      const [u, v] = [k * 52, wave(k)];
      return [
        x + Math.cos(a) * u - Math.sin(a) * v,
        y + 24 + Math.sin(a) * u + Math.cos(a) * v,
      ] as const;
    };
    g.lineStyle(3, color.ink, 1);
    for (let i = 0; i < 8; i++) g.lineBetween(...at(i / 8), ...at((i + 1) / 8));
    for (const [k, fill] of [
      [0.4, color.info],
      [0.7, color.secondary],
      [1, color.action],
    ] as const) {
      const [bx, by] = at(k);
      g.fillStyle(color.ink, 1).fillCircle(bx, by, 6.5).fillStyle(fill, 1).fillCircle(bx, by, 4);
    }
  }
}
