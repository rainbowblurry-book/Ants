/**
 * The Porch's screen door (STORY Biome 7: "calm until the screen door opens"; DR-032: every wind
 * has a visible prop). It is shut in a calm. When the NEXT turn's wind blows it stands ajar on the
 * side that wind will go to (and creaks); while the wind blows it stands wide open to that side.
 * Lady Latch's cue props it ajar as soon as it is given. Drawn behind the terrain.
 *
 * Render only: it reads the gauge and the boss's cue and never touches the sim. STAND-IN art in
 * the theme colours (the biome art is stage 12).
 */
import type * as Phaser from 'phaser';
import type { WindGauge } from '../sim/wind';
import { reducedMotion } from '../ui/motion';
import { color } from '../ui/theme';
import { mix } from '../ui/tint';
import { airSpot } from './airSpot';

export const DOOR_BIOME = 7;
/** The doorway: its top, its width, and how far down it is drawn (the deck hides the rest). */
export const DOOR_TOP = 196;
export const DOOR_W = 58;
export const DOOR_LOW = 312;

export interface DoorState {
  /** The side the wind blows to now: the door is wide open that way; 0 is shut (or ajar). */
  open: -1 | 0 | 1;
  /** The side the coming wind will blow to, while the door is not open; else 0. */
  ajar: -1 | 0 | 1;
}

const side = (v: number): -1 | 0 | 1 => (v > 0 ? 1 : v < 0 ? -1 : 0);

/** `cued` is the level of a boss trick that was cued and has not fired yet, or null. */
export function doorState(g: WindGauge, cued: number | null): DoorState {
  const open = side(g.level);
  return { open, ajar: open === 0 ? side(g.next || cued || 0) : 0 };
}

export function doorSpot(solid: (x: number, y: number) => boolean): number {
  return airSpot(solid, {
    want: 352,
    from: 288,
    to: 660,
    half: DOOR_W / 2 + 8,
    top: DOOR_TOP - 8,
    bottom: 264,
    floor: DOOR_LOW,
  });
}

/** How far the door has swung: 0 shut, 1 flat against the wall beside the doorway. */
const AJAR = 0.34;
/** It swings this much a millisecond. */
const SWING = 0.004;

export class ScreenDoorView {
  private readonly g: Phaser.GameObjects.Graphics;
  /** What it shows now (also the test hook), null while there is no door. */
  shown: DoorState | null = null;
  private hinge: -1 | 1 = 1;
  private swing = -1;

  constructor(
    scene: Phaser.Scene,
    private readonly x: number,
  ) {
    this.g = scene.add.graphics();
  }

  update(state: DoorState, delta: number): void {
    this.shown = state;
    const to = state.open !== 0 ? 1 : state.ajar !== 0 ? AJAR : 0;
    const want = (state.open || state.ajar || this.hinge) as -1 | 1;
    const step = reducedMotion() || this.swing < 0 ? 2 : SWING * delta;
    // To swing the other way it first falls shut, then its hinges change side.
    if (want !== this.hinge && this.swing > 0 && step < 2) {
      this.swing = Math.max(0, this.swing - step);
      this.draw();
      return;
    }
    if (this.swing === to && want === this.hinge) return;
    this.hinge = want;
    const gap = to - this.swing;
    this.swing = Math.abs(gap) <= step ? to : this.swing + Math.sign(gap) * step;
    this.draw();
  }

  private draw(): void {
    const g = this.g.clear();
    const [l, r] = [this.x - DOOR_W / 2, this.x + DOOR_W / 2];
    const wood = color['acorn-shade'];
    // The step it stands on goes deep into the ground: a crater shows wood, not a floating door.
    g.fillStyle(color.ink, 1).fillRect(l - 9, DOOR_LOW - 8, DOOR_W + 18, 540 - DOOR_LOW + 8);
    g.fillStyle(mix(color['acorn-shade'], color.panel, 0.3), 1);
    g.fillRect(l - 6, DOOR_LOW - 8, DOOR_W + 12, 540 - DOOR_LOW + 8);
    g.lineStyle(2, color.ink, 0.35);
    for (let y = DOOR_LOW + 18; y < 540; y += 26) g.lineBetween(l - 6, y, r + 6, y);
    // The frame and the dark house behind it.
    g.fillStyle(color.ink, 1).fillRect(l - 9, DOOR_TOP - 9, DOOR_W + 18, DOOR_LOW - DOOR_TOP + 9);
    g.fillStyle(color.panel, 1).fillRect(l - 6, DOOR_TOP - 6, DOOR_W + 12, DOOR_LOW - DOOR_TOP);
    g.fillStyle(color.ink, 1).fillRect(l - 2, DOOR_TOP - 2, DOOR_W + 4, DOOR_LOW - DOOR_TOP);
    g.fillStyle(mix(color.ink, color.panel, 0.18), 1);
    g.fillRect(l, DOOR_TOP, DOOR_W, DOOR_LOW - DOOR_TOP);
    // The leaf turns about its hinges: its free edge comes toward us, so it grows as it opens.
    const hx = this.hinge > 0 ? r : l;
    const a = this.swing * Math.PI * 0.82;
    const fx = hx - this.hinge * Math.cos(a) * DOOR_W;
    const grow = Math.sin(a) * 12;
    const at = (u: number, v: number) => {
      const top = DOOR_TOP - grow * u;
      const low = DOOR_LOW + grow * u;
      return { x: hx + (fx - hx) * u, y: top + (low - top) * v };
    };
    const quad = (u0: number, v0: number, u1: number, v1: number, fill: number, line: number) => {
      const pts = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
      g.fillStyle(fill, 1).fillPoints(pts, true);
      if (line > 0) g.lineStyle(line, color.ink, 1).strokePoints(pts, true, true);
    };
    const mesh = mix(color.info, color.panel, 0.62);
    quad(0, 0, 1, 1, wood, 3);
    quad(0.16, 0.06, 0.84, 0.46, mesh, 2);
    quad(0.16, 0.54, 0.84, 1, mesh, 2);
    g.lineStyle(1, color.ink, 0.35);
    for (const k of [0.33, 0.5, 0.67]) {
      const [p, q, s, e] = [at(k, 0.06), at(k, 0.46), at(k, 0.54), at(k, 0.98)];
      g.lineBetween(p.x, p.y, q.x, q.y).lineBetween(s.x, s.y, e.x, e.y);
    }
    const knob = at(0.92, 0.5);
    g.fillStyle(color.ink, 1).fillCircle(knob.x, knob.y, 5);
    g.fillStyle(color.gold, 1).fillCircle(knob.x, knob.y, 3);
    // Creak marks beside the knob of an ajar door.
    if (this.shown?.ajar && this.swing === AJAR) {
      g.lineStyle(3, color.ink, 1);
      for (const k of [0, 1, 2]) {
        const [x0, y0] = [knob.x - this.hinge * 9, knob.y + (k - 1) * 9];
        g.lineBetween(x0, y0, x0 - this.hinge * 10, y0 + (k - 1) * 5);
      }
    }
  }
}
