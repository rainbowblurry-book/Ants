/**
 * The 3D-art ground on screen (OVR-059): the same 12 chunks as TerrainView, painted at `k` px per
 * logical px and shown at 1/k, so edges stay smooth when the camera zooms in.
 */
import type * as Phaser from 'phaser';
import type { Rect, TerrainGrid } from '../sim/terrain';
import { bakeGround, composeGround, type GroundArt, type GroundBake, HD_REACH } from './terrainHd';
import { CHUNK_COLS, CHUNK_H, CHUNK_ROWS, CHUNK_W, chunksOf, clampRect } from './terrainPixels';
import type { BlastCost } from './terrainView';

export class TerrainHdView {
  private chunks: { tex: Phaser.Textures.CanvasTexture; image: ImageData; px: Uint32Array }[] = [];
  private bake: GroundBake;
  readonly images: Phaser.GameObjects.Image[] = [];
  readonly costs: BlastCost[] = [];

  /** `whole` is the level's ground before any shot: a resumed match keeps its turf in place. */
  constructor(
    scene: Phaser.Scene,
    private readonly grid: TerrainGrid,
    whole: TerrainGrid,
    private readonly art: GroundArt,
    private readonly k: number,
    pits: readonly Rect[] = [],
    keyPrefix = 'terrain',
  ) {
    this.bake = bakeGround(whole, art, k, pits);
    for (let row = 0; row < CHUNK_ROWS; row++) {
      for (let col = 0; col < CHUNK_COLS; col++) {
        const key = `${keyPrefix}-${col}-${row}`;
        if (scene.textures.exists(key)) scene.textures.remove(key);
        const tex = scene.textures.createCanvas(key, CHUNK_W * k, CHUNK_H * k);
        if (!tex) throw new Error('terrain: cannot create a canvas texture');
        const image = tex.context.createImageData(CHUNK_W * k, CHUNK_H * k);
        this.chunks.push({ tex, image, px: new Uint32Array(image.data.buffer) });
        this.images.push(
          scene.add
            .image(col * CHUNK_W, row * CHUNK_H, key)
            .setOrigin(0, 0)
            .setScale(1 / k),
        );
      }
    }
    grid.drainDirty();
    this.redraw({ x: 0, y: 0, w: grid.w, h: grid.h });
  }

  private redraw(area: { x: number; y: number; w: number; h: number }): number {
    const r = clampRect(area, this.grid.w, this.grid.h);
    const touched = chunksOf(r);
    for (const { col, row } of touched) {
      const c = this.chunks[row * CHUNK_COLS + col] as (typeof this.chunks)[number];
      const x = Math.max(r.x, col * CHUNK_W);
      const y = Math.max(r.y, row * CHUNK_H);
      const part = {
        x,
        y,
        w: Math.min(r.x + r.w, (col + 1) * CHUNK_W) - x,
        h: Math.min(r.y + r.h, (row + 1) * CHUNK_H) - y,
      };
      composeGround(
        this.grid,
        this.bake,
        this.art.ink,
        part,
        c.px,
        CHUNK_W * this.k,
        col * CHUNK_W,
        row * CHUNK_H,
      );
      const at = [(x - col * CHUNK_W) * this.k, (y - row * CHUNK_H) * this.k] as const;
      c.tex.context.putImageData(c.image, 0, 0, ...at, part.w * this.k, part.h * this.k);
      c.tex.refresh();
      // A piece of empty sky is not drawn at all.
      this.images[row * CHUNK_COLS + col]?.setVisible(c.px.some((v) => v >>> 24 !== 0));
    }
    return touched.length;
  }

  /** Call once per render frame. Returns true when something was redrawn. */
  sync(): boolean {
    const rects = this.grid.drainDirty();
    if (!rects.length) return false;
    const t0 = performance.now();
    const x0 = Math.min(...rects.map((r) => r.x)) - HD_REACH.side;
    const y0 = Math.min(...rects.map((r) => r.y)) - HD_REACH.side;
    const x1 = Math.max(...rects.map((r) => r.x + r.w)) + HD_REACH.side;
    const y1 = Math.max(...rects.map((r) => r.y + r.h)) + HD_REACH.down;
    const n = this.redraw({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    this.costs.push({ ms: performance.now() - t0, chunks: n });
    if (this.costs.length > 64) this.costs.shift();
    return true;
  }

  /** RGBA at one world point as drawn (tests and probes). */
  pixel(x: number, y: number): [number, number, number, number] {
    const col = Math.floor(x / CHUNK_W);
    const row = Math.floor(y / CHUNK_H);
    const c = this.chunks[row * CHUNK_COLS + col];
    if (!c) return [0, 0, 0, 0];
    const px = Math.floor((x - col * CHUNK_W) * this.k);
    const v = c.px[Math.floor((y - row * CHUNK_H) * this.k) * CHUNK_W * this.k + px] ?? 0;
    return [v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24];
  }

  get chunkCount(): number {
    return this.chunks.length;
  }
}
