/**
 * The Battle's backdrop (OVR-055): a pale sky and two far layers per biome, behind the terrain, so
 * the world is no longer a flat cream sheet. A STAND-IN until the biome art of stage 12
 * (CREATIVE §1: 3 parallax layers, paler and with less contrast further back).
 *
 * The sky is ONE flat colour down to HILL_TOP, so shots, aim dots and wind signs stay easy to
 * read. Everything is painted once into one canvas texture (one draw call), from theme colours.
 */
import type * as Phaser from 'phaser';
import { color } from '../ui/theme';
import { mix } from '../ui/tint';

export const BACKDROP_KEY = 'battle-backdrop';
/** No far shape rises above this world y. */
export const HILL_TOP = 206;

const WHITE = color['meaning-white'];
const LEAF = color['move-fill'];
const CREAM = color.panel;

interface Look {
  sky: number;
  far: number;
  near: number;
  /** Small shapes that name the place, standing on the far layer. */
  props: 'leaves' | 'stumps' | 'tents' | 'pines' | 'cottages' | 'trees' | 'porch' | null;
}

const LOOKS: Readonly<Record<number, Look>> = {
  1: { sky: mix(CREAM, color.info, 0.16), far: 0.3, near: 0.42, props: 'leaves' },
  2: { sky: mix(CREAM, color['ant-sweat'], 0.4), far: 0.24, near: 0.34, props: 'stumps' },
  3: { sky: mix(CREAM, color['ink-soft'], 0.2), far: 0.26, near: 0.36, props: 'tents' },
  4: { sky: mix(CREAM, color['ant-sweat'], 0.5), far: 0.28, near: 0.36, props: 'pines' },
  5: { sky: mix(CREAM, color['ant-sweat'], 0.32), far: 0.26, near: 0.38, props: 'cottages' },
  6: { sky: mix(CREAM, color.secondary, 0.22), far: 0.26, near: 0.36, props: 'trees' },
  7: { sky: mix(CREAM, color['ant-sweat'], 0.22), far: 0.16, near: 0.24, props: 'porch' },
};

/** The look of a biome; one with no look of its own yet (Biomes 8 to 10) is plain and warm. */
export function backdropLook(biome: number): Look {
  return LOOKS[biome] ?? { sky: CREAM, far: 0.12, near: 0.18, props: null };
}

const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** The Porch: the house wall in boards, and the porch rail with its posts. */
function porch(c: CanvasRenderingContext2D, look: Look, far: string, near: string): void {
  const white = css(mix(look.sky, WHITE, 0.55));
  c.fillStyle = far;
  c.fillRect(0, HILL_TOP + 6, 960, 540);
  c.fillStyle = css(mix(look.sky, color.acorn, look.far * 0.55));
  for (let y = HILL_TOP + 26; y < 540; y += 24) c.fillRect(0, y, 960, 3);
  c.fillStyle = near;
  c.fillRect(0, HILL_TOP + 6, 960, 4);
  c.fillStyle = white;
  c.fillRect(0, 226, 960, 9);
  c.fillRect(0, 282, 960, 7);
  for (let x = 12; x < 960; x += 34) c.fillRect(x, 226, 8, 60);
}

/** Paints the biome's backdrop behind everything drawn later. */
export function addBackdrop(scene: Phaser.Scene, biome: number): void {
  const tex = scene.textures;
  if (tex.exists(BACKDROP_KEY)) tex.remove(BACKDROP_KEY);
  const canvas = tex.createCanvas(BACKDROP_KEY, 960, 540);
  if (!canvas) return;
  const look = backdropLook(biome);
  const c = canvas.context;
  c.fillStyle = css(look.sky);
  c.fillRect(0, 0, 960, 540);
  const hue =
    biome === 3 ? color.success : look.props && look.props !== 'porch' ? LEAF : color.acorn;
  const far = css(mix(look.sky, hue, look.far));
  const near = css(mix(look.sky, hue, look.near));
  const ridge = (fill: string, y: number, amp: number, len: number, phase: number) => {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(0, 540);
    for (let x = 0; x <= 960; x += 8) c.lineTo(x, y + Math.sin(x / len + phase) * amp);
    c.lineTo(960, 540);
    c.fill();
  };
  const hills = () => {
    ridge(far, 240, 14, 120, 0.6);
    c.fillStyle = css(mix(look.sky, hue, (look.far + look.near) / 2));
    const at = [70, 236, 402, 566, 742, 900];
    at.forEach((x, i) => {
      const y = 262 + (i % 3) * 5;
      const s = 0.8 + (i % 2) * 0.25;
      if (look.props === 'leaves') {
        // A fern: five long leaves fanned from one foot, each its own shape.
        for (const a of [-2.7, -2.1, -1.57, -1.04, -0.44]) {
          const len = 44 * s;
          c.beginPath();
          c.ellipse(
            x + (Math.cos(a) * len) / 2,
            y + 12 + (Math.sin(a) * len) / 2,
            len / 2,
            7 * s,
            a,
            0,
            7,
          );
          c.fill();
        }
      }
      c.beginPath();
      if (look.props === 'stumps') {
        c.rect(x - 20 * s, y - 24 * s, 40 * s, 44);
        c.ellipse(x, y - 24 * s, 20 * s, 6 * s, 0, 0, 7);
      } else if (look.props === 'tents') {
        c.moveTo(x - 46 * s, y + 8);
        c.lineTo(x, y - 46 * s);
        c.lineTo(x + 46 * s, y + 8);
      } else if (look.props === 'pines') {
        for (const [w, dy] of [
          [28, 0],
          [21, -16],
        ] as const) {
          c.moveTo(x - w * s, y + dy * s + 6);
          c.lineTo(x, y + dy * s - 32 * s);
          c.lineTo(x + w * s, y + dy * s + 6);
        }
      } else if (look.props === 'trees') {
        // A round park tree on a short trunk.
        c.rect(x - 4 * s, y - 14 * s, 8 * s, 34);
        c.ellipse(x, y - 28 * s, 26 * s, 22 * s, 0, 0, 7);
      } else if (look.props === 'cottages') {
        c.rect(x - 22 * s, y - 24 * s, 44 * s, 40);
        c.moveTo(x - 30 * s, y - 22 * s);
        c.lineTo(x, y - 48 * s);
        c.lineTo(x + 30 * s, y - 22 * s);
      }
      c.fill();
    });
    ridge(near, 282, 9, 84, 2);
    // Two clouds, low and faint, where no shot is judged against them.
    if (biome !== 3) {
      c.fillStyle = css(mix(look.sky, WHITE, 0.4));
      for (const [x, y, s] of [
        [150, 226, 0.7],
        [820, 222, 0.8],
      ] as const) {
        c.beginPath();
        c.ellipse(x, y, 46 * s, 11 * s, 0, 0, 7);
        c.ellipse(x - 12 * s, y - 8 * s, 20 * s, 14 * s, 0, 0, 7);
        c.fill();
      }
    }
  };
  if (look.props === 'porch') porch(c, look, far, near);
  else hills();
  canvas.refresh();
  scene.add.image(0, 0, BACKDROP_KEY).setOrigin(0, 0);
  scene.events.once('shutdown', () => tex.remove(BACKDROP_KEY));
}
