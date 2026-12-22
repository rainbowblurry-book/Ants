/**
 * Column fields on screen (DR-125, UI.md §4.5; DR-032 pillar 2 "every effect has a visible
 * prop"): dashed teal edges at the zone's limits and chevrons moving the way it pulls. A boss
 * trick that multiplies the pull (DR-053) packs the chevrons `mul` times as close and moves them
 * `mul` times as fast. Drawn behind the terrain, so the zone shows in the open air only.
 *
 * Render only: it reads the wind and never touches the sim.
 */
import type * as Phaser from 'phaser';
import { columnsOf } from '../sim/boss';
import type { WindField } from '../sim/wind';
import { reducedMotion } from '../ui/motion';
import { color } from '../ui/theme';

export interface ColumnZone {
  x: number;
  halfWidth: number;
  dir: 1 | -1;
}

/** What the zones look like now: the active columns and the boss multiplier on them. */
export interface ColumnState {
  zones: ColumnZone[];
  /** 1 without a boss trick. */
  mul: number;
}

/** The columns pulling this turn (DR-032: a vent is off on some turns). */
export function columnState(wind: WindField, tick: number): ColumnState {
  const zones = columnsOf(wind)
    .filter((c) => c.active)
    .map((c) => ({ x: c.spec.x, halfWidth: c.spec.halfWidth, dir: c.spec.dir }));
  return { zones, mul: zones.length > 0 ? (wind.gauge(tick).columnMul ?? 1) : 1 };
}

/** Chevron spacing at ×1, in px; divided by the multiplier. */
export const CHEVRON_GAP = 72;
/** Chevron speed at ×1, in px/s. */
export const CHEVRON_SPEED = 48;
/** The zone reaches above the world, where a high shot still feels it. */
const TOP = -540;
const BOTTOM = 540;
const DASH = 12;
const DASH_GAP = 10;

/** How far the chevrons have moved, wrapped to one gap so the pattern repeats without a jump. */
export function chevronShift(ms: number, mul: number): number {
  const gap = CHEVRON_GAP / mul;
  return ((ms / 1000) * CHEVRON_SPEED * mul) % gap;
}

export class ColumnView {
  private readonly edges: Phaser.GameObjects.Graphics;
  /** One graphics per direction, so an up and a down column can share a level. */
  private readonly chevrons: Record<'up' | 'down', Phaser.GameObjects.Graphics>;
  private key = '';
  /** What is drawn now. */
  shown: ColumnState = { zones: [], mul: 1 };

  constructor(scene: Phaser.Scene) {
    this.edges = scene.add.graphics();
    this.chevrons = { up: scene.add.graphics(), down: scene.add.graphics() };
  }

  update(state: ColumnState, ms: number): void {
    const key = JSON.stringify(state);
    if (key !== this.key) {
      this.key = key;
      this.shown = state;
      this.redraw(state);
    }
    if (state.zones.length === 0) return;
    const shift = reducedMotion() ? 0 : chevronShift(ms, state.mul);
    this.chevrons.up.setY(-shift);
    this.chevrons.down.setY(shift);
  }

  private redraw(state: ColumnState): void {
    const { edges } = this;
    edges.clear().lineStyle(3, color['info-shade'], 1);
    for (const g of [this.chevrons.up, this.chevrons.down])
      g.clear().lineStyle(4, color['info-shade'], 1);
    for (const z of state.zones) {
      for (const x of [z.x - z.halfWidth, z.x + z.halfWidth])
        for (let y = TOP; y < BOTTOM; y += DASH + DASH_GAP) edges.lineBetween(x, y, x, y + DASH);
      const g = z.dir < 0 ? this.chevrons.up : this.chevrons.down;
      const gap = CHEVRON_GAP / state.mul;
      // One gap beyond each end, so the shift never uncovers an empty stretch.
      for (let y = TOP - gap; y <= BOTTOM + gap; y += gap) {
        g.lineBetween(z.x - 14, y, z.x, y + 10 * z.dir);
        g.lineBetween(z.x, y + 10 * z.dir, z.x + 14, y);
      }
    }
  }
}
