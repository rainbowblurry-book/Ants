/**
 * The comic panels (DR-111, OVR-054): the approved ants (art/ants-v2, through the shared atlas)
 * over vector scenes in the theme colours, one per panel. Composition follows STORY.md "Comic
 * panels". The art rect is 868x408 with its origin at (0, 0); stage coordinates are art
 * coordinates plus (46, 34). The caption covers up to 560x148 of a bottom corner (art y 236 to
 * 384), so what matters stays out of that corner.
 *
 * Depth is by tone, as in the game: far shapes are pale and have no outline, near props have the
 * ink outline. Humans appear only as giant props (a shoe, a glove, a wheel, a watering can, a door) and
 * never as targets (CREATIVE §1).
 */
import type * as Phaser from 'phaser';
import type { ComicScene } from '../game/comic';
import { image } from './assets';
import { color } from './theme';
import { mix } from './tint';

export const ART = { w: 868, h: 408 } as const;

type G = Phaser.GameObjects.Graphics;
type Pt = { x: number; y: number };
type Pose = 'walk' | 'idle' | 'aim' | 'hop' | 'flip' | 'ko';
type Hero = 'idle' | 'cocky' | 'win' | 'lose';
type Team = 'blue' | 'amber';

const INK = color.ink;
const WHITE = color['meaning-white'];
const LEAF = color['move-fill'];
const LIME = color.heal;
const DEW = color['ant-sweat'];

/**
 * The painter of one panel. Shapes go into a Graphics; placing an ant closes it, so what is
 * painted later lands on top of that ant.
 */
class Panel {
  private cur: G | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layer: Phaser.GameObjects.Container,
  ) {}

  get g(): G {
    if (!this.cur) {
      this.cur = this.scene.add.graphics();
      this.layer.add(this.cur);
    }
    return this.cur;
  }

  /** Any atlas picture; `x, y` is its origin (the feet of an ant). */
  art(
    key: string,
    x: number,
    y: number,
    scale: number,
    flip = false,
    angle = 0,
  ): Phaser.GameObjects.Image {
    const img = image(this.scene, x, y, key);
    img
      .setScale(img.scaleX * scale)
      .setFlipX(flip)
      .setAngle(angle);
    this.layer.add(img);
    this.cur = null;
    return img;
  }

  /** A side-on ant (88x63 at scale 1), on a soft shadow when it stands. */
  ant(team: Team, pose: Pose, x: number, y: number, scale: number, flip = false, angle = 0): void {
    if (pose !== 'hop' && pose !== 'flip')
      this.g.fillStyle(INK, 0.22).fillEllipse(x, y, 70 * scale, 10 * scale);
    this.art(`ant.side.${team}.${pose}`, x, y, scale, flip, angle);
  }

  /** A standing ant (128x160 at scale 1). */
  hero(team: Team, pose: Hero, x: number, y: number, scale: number, flip = false): void {
    this.g.fillStyle(INK, 0.22).fillEllipse(x, y, 96 * scale, 12 * scale);
    this.art(`ant.hero.${team}.${pose}`, x, y, scale, flip);
  }

  poly(pts: readonly Pt[], fill: number, line = 0, stroke: number = INK): void {
    this.g.fillStyle(fill, 1).fillPoints(pts as Phaser.Math.Vector2[], true);
    if (line > 0)
      this.g.lineStyle(line, stroke, 1).strokePoints(pts as Phaser.Math.Vector2[], true, true);
  }

  blob(x: number, y: number, w: number, h: number, fill: number, line = 0): void {
    this.g.fillStyle(fill, 1).fillEllipse(x, y, w, h, 48);
    if (line > 0) this.g.lineStyle(line, INK, 1).strokeEllipse(x, y, w, h, 48);
  }

  box(x: number, y: number, w: number, h: number, r: number, fill: number, line = 0): void {
    this.g.fillStyle(fill, 1).fillRoundedRect(x, y, w, h, r);
    if (line > 0) this.g.lineStyle(line, INK, 1).strokeRoundedRect(x, y, w, h, r);
  }

  /** A thick line with an ink edge and round ends (a twig, a handle, a spoke). */
  rod(x0: number, y0: number, x1: number, y1: number, w: number, fill: number, line = 4): void {
    const g = this.g;
    for (const [t, c] of [
      [w + line * 2, INK],
      [w, fill],
    ] as const) {
      g.lineStyle(t, c, 1).lineBetween(x0, y0, x1, y1);
      g.fillStyle(c, 1)
        .fillCircle(x0, y0, t / 2)
        .fillCircle(x1, y1, t / 2);
    }
  }

  // ------------------------------------------------------------- backdrops

  /** The sky, from `top` to `low` at the height `h`, in thin bands. */
  sky(top: number, low: number, h: number = ART.h): void {
    const n = 32;
    const step = Math.ceil(h / n);
    for (let i = 0; i < n; i++)
      this.g.fillStyle(mix(top, low, i / (n - 1)), 1).fillRect(0, i * step, ART.w, step + 1);
  }

  sun(x: number, y: number, r: number): void {
    for (const [k, a] of [
      [2.1, 0.18],
      [1.5, 0.28],
    ] as const)
      this.g.fillStyle(color.panel, a).fillCircle(x, y, r * k);
    this.g.fillStyle(color.secondary, 1).fillCircle(x, y, r);
  }

  cloud(x: number, y: number, s: number, fill: number = WHITE, alpha = 0.75): void {
    const g = this.g.fillStyle(fill, alpha);
    g.fillRoundedRect(x - 56 * s, y - 12 * s, 112 * s, 26 * s, 13 * s);
    g.fillEllipse(x - 18 * s, y - 14 * s, 54 * s, 44 * s);
    g.fillEllipse(x + 20 * s, y - 10 * s, 44 * s, 34 * s);
  }

  /** A rolling skyline: `h(x)` is its height above the bottom at the art x. */
  ridge(h: (x: number) => number, fill: number, line = 0): void {
    const pts: Pt[] = [];
    for (let x = -12; x <= ART.w + 12; x += 12) pts.push({ x, y: h(x) });
    pts.push({ x: ART.w + 12, y: ART.h + 12 }, { x: -12, y: ART.h + 12 });
    this.poly(pts, fill, line);
  }

  /** Near ground from `y` down: a grassy top edge over `soil`, with an ink line and tufts. */
  ground(y: (x: number) => number, soil: number, top: number, tufts: readonly number[] = []): void {
    this.ridge(y, top, 5);
    this.ridge((x) => y(x) + 24 + Math.sin(x / 23) * 5, soil);
    const deep = mix(soil, INK, 0.18);
    for (let i = 0; i < 16; i++) {
      const x = 30 + ((i * 197) % ART.w);
      const py = y(x) + 48 + ((i * 53) % 90);
      this.g.fillStyle(deep, 1).fillEllipse(x, py, 20 + (i % 3) * 8, 9 + (i % 2) * 4);
    }
    for (const x of tufts) this.tuft(x, y(x) + 4, 1, top);
  }

  tuft(x: number, y: number, s: number, fill: number): void {
    for (const [dx, tip, h] of [
      [-10, -20, 26],
      [0, 2, 40],
      [10, 22, 28],
    ] as const)
      this.poly(
        [
          { x: x + (dx - 6) * s, y },
          { x: x + tip * s, y: y - h * s },
          { x: x + (dx + 6) * s, y },
        ],
        fill,
        3,
      );
  }

  // ------------------------------------------------------------------ props

  /** A real leaf: pointed at both ends, a midrib and side veins. */
  leaf(x: number, y: number, len: number, wide: number, deg: number, fill: number, line = 4): void {
    const a = (deg * Math.PI) / 180;
    const at = (u: number, v: number): Pt => ({
      x: x + u * Math.cos(a) - v * Math.sin(a),
      y: y + u * Math.sin(a) + v * Math.cos(a),
    });
    const half = (k: number) => Math.sin(Math.PI * k ** 0.8) * (wide / 2);
    const up: Pt[] = [];
    const down: Pt[] = [];
    for (let i = 0; i <= 18; i++) {
      const k = i / 18;
      up.push(at(k * len, 0 - half(k)));
      down.unshift(at(k * len, half(k)));
    }
    this.poly([...up, ...down], fill, line);
    // The lower half in shade, then the veins.
    const rib: Pt[] = [at(0, 0), at(len, 0)];
    this.poly([...down, ...rib.slice(0, 1)], mix(fill, INK, 0.12));
    if (line > 0)
      this.g.lineStyle(line, INK, 1).strokePoints([...up, ...down] as never, true, true);
    this.g.lineStyle(3, mix(fill, INK, 0.45), 1);
    const [r0, r1] = [at(len * 0.03, 0), at(len * 0.94, 0)];
    this.g.lineBetween(r0.x, r0.y, r1.x, r1.y);
    for (let i = 1; i < 6; i++) {
      const k = i / 6.5;
      const p = at(k * len, 0);
      for (const s of [-1, 1]) {
        const q = at((k + 0.09) * len, s * half(k + 0.09) * 0.72);
        this.g.lineBetween(p.x, p.y, q.x, q.y);
      }
    }
  }

  /** A flower seen from the front: petals round a centre, no stem. */
  bloom(x: number, y: number, r: number, petal: number, n = 7): void {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 - Math.PI / 2;
      this.blob(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 1.05, r * 1.05, petal, 4);
    }
    this.blob(x, y, r * 1.35, r * 1.35, color.secondary, 4);
  }

  /** The Queen's flower: an open cup of petals; `y` is where she stands. */
  cup(x: number, y: number, s: number, stem: number): void {
    if (stem > 0) {
      this.rod(x, y + 20 * s, x, y + stem, 8 * s, LEAF, 4);
      this.leaf(x, y + stem * 0.7, 64 * s, 26 * s, -28, LEAF);
    }
    for (const [dx, w] of [
      [-52, 58],
      [52, 58],
      [-24, 62],
      [24, 62],
    ] as const)
      this.blob(x + dx * s, y - 4 * s, w * s, 54 * s, color.action, 4);
    this.blob(x, y, 96 * s, 26 * s, color.secondary, 4);
  }

  /** Queen Marigold: a Blue Cap with a gold crown over her cap. */
  queen(x: number, y: number, s: number, flip = false): void {
    this.art('ant.hero.blue.win', x, y, s, flip);
    const cx = x + (flip ? 6 : -6) * s;
    const cy = y - 138 * s;
    const p = (dx: number, dy: number): Pt => ({ x: cx + dx * s, y: cy + dy * s });
    this.poly(
      [p(-24, 0), p(-28, -26), p(-13, -13), p(0, -32), p(13, -13), p(28, -26), p(24, 0)],
      color.gold,
      3,
    );
    this.blob(cx, cy - 7 * s, 9 * s, 9 * s, color.action, 2);
  }

  pot(x: number, y: number, w: number, h: number): void {
    const b = w * 0.36;
    const clay = color['acorn-shade'];
    this.poly(
      [
        { x: x - w / 2, y },
        { x: x + w / 2, y },
        { x: x + b, y: y + h },
        { x: x - b, y: y + h },
      ],
      clay,
      4,
    );
    this.poly(
      [
        { x: x + w * 0.2, y: y + 2 },
        { x: x + w / 2 - 3, y: y + 2 },
        { x: x + b - 3, y: y + h - 3 },
        { x: x + b * 0.45, y: y + h - 3 },
      ],
      mix(clay, INK, 0.2),
    );
    const rim = Math.max(14, h * 0.22);
    this.box(x - w / 2 - 8, y - rim * 0.7, w + 16, rim, 6, color.acorn, 4);
  }

  /** The Queen in her pot, seen from the rim up. `y` is the pot's rim. */
  potQueen(x: number, y: number, w: number, h: number, s: number, flip = false): void {
    this.cup(x, y - 34 * s, s, 0);
    this.queen(x, y - 34 * s, s * 0.8, flip);
    this.rod(x, y - 14 * s, x, y, 8 * s, LEAF, 3);
    this.pot(x, y, w, h);
  }

  stump(x: number, y: number, w: number, h: number): void {
    const bark = color['acorn-shade'];
    const f = w * 0.08;
    this.poly(
      [
        { x: x - w / 2, y },
        { x: x + w / 2, y },
        { x: x + w / 2 + f, y: y + h },
        { x: x - w / 2 - f, y: y + h },
      ],
      bark,
      4,
    );
    this.g.lineStyle(3, mix(bark, INK, 0.4), 1);
    for (const k of [-0.32, -0.12, 0.14, 0.34])
      this.g.lineBetween(x + k * w, y + h * 0.3, x + k * w * 1.1, y + h * 0.86);
    this.blob(x, y, w, w * 0.3, color.acorn, 4);
    this.g.lineStyle(3, bark, 1).strokeEllipse(x, y, w * 0.62, w * 0.18);
    this.g.strokeEllipse(x, y, w * 0.28, w * 0.08);
  }

  mushroom(x: number, y: number, w: number, h: number): void {
    this.poly(
      [
        { x: x - w * 0.14, y: y + 10 },
        { x: x + w * 0.14, y: y + 10 },
        { x: x + w * 0.19, y: y + h },
        { x: x - w * 0.19, y: y + h },
      ],
      color.panel,
      4,
    );
    const pts: Pt[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI + (i / 20) * Math.PI;
      pts.push({ x: x + (Math.cos(a) * w) / 2, y: y + 24 + Math.sin(a) * w * 0.27 });
    }
    this.poly(pts, color.action, 5);
    for (const [dx, dy, r] of [
      [-0.28, 8, 0.11],
      [0.05, -8, 0.13],
      [0.32, 10, 0.09],
    ] as const)
      this.blob(x + dx * w, y + dy, r * w, r * w * 0.6, color.panel, 0);
    this.blob(x, y + 25, w * 1.02, 16, color.panel, 4);
  }

  /** A sunflower head turned to `deg` (0 right, 90 down), with its face. */
  sunHead(x: number, y: number, r: number, deg: number): void {
    const a = (deg * Math.PI) / 180;
    for (const [grow, fill] of [
      [4, INK],
      [0, color.gold],
    ] as const)
      for (let i = 0; i < 16; i++) {
        const p = a + ((i + 0.5) / 16) * Math.PI * 2;
        this.g
          .fillStyle(fill, 1)
          .fillCircle(x + Math.cos(p) * r, y + Math.sin(p) * r, r * 0.3 + grow);
      }
    this.blob(x, y, r * 1.8, r * 1.8, color.gold);
    const fx = x + Math.cos(a) * r * 0.22;
    const fy = y + Math.sin(a) * r * 0.22;
    this.blob(fx, fy, r * 1.6, r * 1.6, color['acorn-cap'], 4);
    for (let i = 0; i < 12; i++) {
      const p = (i / 12) * Math.PI * 2;
      this.g
        .fillStyle(color['acorn-shade'], 1)
        .fillCircle(fx + Math.cos(p) * r * 0.55, fy + Math.sin(p) * r * 0.55, r * 0.07);
    }
  }

  /** Wind: three curls blowing along `dir`. */
  gust(x: number, y: number, len: number, dir: 1 | -1, fill: number = WHITE): void {
    const g = this.g.lineStyle(6, fill, 1);
    for (const [dy, k] of [
      [0, 1],
      [26, 0.7],
      [52, 0.86],
    ] as const) {
      const x1 = x + dir * len * k;
      g.lineBetween(x + dir * dy * 0.4, y + dy, x1, y + dy);
      g.beginPath();
      g.arc(x1, y + dy - 11, 11, Math.PI / 2, dir > 0 ? -Math.PI * 0.75 : Math.PI * 1.75, dir > 0);
      g.strokePath();
    }
  }

  /** Something on a rival's head: `dx, dy` from its feet, for a side-on or standing ant. */
  onHead(kind: 'side' | 'hero', x: number, y: number, s: number, flip: boolean): Pt {
    const d = flip ? -1 : 1;
    return kind === 'side'
      ? { x: x + d * 10 * s, y: y - 54 * s }
      : { x: x + d * 7 * s, y: y - 121 * s };
  }

  /** The Sappers' hard hat: an upturned bottle cap. */
  bottleCap(p: Pt, w: number): void {
    const h = w * 0.36;
    const pts: Pt[] = [
      { x: p.x - w * 0.42, y: p.y - h },
      { x: p.x + w * 0.42, y: p.y - h },
    ];
    for (let i = 0; i <= 8; i++) pts.push({ x: p.x + w * (0.5 - i / 8), y: p.y + (i % 2 ? 5 : 0) });
    this.poly(pts, color.disabled, 3);
    this.g.lineStyle(3, color['disabled-shade'], 1);
    for (const k of [-0.25, 0, 0.25])
      this.g.lineBetween(p.x + k * w, p.y - h + 5, p.x + k * w * 1.1, p.y - 4);
  }
}

// ------------------------------------------------------------------- biome 1

const wave =
  (y: number, amp: number, len: number, ph = 0) =>
  (x: number) =>
    y + Math.sin(x / len + ph) * amp;

function jungle(p: Panel): void {
  p.sky(mix(color.info, WHITE, 0.45), mix(color.secondary, WHITE, 0.55), 330);
  p.ridge(wave(190, 26, 90), mix(LEAF, WHITE, 0.62));
  p.ridge(wave(236, 22, 60, 2), mix(LEAF, WHITE, 0.42));
}

function b1p1(p: Panel): void {
  jungle(p);
  p.sun(604, 66, 32);
  p.cloud(470, 96, 0.8);
  // The anthill: a tall mound with a door, windows and a leaf roof.
  const hill = (x: number) => {
    const k = Math.max(-1, Math.min(1, (x - 290) / 280));
    return 330 - 178 * (0.5 + 0.5 * Math.cos(Math.PI * k));
  };
  p.ridge(hill, color.acorn, 5);
  p.g.fillStyle(mix(color.acorn, INK, 0.14), 1);
  for (let i = 0; i < 12; i++) {
    const x = 130 + ((i * 89) % 340);
    p.g.fillEllipse(x, Math.max(hill(x) + 26, 200 + ((i * 41) % 120)), 26, 10);
  }
  p.box(262, 246, 56, 66, 26, color['acorn-cap'], 4);
  for (const [x, y] of [
    [196, 268],
    [384, 262],
  ] as const) {
    p.blob(x, y, 34, 34, color.secondary, 4);
    p.g
      .lineStyle(3, INK, 1)
      .lineBetween(x - 16, y, x + 16, y)
      .lineBetween(x, y - 16, x, y + 16);
  }
  p.ground(wave(326, 5, 70), color.acorn, LEAF, [30, 470, 560, 850]);
  // The Queen on her flower.
  p.cup(716, 196, 1.15, 160);
  p.queen(716, 192, 0.86, true);
  p.ant('blue', 'hop', 290, 144, 1.35);
  p.ant('blue', 'walk', 98, 330, 1.35);
  p.ant('blue', 'walk', 502, 262, 1.15, true, -14);
  p.ant('blue', 'idle', 206, 338, 1.6, true);
  // Giant leaves hang in from the top.
  p.leaf(-60, 8, 330, 130, 14, LEAF);
  p.leaf(-30, -40, 300, 120, 2, color.success);
  p.leaf(940, -30, 250, 100, 166, LEAF);
  p.leaf(470, -58, 250, 96, 14, color.success);
}

function b1p2(p: Panel): void {
  jungle(p);
  p.leaf(420, -34, 260, 100, 24, LEAF);
  // The branch, with the Leafcutter on it.
  p.rod(520, 226, 900, 190, 26, color['acorn-shade'], 4);
  p.leaf(560, 226, 110, 50, 60, LEAF);
  p.leaf(800, 206, 100, 46, 100, color.success);
  p.hero('amber', 'cocky', 690, 206, 1.14, true);
  // A cut leaf over the shoulder, as Leafcutters do.
  p.leaf(734, 128, 100, 56, -46, LEAF);
  p.g.lineStyle(6, INK, 1);
  for (const [x0, y0, x1, y1] of [
    [566, 60, 584, 76],
    [552, 92, 574, 96],
    [562, 126, 580, 116],
  ] as const)
    p.g.lineBetween(x0, y0, x1, y1);
  p.ground(wave(362, 5, 60, 1), color.acorn, LEAF, [40, 330, 420]);
  p.mushroom(166, 292, 210, 96);
  p.mushroom(292, 330, 76, 44);
  p.hero('blue', 'win', 160, 296, 0.86);
  // The seed, held up like a trophy.
  p.g.lineStyle(4, color.panel, 1);
  // Not the two rays on the left: they would cross his cap.
  for (let k = 2; k < 9; k++) {
    const a = Math.PI + (k / 8) * Math.PI;
    p.g.lineBetween(
      214 + Math.cos(a) * 28,
      196 + Math.sin(a) * 34,
      214 + Math.cos(a) * 42,
      196 + Math.sin(a) * 48,
    );
  }
  p.leaf(214, 218, 48, 36, -90, color.acorn);
}

function b1p3(p: Panel): void {
  jungle(p);
  p.gust(70, 70, 230, 1);
  p.leaf(900, -20, 330, 130, 160, LEAF);
  p.leaf(560, -46, 260, 96, 10, color.success);
  p.ridge(wave(330, 10, 70), LEAF, 5);
  // The seed on its way: a dotted arc to the target far off.
  p.g.fillStyle(WHITE, 1);
  for (let i = 0; i < 8; i++)
    p.g.fillCircle(400 - i * 38, 196 - Math.sin((i / 8) * Math.PI) * 60 + i * 5, 6 - i * 0.35);
  p.rod(84, 280, 84, 340, 8, color['acorn-shade'], 4);
  p.blob(84, 262, 54, 54, WHITE, 5);
  p.blob(84, 262, 26, 26, color.action, 4);
  // Dot, close up, and her twig telescope.
  p.g.fillStyle(INK, 0.2).fillEllipse(680, 372, 260, 26);
  p.art('comic.dot', 690, 226, 1.31, true);
  p.rod(430, 214, 610, 236, 30, color['acorn-shade'], 5);
  p.g.lineStyle(4, mix(color['acorn-shade'], INK, 0.4), 1);
  for (const x of [470, 520, 566])
    p.g.lineBetween(x, 206 + (x - 430) * 0.12, x + 6, 232 + (x - 430) * 0.12);
  p.blob(424, 213, 22, 48, color.acorn, 5);
  p.blob(424, 213, 10, 28, INK);
}

// ------------------------------------------------------------------- biome 2

function clearing(p: Panel): void {
  p.sky(mix(color['ant-sweat'], WHITE, 0.15), mix(color.secondary, WHITE, 0.5), 330);
  p.ridge(wave(212, 14, 120), mix(LEAF, color.secondary, 0.62));
}

function b2p1(p: Panel): void {
  clearing(p);
  p.cloud(420, 54, 0.8);
  // What is left of the jungle, then the stumps.
  p.ridge((x) => 170 + x * 0.42 + Math.sin(x / 26) * 14, mix(LEAF, WHITE, 0.35));
  p.leaf(-60, 20, 280, 120, 16, LEAF);
  p.leaf(-40, -36, 260, 110, 0, color.success);
  p.ground(wave(286, 5, 80), color.acorn, mix(LEAF, color.secondary, 0.35), [330, 420, 850]);
  p.stump(376, 246, 76, 46);
  p.stump(478, 254, 60, 36);
  // The giant sneaker comes down from the top right.
  p.g.fillStyle(INK, 0.28).fillEllipse(694, 300, 330, 34);
  p.box(660, -60, 130, 130, 10, mix(color['team-a'], WHITE, 0.2), 5);
  p.poly(
    [
      { x: 648, y: 40 },
      { x: 806, y: 36 },
      { x: 846, y: 92 },
      { x: 846, y: 168 },
      { x: 536, y: 168 },
      { x: 530, y: 132 },
      { x: 566, y: 108 },
      { x: 616, y: 96 },
    ],
    color.panel,
    5,
  );
  p.poly(
    [
      { x: 806, y: 36 },
      { x: 846, y: 92 },
      { x: 846, y: 166 },
      { x: 778, y: 166 },
    ],
    color.action,
    5,
  );
  for (let i = 0; i < 4; i++)
    p.rod(618 + i * 14, 104 - i * 16, 658 + i * 14, 112 - i * 16, 7, WHITE, 3);
  p.box(520, 164, 336, 34, 14, color.action, 5);
  for (let i = 0; i < 8; i++) p.box(536 + i * 40, 194, 24, 14, 4, color.disabled, 3);
  p.g.lineStyle(5, INK, 0.5);
  for (const x of [560, 640, 730, 810]) p.g.lineBetween(x, 226, x, 252);
  // Tiny ants, bottom left, looking up.
  p.ant('blue', 'idle', 160, 304, 1.05);
  p.ant('blue', 'idle', 76, 312, 0.8);
  p.ant('blue', 'hop', 240, 298, 0.8);
}

function b2p2(p: Panel): void {
  clearing(p);
  p.sun(110, 74, 30);
  p.cloud(270, 80, 0.9);
  p.stump(200, 236, 84, 54);
  p.stump(330, 226, 60, 40);
  p.ground(wave(282, 4, 70), color.acorn, mix(LEAF, color.secondary, 0.35), [60, 420, 860]);
  // The pot waits; the glove brings the flower.
  p.g.fillStyle(INK, 0.22).fillEllipse(640, 386, 250, 24);
  p.pot(640, 268, 196, 116);
  p.g.fillStyle(color['acorn-cap'], 1).fillEllipse(640, 262, 176, 14);
  p.cup(640, 158, 1.05, 92);
  p.queen(640, 156, 0.82);
  // The glove: a sleeve, a palm and four fingers round the stem.
  p.box(774, 136, 130, 122, 20, color.action, 5);
  p.box(690, 146, 116, 104, 40, color.secondary, 5);
  for (let k = 0; k < 3; k++) p.box(622, 178 + k * 25, 104, 28, 14, color.secondary, 4);
  p.box(664, 146, 84, 30, 15, color.secondary, 4);
  p.g.lineStyle(4, INK, 1).lineBetween(790, 146, 790, 250);
  // Two of her ants cannot believe it.
  p.ant('blue', 'idle', 470, 300, 1.1);
  p.ant('blue', 'hop', 372, 292, 0.9);
}

function b2p3(p: Panel): void {
  clearing(p);
  p.sun(70, 60, 30);
  p.cloud(250, 60, 0.9);
  p.cloud(480, 92, 0.6);
  p.stump(420, 220, 60, 40);
  p.ground(wave(276, 5, 90), color.acorn, mix(LEAF, color.secondary, 0.35), [520, 850]);
  // The wheelbarrow, riding off to the right.
  p.rod(470, 150, 590, 182, 10, color['acorn-shade'], 4);
  p.rod(606, 214, 588, 268, 9, color['disabled-shade'], 4);
  p.potQueen(672, 142, 116, 60, 0.72, true);
  p.poly(
    [
      { x: 560, y: 150 },
      { x: 796, y: 150 },
      { x: 752, y: 226 },
      { x: 612, y: 226 },
    ],
    color.info,
    5,
  );
  p.poly(
    [
      { x: 570, y: 168 },
      { x: 784, y: 168 },
      { x: 776, y: 184 },
      { x: 580, y: 184 },
    ],
    color['info-shade'],
  );
  p.blob(772, 246, 64, 64, INK, 0);
  p.blob(772, 246, 40, 40, color.disabled, 4);
  p.blob(772, 246, 12, 12, INK);
  p.g.fillStyle(color.panel, 0.9);
  for (const [x, y, r] of [
    [700, 272, 15],
    [676, 262, 11],
    [724, 262, 10],
  ] as const)
    p.g.fillCircle(x, y, r);
  // The Blue Caps, biggest in front of the picture.
  p.ant('blue', 'walk', 430, 282, 0.95);
  p.ant('blue', 'walk', 322, 298, 1.25);
  p.ant('blue', 'walk', 182, 334, 1.9);
}

function b2p4(p: Panel): void {
  clearing(p);
  p.cloud(330, 60, 0.9);
  p.sun(820, 50, 26);
  p.ground(wave(296, 5, 80), color.acorn, mix(LEAF, color.secondary, 0.35), [350, 440]);
  // The Sappers on their stump, Foreman Chip in front with the toll gate.
  p.stump(676, 168, 280, 140);
  for (const [x, flip] of [
    [576, true],
    [776, true],
  ] as const) {
    p.ant('amber', 'idle', x, 166, 1.15, flip);
    p.bottleCap(p.onHead('side', x, 166, 1.15, flip), 50);
  }
  p.rod(384, 208, 384, 316, 12, color['acorn-shade'], 4);
  p.rod(384, 226, 560, 226, 14, color.panel, 4);
  for (const x of [414, 462, 510]) p.g.fillStyle(color.action, 1).fillRect(x, 219, 24, 14);
  p.hero('amber', 'cocky', 640, 300, 1.12, true);
  p.bottleCap(p.onHead('hero', 640, 300, 1.12, true), 104);
  // Pip answers, on a chip of wood, with a seed.
  p.box(116, 300, 156, 30, 8, color['acorn-shade'], 4);
  p.g.lineStyle(3, mix(color['acorn-shade'], INK, 0.4), 1).lineBetween(130, 314, 250, 314);
  p.hero('blue', 'cocky', 190, 302, 0.88);
  p.leaf(250, 240, 44, 30, -60, color.acorn);
}

// ------------------------------------------------------------------- biome 3

function night(p: Panel): void {
  p.sky(INK, mix(color['ink-soft'], color.action, 0.3), 350);
  for (let i = 0; i < 26; i++) {
    const x = (i * 173 + 40) % ART.w;
    const y = (i * 67 + 18) % 150;
    p.g.fillStyle(color.panel, i % 3 ? 0.55 : 0.95).fillCircle(x, y, i % 4 ? 2 : 3);
  }
}

function tent(p: Panel, x: number, y: number, w: number, h: number, fill: number): void {
  p.g.fillStyle(color.secondary, 0.14).fillEllipse(x, y - h * 0.35, w * 1.5, h * 1.7);
  p.poly(
    [
      { x: x - w / 2, y },
      { x, y: y - h },
      { x: x + w / 2, y },
    ],
    fill,
    5,
  );
  // The lit doorway.
  p.poly(
    [
      { x: x - w * 0.17, y: y - 2 },
      { x, y: y - h * 0.74 },
      { x: x + w * 0.17, y: y - 2 },
    ],
    color.panel,
    4,
  );
  p.g.lineStyle(4, INK, 1).lineBetween(x, y - h, x, y - h - 12);
}

function b3p1(p: Panel): void {
  night(p);
  p.blob(384, 62, 58, 58, color.panel);
  p.blob(398, 54, 48, 48, mix(INK, mix(color['ink-soft'], color.action, 0.3), 0.15));
  p.ridge(wave(196, 18, 70), mix(color.success, INK, 0.62));
  p.ridge(wave(236, 5, 90), mix(color.success, INK, 0.35), 5);
  tent(p, 176, 240, 220, 134, color.gold);
  tent(p, 716, 240, 250, 150, color['team-b']);
  // The campfire.
  p.g.fillStyle(color.secondary, 0.22).fillEllipse(372, 232, 210, 110);
  p.rod(338, 254, 408, 238, 12, color['acorn-shade'], 3);
  p.rod(338, 238, 408, 254, 12, color['acorn-shade'], 3);
  p.leaf(373, 240, 84, 56, -90, color.action);
  p.leaf(373, 238, 52, 32, -90, color.secondary);
  // The camp table with the Queen's pot.
  p.rod(484, 178, 472, 246, 7, color['acorn-shade'], 3);
  p.rod(572, 178, 584, 246, 7, color['acorn-shade'], 3);
  p.potQueen(528, 128, 66, 42, 0.52);
  p.box(462, 168, 132, 14, 5, color.acorn, 4);
  // Heroes peek from the grass, bottom left.
  p.ant('blue', 'idle', 74, 366, 1.3);
  p.ant('blue', 'idle', 182, 372, 1.5);
  const grass = mix(color.success, INK, 0.15);
  p.ridge(wave(356, 4, 30), grass, 4);
  for (let x = 12; x < ART.w; x += 46) p.tuft(x, 362, 0.9, grass);
}

function b3p2(p: Panel): void {
  night(p);
  p.g.fillStyle(color.secondary, 0.2).fillEllipse(420, 400, 760, 300);
  p.ridge(wave(330, 8, 80), mix(color.success, INK, 0.4), 5);
  // The Marauder, close up; the toasted marshmallow on its stick in front of the mouth.
  p.art('comic.rival', 676, 400, 1.28, true);
  const hat = { x: 656, y: 102 };
  p.box(hat.x - 62, hat.y - 44, 124, 62, 24, WHITE, 5);
  p.box(hat.x - 62, hat.y - 6, 124, 24, 12, color.acorn, 5);
  p.rod(-20, 330, 420, 226, 14, color['acorn-shade'], 4);
  p.box(366, 146, 154, 122, 40, WHITE, 5);
  p.g
    .fillStyle(color.acorn, 1)
    .fillRoundedRect(370, 150, 146, 40, { tl: 36, tr: 36, bl: 18, br: 18 });
  p.g
    .fillStyle(color['acorn-shade'], 1)
    .fillEllipse(412, 166, 40, 14)
    .fillEllipse(472, 164, 28, 12);
  // The lick.
  p.poly(
    [
      { x: 652, y: 212 },
      { x: 560, y: 190 },
      { x: 510, y: 198 },
      { x: 500, y: 216 },
      { x: 528, y: 230 },
      { x: 650, y: 226 },
    ],
    color['ant-tongue'],
    4,
  );
  p.g.lineStyle(3, color['ant-mouth'], 1).lineBetween(520, 212, 636, 218);
}

function b3p3(p: Panel): void {
  night(p);
  p.blob(120, 74, 56, 56, color.panel);
  p.ridge(wave(214, 16, 80, 1), mix(color.success, INK, 0.62));
  p.ground(wave(306, 5, 90), mix(color.acorn, INK, 0.45), mix(color.success, INK, 0.3), [30, 560]);
  // The taut canvas, dented where Bruno left it.
  p.g.fillStyle(color.secondary, 0.16).fillEllipse(300, 250, 480, 250);
  p.poly(
    [
      { x: 80, y: 312 },
      { x: 232, y: 212 },
      { x: 284, y: 234 },
      { x: 336, y: 234 },
      { x: 388, y: 212 },
      { x: 520, y: 312 },
    ],
    color.gold,
    5,
  );
  p.poly(
    [
      { x: 270, y: 310 },
      { x: 310, y: 252 },
      { x: 350, y: 310 },
    ],
    color.panel,
    4,
  );
  p.g.lineStyle(5, color.panel, 1);
  for (const [x, dx] of [
    [270, -10],
    [310, 0],
    [350, 10],
  ] as const)
    p.g.lineBetween(x, 222, x + dx, 200);
  p.ant('blue', 'flip', 312, 192, 1.35);
  // Dot watches from a stump.
  p.stump(716, 186, 128, 130);
  p.ant('blue', 'aim', 716, 184, 1.5, true);
}

// ------------------------------------------------------------------- biome 4

function trail(p: Panel): void {
  p.sky(mix(DEW, WHITE, 0.1), mix(color.secondary, WHITE, 0.4), 320);
  p.ridge(wave(184, 30, 110), mix(LEAF, WHITE, 0.6));
  p.ridge(wave(222, 16, 70, 1), mix(LEAF, color.secondary, 0.45));
}

function b4p1(p: Panel): void {
  trail(p);
  p.sun(96, 60, 28);
  p.cloud(270, 72, 0.9);
  // The dirt trail with its ruts.
  p.ground(wave(292, 4, 90), color.acorn, mix(color.acorn, color.secondary, 0.35), []);
  p.g.lineStyle(6, mix(color.acorn, INK, 0.3), 1).lineBetween(0, 330, ART.w, 326);
  // The bike: two wheels, a frame, handlebars and the basket.
  const wheel = (x: number, y: number, r: number) => {
    p.g.lineStyle(16, INK, 1).strokeCircle(x, y, r);
    p.g.lineStyle(3, color.disabled, 1);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      p.g.lineBetween(x, y, x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8));
    }
    p.blob(x, y, 18, 18, color['disabled-shade'], 3);
  };
  wheel(500, 220, 72);
  wheel(748, 220, 72);
  p.rod(500, 220, 552, 110, 10, color.action, 4);
  p.rod(500, 220, 620, 222, 10, color.action, 4);
  p.rod(620, 222, 552, 110, 10, color.action, 4);
  p.rod(552, 118, 700, 106, 10, color.action, 4);
  p.rod(620, 222, 706, 114, 10, color.action, 4);
  p.rod(748, 220, 698, 80, 10, color.action, 4);
  p.box(518, 88, 70, 20, 10, INK);
  p.rod(698, 80, 668, 62, 8, color['disabled-shade'], 3);
  p.potQueen(766, 90, 70, 40, 0.48);
  p.poly(
    [
      { x: 712, y: 80 },
      { x: 822, y: 80 },
      { x: 808, y: 140 },
      { x: 726, y: 140 },
    ],
    color['acorn-shade'],
    4,
  );
  p.g.lineStyle(3, INK, 0.6);
  for (const x of [738, 760, 782, 802]) p.g.lineBetween(x, 82, x - (x - 767) * 0.2, 138);
  p.g.lineBetween(716, 100, 818, 100).lineBetween(720, 120, 814, 120);
  p.g.fillStyle(color.panel, 0.9);
  for (const [x, y, r] of [
    [404, 282, 18],
    [376, 270, 13],
    [426, 264, 12],
  ] as const)
    p.g.fillCircle(x, y, r);
  // Tiny heroes run behind; the dust is theirs.
  p.ant('blue', 'walk', 306, 292, 1.0);
  p.ant('blue', 'walk', 200, 290, 1.0);
  p.ant('blue', 'hop', 98, 284, 1.0);
}

function b4p2(p: Panel): void {
  trail(p);
  p.cloud(620, 60, 1);
  p.sun(800, 60, 26);
  const soil = mix(color.acorn, color.secondary, 0.35);
  p.ground(wave(206, 4, 90), color.acorn, soil, []);
  p.tuft(820, 208, 1.2, LEAF);
  p.tuft(48, 210, 1.1, LEAF);
  // The puddle: a rim of mud, then the water with the sky and the ants in it.
  p.blob(330, 306, 640, 176, color['acorn-shade'], 5);
  p.blob(330, 310, 600, 150, mix(DEW, color.info, 0.25), 4);
  p.g.fillStyle(WHITE, 0.45).fillEllipse(150, 330, 120, 12).fillEllipse(470, 352, 150, 10);
  // Pip and Dot on the far edge, and their reflections.
  for (const [x, flip] of [
    [110, false],
    [214, false],
  ] as const) {
    const img = `ant.side.blue.${x > 200 ? 'idle' : 'aim'}`;
    p.art(img, x, 240, 1.1, !flip, 180).setAlpha(0.4);
  }

  p.ant('blue', 'aim', 110, 232, 1.2);
  p.ant('blue', 'idle', 214, 232, 1.2);
  // Bruno goes in.
  p.ant('blue', 'flip', 408, 262, 1.75, false, 20);
  p.blob(410, 282, 190, 34, mix(DEW, WHITE, 0.35), 4);
  for (const [x, y, dx, dy] of [
    [326, 270, -34, -52],
    [350, 262, -14, -84],
    [470, 262, 26, -80],
    [496, 272, 46, -48],
  ] as const) {
    p.poly(
      [
        { x: x - 12, y },
        { x: x + dx, y: y + dy },
        { x: x + 12, y },
      ],
      mix(DEW, WHITE, 0.35),
      4,
    );
    p.blob(x + dx * 1.3, y + dy * 1.2, 14, 18, mix(DEW, WHITE, 0.35), 3);
  }
}

function pebbleHat(p: Panel, at: Pt, w: number): void {
  p.blob(at.x, at.y - w * 0.16, w, w * 0.58, color.disabled, 4);
  p.g
    .fillStyle(color['disabled-shade'], 1)
    .fillEllipse(at.x + w * 0.16, at.y - w * 0.06, w * 0.5, w * 0.2);
  p.g
    .lineStyle(3, INK, 1)
    .lineBetween(at.x - w * 0.2, at.y - w * 0.3, at.x - w * 0.06, at.y - w * 0.16);
}

function b4p3(p: Panel): void {
  trail(p);
  p.sun(110, 66, 30);
  p.cloud(760, 60, 0.9);
  const mud = mix(color.acorn, color.secondary, 0.3);
  p.ground(wave(268, 4, 90), color.acorn, mud, [24, 846]);
  // The boot print they guard: a sole and a heel with its tread.
  const deep = mix(color['acorn-shade'], INK, 0.2);
  p.blob(476, 322, 420, 104, deep, 5);
  p.blob(168, 330, 170, 86, deep, 5);
  p.g.fillStyle(mix(deep, color.acorn, 0.45), 1);
  for (let i = 0; i < 6; i++) p.g.fillRoundedRect(326 + i * 54, 296 + (i % 2) * 8, 30, 46, 8);
  for (let i = 0; i < 2; i++) p.g.fillRoundedRect(118 + i * 54, 308, 34, 42, 8);
  for (const [x, y, s, flip] of [
    [196, 296, 0.96, false],
    [664, 292, 0.96, true],
    [786, 322, 0.96, true],
  ] as const) {
    p.hero('amber', 'win', x, y, s, flip);
    pebbleHat(p, p.onHead('hero', x, y, s, flip), 76);
  }
  // Sergeant Gravel, bigger, in front.
  p.hero('amber', 'cocky', 432, 356, 1.14);
  const at = p.onHead('hero', 432, 356, 1.14, false);
  pebbleHat(p, at, 108);
  p.g.lineStyle(5, color.gold, 1);
  for (const k of [0, 1, 2]) {
    const y = at.y - 6 - k * 9;
    p.g.lineBetween(at.x - 18, y, at.x, y - 8).lineBetween(at.x, y - 8, at.x + 18, y);
  }
}

// ------------------------------------------------------------------- biome 5

function garden(p: Panel): void {
  p.sky(mix(DEW, WHITE, 0.2), mix(color.secondary, WHITE, 0.6), 320);
  p.ridge(wave(200, 16, 120), mix(LEAF, WHITE, 0.55));
}

function cottage(p: Panel, x: number, y: number, s: number, roof: number): void {
  const wall = mix(color.panel, WHITE, 0.3);
  const line = mix(INK, WHITE, 0.35);
  p.g.fillStyle(wall, 1).fillRect(x - 44 * s, y - 54 * s, 88 * s, 60 * s);
  p.poly(
    [
      { x: x - 58 * s, y: y - 52 * s },
      { x, y: y - 104 * s },
      { x: x + 58 * s, y: y - 52 * s },
    ],
    mix(roof, WHITE, 0.25),
    3,
    line,
  );
  p.g.fillStyle(mix(roof, WHITE, 0.25), 1).fillRect(x + 22 * s, y - 100 * s, 14 * s, 30 * s);
  p.g
    .fillStyle(mix(color['acorn-shade'], WHITE, 0.2), 1)
    .fillRect(x - 10 * s, y - 34 * s, 22 * s, 40 * s);
  p.g.fillStyle(color.secondary, 1).fillRect(x - 36 * s, y - 36 * s, 18 * s, 18 * s);
  p.g.fillRect(x + 20 * s, y - 36 * s, 18 * s, 18 * s);
}

function b5p1(p: Panel): void {
  garden(p);
  p.cloud(420, 48, 0.8);
  cottage(p, 380, 216, 1, color.action);
  cottage(p, 520, 210, 0.8, color.info);
  p.ridge(wave(222, 5, 60), mix(LEAF, color.secondary, 0.3));
  p.ground(wave(292, 5, 80), color['acorn-shade'], LEAF, [330, 850]);
  // The giant watering can, pouring from the top right.
  p.g.lineStyle(20, INK, 1).strokeEllipse(836, 60, 120, 150);
  p.g.lineStyle(11, color['info-shade'], 1).strokeEllipse(836, 60, 120, 150);
  p.box(690, -20, 150, 146, 18, color.info, 5);
  p.g.fillStyle(color['info-shade'], 1).fillRoundedRect(696, 82, 138, 16, 6);
  p.poly(
    [
      { x: 692, y: 62 },
      { x: 692, y: 108 },
      { x: 590, y: 82 },
      { x: 600, y: 56 },
    ],
    color.info,
    5,
  );
  p.poly(
    [
      { x: 610, y: 46 },
      { x: 588, y: 100 },
      { x: 560, y: 100 },
      { x: 584, y: 36 },
    ],
    color.disabled,
    5,
  );
  for (let i = 0; i < 44; i++) {
    const x = 566 - ((i * 61) % 540);
    const y = 110 + ((i * 47) % 170);
    if ((x < 316 && y > 120) || y < 110 + (566 - x) * 0.1) continue;
    p.g.lineStyle(5, mix(DEW, color.info, 0.45), 1).lineBetween(x + 8, y - 20, x, y);
  }
  // Heroes under a leaf umbrella.
  p.ant('blue', 'idle', 96, 322, 1.5);
  p.ant('blue', 'idle', 226, 326, 1.5);
  p.rod(164, 160, 164, 330, 8, LEAF, 4);
  p.leaf(4, 176, 320, 104, -3, LEAF);
}

function aphid(p: Panel, x: number, y: number, s: number): void {
  p.g.fillStyle(INK, 0.2).fillEllipse(x, y + 1, 64 * s, 9 * s);
  p.g.lineStyle(4 * s, INK, 1);
  for (const d of [-16, -2, 12]) p.g.lineBetween(x + d * s, y - 14 * s, x + (d - 4) * s, y);
  p.g.lineBetween(x + 26 * s, y - 36 * s, x + 40 * s, y - 52 * s);
  p.g.lineBetween(x + 20 * s, y - 38 * s, x + 26 * s, y - 56 * s);
  p.blob(x - 4 * s, y - 26 * s, 60 * s, 42 * s, LIME, 4);
  p.blob(x + 24 * s, y - 26 * s, 30 * s, 28 * s, LIME, 4);
  p.g.fillStyle(WHITE, 1).fillCircle(x + 29 * s, y - 29 * s, 6 * s);
  p.g.fillStyle(INK, 1).fillCircle(x + 31 * s, y - 29 * s, 3.2 * s);
  p.g.fillStyle(mix(LIME, LEAF, 0.5), 1).fillEllipse(x - 14 * s, y - 34 * s, 12 * s, 7 * s);
}

function strawHat(p: Panel, at: Pt, w: number): void {
  p.blob(at.x, at.y, w, w * 0.24, color.secondary, 4);
  p.box(at.x - w * 0.27, at.y - w * 0.32, w * 0.54, w * 0.32, w * 0.12, color.secondary, 4);
  p.g.fillStyle(color.action, 1).fillRect(at.x - w * 0.26, at.y - w * 0.1, w * 0.52, w * 0.08);
}

function b5p2(p: Panel): void {
  garden(p);
  p.sun(70, 64, 28);
  cottage(p, 210, 212, 0.9, color['team-b']);
  // The picket fence, then the bed.
  for (let x = 300; x < 880; x += 34)
    p.poly(
      [
        { x, y: 250 },
        { x, y: 168 },
        { x: x + 11, y: 154 },
        { x: x + 22, y: 168 },
        { x: x + 22, y: 250 },
      ],
      mix(color.panel, WHITE, 0.5),
      3,
    );
  p.g.fillStyle(mix(color.panel, WHITE, 0.3), 1).fillRect(296, 192, 580, 10);
  p.ground(wave(252, 5, 80), color['acorn-shade'], LEAF, [40, 250, 850]);
  aphid(p, 86, 262, 1.15);
  aphid(p, 200, 266, 1.35);
  aphid(p, 330, 262, 1.2);
  aphid(p, 448, 270, 1.0);
  // Rancher Rosa with her twig, and a hand behind her.
  p.ant('amber', 'walk', 796, 260, 1.25, true);
  strawHat(p, p.onHead('side', 796, 260, 1.25, true), 74);
  p.rod(520, 118, 620, 216, 8, color['acorn-shade'], 3);
  p.leaf(520, 118, 40, 22, -120, LEAF, 3);
  p.hero('amber', 'cocky', 650, 304, 1.18, true);
  strawHat(p, p.onHead('hero', 650, 304, 1.18, true), 138);
}

function b5p3(p: Panel): void {
  garden(p);
  p.cloud(110, 60, 0.8);
  cottage(p, 60, 214, 0.8, color.action);
  p.ridge(wave(236, 5, 60), mix(LEAF, color.secondary, 0.3));
  p.gust(150, 60, 150, 1);
  // Three heads, all turned to the wind.
  for (const [x, y, r] of [
    [420, 116, 50],
    [586, 84, 58],
    [762, 124, 52],
  ] as const) {
    p.rod(x, y, x, 408, 13, LEAF, 4);
    p.leaf(x, y + 120, 90, 40, -24, LEAF);
    p.leaf(x, y + 146, 90, 40, 204, LEAF);
    p.sunHead(x, y, r, -12);
  }
  p.ridge(wave(352, 5, 80), LEAF, 5);
  // Dot, close up, points at them.

  // The elbow stays above the caption card.
  p.rod(200, 340, 296, 288, 13, color['ant-body'], 4);
  p.rod(296, 288, 316, 246, 13, color['ant-body'], 4);
  p.rod(316, 246, 332, 210, 7, color['ant-body'], 4);
  p.blob(316, 246, 30, 30, color['ant-body'], 4);
  p.art('comic.dot', 146, 290, 1.07);
}

// ------------------------------------------------------------------- biome 6

const NAPKIN = mix(color.panel, WHITE, 0.55);
const GRAPE = mix(color['ink-soft'], color.action, 0.35);

/** A picnic blanket in checks, from `y` down, its rows wider the nearer they are. */
function checks(p: Panel, y: (x: number) => number, cloth: number = color.action): void {
  p.ridge(y, NAPKIN, 5);
  let top = 0;
  for (let r = 0; r < 7; r++) {
    const h = 20 + r * 9;
    const w = 46 + r * 16;
    for (let i = -10; i < 12; i++) {
      if ((i + r) % 2 !== 0) continue;
      const at = (x: number, dy: number): Pt => ({ x, y: y(x) + dy });
      const [a, b] = [434 + i * w, 434 + (i + 1) * w];
      const [c, d] = [434 + i * (w + 16), 434 + (i + 1) * (w + 16)];
      if (b < -90 || a > ART.w + 90) continue;
      const t = Math.max(5, top);
      p.poly([at(a, t), at(b, t), at(d, top + h), at(c, top + h)], mix(cloth, WHITE, 0.25));
    }
    top += h;
  }
}

function park(p: Panel): void {
  p.sky(mix(color.info, WHITE, 0.5), mix(color.secondary, WHITE, 0.55), 300);
  p.ridge(wave(176, 14, 110), mix(LEAF, WHITE, 0.6));
  for (const [x, s] of [
    [60, 1],
    [250, 0.8],
    [820, 1.1],
  ] as const) {
    p.g.fillStyle(mix(color['acorn-shade'], WHITE, 0.4), 1).fillRect(x - 6 * s, 130, 12 * s, 60);
    p.blob(x, 116, 96 * s, 82 * s, mix(LEAF, WHITE, 0.46));
  }
}

/** One slice of bread: a crust round a soft crumb. */
function bread(p: Panel, x: number, y: number, w: number, h: number): void {
  p.box(x - w / 2, y, w, h, h * 0.42, color['acorn-shade'], 4);
  p.g
    .fillStyle(mix(color.secondary, WHITE, 0.45), 1)
    .fillRoundedRect(x - w / 2 + 7, y + 6, w - 14, h - 12, h * 0.3);
}

/** A sandwich tower standing on `y`: bread, lettuce, cheese, tomato, bread … */
function sandwichTower(p: Panel, x: number, y: number, w: number, n: number): void {
  let at = y;
  const slice = w * 0.17;
  for (let i = 0; i < n; i++) {
    at -= slice;
    bread(p, x, at, w, slice);
    if (i === n - 1) break;
    const fill = [LIME, color.secondary, color.action][i % 3] as number;
    at -= slice * 0.5;
    const pts: Pt[] = [
      { x: x - w * 0.53, y: at },
      { x: x + w * 0.53, y: at },
    ];
    for (let k = 0; k <= 10; k++)
      pts.push({ x: x + w * (0.55 - k * 0.11), y: at + slice * (k % 2 ? 0.75 : 0.45) });
    p.poly(pts, fill, 4);
  }
}

/** A napkin flag on a toothpick. */
function napkinFlag(p: Panel, x: number, y: number, h: number, dir: 1 | -1): void {
  p.rod(x, y, x, y - h, 5, color.acorn, 3);
  p.poly(
    [
      { x, y: y - h },
      { x: x + dir * h * 0.72, y: y - h + h * 0.12 },
      { x: x + dir * h * 0.52, y: y - h * 0.72 },
      { x: x + dir * h * 0.72, y: y - h * 0.46 },
      { x, y: y - h * 0.5 },
    ],
    color['team-b'],
    4,
  );
}

function b6p1(p: Panel): void {
  park(p);
  p.sun(150, 58, 28);
  p.cloud(320, 60, 0.9);
  // The castle: three towers on the blanket's far dunes.
  sandwichTower(p, 452, 236, 104, 4);
  sandwichTower(p, 700, 236, 104, 4);
  sandwichTower(p, 576, 240, 158, 5);
  napkinFlag(p, 576, 58, 44, 1);
  checks(p, wave(228, 9, 120, 0.4));
  // The Queen's pot, set down beside it.
  p.potQueen(812, 178, 66, 62, 0.5, true);
  // The heroes, jaws dropped.
  p.hero('blue', 'lose', 232, 372, 1.04);
  p.hero('blue', 'win', 96, 384, 1.18);
}

/** A bandit's napkin over the lower face, tied behind the head. `p0` is the top of its head. */
function mask(p: Panel, p0: Pt, s: number, dir: 1 | -1): void {
  const at = (dx: number, dy: number): Pt => ({ x: p0.x + dir * dx * s, y: p0.y + dy * s });
  p.poly([at(-13, 18), at(19, 18), at(21, 27), at(5, 41), at(-10, 30)], color.action, 3);
  p.poly([at(-12, 18), at(-27, 13), at(-23, 25)], color.action, 3);
  for (const [dx, dy] of [
    [-2, 24],
    [10, 24],
    [4, 32],
  ] as const) {
    const q = at(dx, dy);
    p.g.fillStyle(WHITE, 1).fillCircle(q.x, q.y, 2.6 * s);
  }
}

function b6p2(p: Panel): void {
  park(p);
  p.cloud(560, 52, 0.9);
  sandwichTower(p, 118, 214, 118, 3);
  checks(p, wave(206, 5, 120), color.info);
  // Speed lines behind them.
  p.g.lineStyle(6, WHITE, 1);
  for (const [x, y, w] of [
    [596, 300, 60],
    [604, 336, 44],
    [250, 150, 70],
    [262, 182, 46],
  ] as const)
    p.g.lineBetween(x, y, x + w, y);
  // The look-out in front, then two with the grape on their backs.
  p.ant('amber', 'walk', 400, 226, 1.1);
  mask(p, p.onHead('side', 400, 226, 1.1, false), 1.1, 1);
  p.ant('amber', 'walk', 690, 364, 1.35);
  mask(p, p.onHead('side', 690, 364, 1.35, false), 1.35, 1);
  p.ant('amber', 'walk', 806, 364, 1.35);
  mask(p, p.onHead('side', 806, 364, 1.35, false), 1.35, 1);
  p.rod(726, 172, 760, 146, 7, color['acorn-shade'], 3);
  p.leaf(752, 152, 62, 30, -14, LEAF, 4);
  p.blob(718, 222, 172, 132, GRAPE, 5);
  p.blob(700, 208, 120, 84, mix(GRAPE, WHITE, 0.18));
  p.g.fillStyle(WHITE, 0.85).fillEllipse(676, 188, 36, 20);
}

function b6p3(p: Panel): void {
  park(p);
  // The kite, high on the right, and its string across the panel.
  p.poly(
    [
      { x: 742, y: 20 },
      { x: 806, y: 74 },
      { x: 768, y: 142 },
      { x: 700, y: 80 },
    ],
    color.secondary,
    5,
  );
  p.poly(
    [
      { x: 742, y: 20 },
      { x: 806, y: 74 },
      { x: 752, y: 78 },
    ],
    color.action,
    4,
  );
  p.poly(
    [
      { x: 752, y: 78 },
      { x: 768, y: 142 },
      { x: 700, y: 80 },
    ],
    color.info,
    4,
  );
  checks(p, wave(262, 5, 120));
  p.g.lineStyle(9, INK, 1).lineBetween(752, 80, 512, 420);
  p.g.lineStyle(4, WHITE, 1).lineBetween(752, 80, 512, 420);
  // Its twang.
  for (const [x, y] of [
    [690, 168],
    [650, 224],
  ] as const) {
    p.g.lineStyle(5, INK, 1);
    p.g.lineBetween(x - 30, y - 16, x - 18, y - 32).lineBetween(x + 22, y + 22, x + 34, y + 6);
  }
  p.gust(36, 22, 130, 1);
  p.gust(470, 186, 110, 1);
  // Pip leans into it; the others lift off.
  p.ant('blue', 'hop', 156, 330, 1.35, true, 16);
  p.ant('blue', 'flip', 786, 330, 1.35, false, 24);
  p.hero('blue', 'cocky', 322, 388, 1.16);
}

// ------------------------------------------------------------------- biome 7

/** The house wall in boards, down to `low`. */
function boards(p: Panel, low: number): void {
  const wall = mix(color.info, WHITE, 0.62);
  p.g.fillStyle(wall, 1).fillRect(0, 0, ART.w, low);
  p.g.fillStyle(mix(wall, INK, 0.12), 1);
  for (let y = 30; y < low; y += 34) p.g.fillRect(0, y, ART.w, 4);
}

/** Deck planks from `y` down, their joints running toward the viewer. */
function deck(p: Panel, y: number): void {
  const wood = color.acorn;
  p.g.fillStyle(wood, 1).fillRect(0, y, ART.w, ART.h - y);
  p.g.lineStyle(5, INK, 1).lineBetween(0, y, ART.w, y);
  p.g.lineStyle(4, mix(wood, INK, 0.42), 1);
  for (let i = -8; i <= 8; i++) p.g.lineBetween(434 + i * 70, y + 3, 434 + i * 150, ART.h);
}

function b7p1(p: Panel): void {
  boards(p, 262);
  // The door at the top of the steps.
  p.g.fillStyle(INK, 1).fillRect(494, -10, 160, 142);
  p.g.fillStyle(color['acorn-shade'], 1).fillRect(500, -10, 148, 138);
  p.g.fillStyle(mix(color.info, color.panel, 0.55), 1).fillRect(520, -10, 108, 110);
  p.blob(634, 78, 14, 14, color.gold, 3);
  // Three wooden steps.
  for (const [x, y, w] of [
    [452, 126, 420],
    [410, 168, 470],
    [368, 212, 520],
  ] as const) {
    p.g.fillStyle(mix(color['acorn-shade'], INK, 0.2), 1).fillRect(x + 8, y, w, 52);
    p.box(x, y, w + 60, 18, 6, color.acorn, 4);
  }
  deck(p, 256);
  p.potQueen(812, 116, 84, 52, 0.62, true);
  // The giant mat, bristles up.
  const mat = mix(color['acorn-shade'], color.secondary, 0.3);
  p.poly(
    [
      { x: -20, y: 280 },
      { x: 312, y: 280 },
      { x: 286, y: 420 },
      { x: -20, y: 420 },
    ],
    mat,
    5,
  );
  p.g.lineStyle(4, INK, 1);
  for (let x = 4; x < 310; x += 13) p.g.lineBetween(x, 281, x + ((x * 7) % 5) - 2, 268);
  p.g.lineStyle(5, mix(mat, INK, 0.35), 1).strokeRoundedRect(-30, 300, 310, 150, 14);
  // The Queen's postcard has landed in front of them.
  p.poly(
    [
      { x: 186, y: 150 },
      { x: 312, y: 128 },
      { x: 326, y: 204 },
      { x: 200, y: 226 },
    ],
    NAPKIN,
    5,
  );
  p.poly(
    [
      { x: 196, y: 158 },
      { x: 250, y: 149 },
      { x: 260, y: 206 },
      { x: 206, y: 215 },
    ],
    mix(DEW, color.info, 0.3),
  );
  p.blob(228, 188, 26, 26, color.gold, 3);
  p.g.lineStyle(4, INK, 1);
  for (const k of [0, 1, 2]) p.g.lineBetween(268 + k * 2, 158 + k * 14, 306 + k * 2, 151 + k * 14);
  p.hero('blue', 'cocky', 92, 356, 1.14);
  p.ant('blue', 'aim', 222, 372, 1.4);
}

function b7p2(p: Panel): void {
  boards(p, ART.h + 10);
  // The jamb on the right, the door's edge in front of the dark hall.
  p.g.fillStyle(mix(INK, color.panel, 0.12), 1).fillRect(330, 0, 420, ART.h);
  p.box(740, -20, 160, 460, 4, color.panel, 6);
  p.box(610, -20, 96, 460, 4, color['acorn-shade'], 6);
  p.g.lineStyle(4, mix(color['acorn-shade'], INK, 0.3), 1);
  for (const x of [632, 654, 680]) p.g.lineBetween(x, 0, x - 4, ART.h);
  // The hinge: two leaves on a barrel, five screws, one drop of rust.
  const brass = mix(color.gold, INK, 0.12);
  p.box(622, 92, 92, 196, 12, brass, 6);
  p.box(742, 92, 92, 196, 12, brass, 6);
  for (let i = 0; i < 5; i++)
    p.box(706, 84 + i * 43, 46, 40, 10, i % 2 ? brass : mix(brass, WHITE, 0.25), 5);
  p.blob(729, 78, 34, 24, mix(brass, WHITE, 0.25), 5);
  for (const [x, y] of [
    [662, 126],
    [662, 190],
    [662, 254],
    [794, 126],
    [794, 190],
    [794, 254],
  ] as const) {
    p.blob(x, y, 28, 28, color.disabled, 4);
    p.g.lineStyle(4, INK, 1).lineBetween(x - 8, y - 5, x + 8, y + 5);
  }
  p.blob(729, 312, 18, 28, color['acorn-shade'], 4);
  // The creak: a wobbly line from the hinge, wilder the further it gets.
  const pts: Pt[] = [];
  for (let x = 592; x >= 40; x -= 6) {
    const k = (592 - x) / 552;
    pts.push({ x, y: 126 + Math.sin(k * 46) * (8 + k * 46) });
  }
  const line = (w: number, c: number) =>
    p.g.lineStyle(w, c, 1).strokePoints(pts as never, false, false);
  line(18, INK);
  line(9, color.secondary);
}

/** A bowtie with a button for its knot, at the neck of a rival. */
function bowtie(p: Panel, x: number, y: number, w: number): void {
  for (const s of [-1, 1])
    p.poly(
      [
        { x, y },
        { x: x + s * w * 0.55, y: y - w * 0.28 },
        { x: x + s * w * 0.55, y: y + w * 0.28 },
      ],
      color.action,
      3,
    );
  p.blob(x, y, w * 0.4, w * 0.4, color.info, 3);
  for (const s of [-1, 1]) p.g.fillStyle(INK, 1).fillCircle(x + s * w * 0.07, y, w * 0.035);
}

/** A slingshot: a forked twig, a band and a seed in it. */
function slingshot(p: Panel, x: number, y: number, s: number, dir: 1 | -1): void {
  const wood = color['acorn-shade'];
  p.rod(x, y, x, y - 34 * s, 7 * s, wood, 3);
  p.rod(x, y - 34 * s, x - 16 * s, y - 62 * s, 6 * s, wood, 3);
  p.rod(x, y - 34 * s, x + 16 * s, y - 62 * s, 6 * s, wood, 3);
  const q: Pt = { x: x - dir * 34 * s, y: y - 50 * s };
  p.g.lineStyle(4, INK, 1);
  p.g.lineBetween(x - 16 * s, y - 60 * s, q.x, q.y).lineBetween(x + 16 * s, y - 60 * s, q.x, q.y);
  p.blob(q.x, q.y, 20 * s, 15 * s, color.secondary, 3);
}

function b7p3(p: Panel): void {
  boards(p, 262);
  // The screen door behind them, wide open.
  p.g.fillStyle(INK, 1).fillRect(330, 14, 216, 250);
  p.g.fillStyle(mix(INK, color.panel, 0.16), 1).fillRect(340, 24, 196, 240);
  p.poly(
    [
      { x: 540, y: 24 },
      { x: 676, y: -10 },
      { x: 676, y: 292 },
      { x: 540, y: 262 },
    ],
    color['acorn-shade'],
    5,
  );
  p.poly(
    [
      { x: 562, y: 40 },
      { x: 654, y: 20 },
      { x: 654, y: 262 },
      { x: 562, y: 244 },
    ],
    mix(color.info, color.panel, 0.55),
    4,
  );
  deck(p, 262);
  for (const [x, y, s, flip] of [
    [176, 318, 1.0, false],
    [700, 314, 1.0, true],
  ] as const) {
    p.hero('amber', 'cocky', x, y, s, flip);
    bowtie(p, x + (flip ? 6 : -6) * s, y - 62 * s, 46 * s);
    slingshot(p, x + (flip ? -66 : 66) * s, y - 14 * s, 1.1, flip ? -1 : 1);
  }
  // One is still bowing.
  p.ant('amber', 'idle', 806, 360, 1.3, true, -14);
  // Lady Latch, bigger, in front, with a key for a headpiece.
  p.hero('amber', 'cocky', 432, 372, 1.2);
  const at = p.onHead('hero', 432, 372, 1.2, false);
  for (const [w, c] of [
    [17, INK],
    [9, color.gold],
  ] as const) {
    p.g.lineStyle(w, c, 1).lineBetween(at.x, at.y + 4, at.x, at.y - 34);
    p.g.strokeCircle(at.x, at.y - 46, 13);
    p.g.lineBetween(at.x, at.y - 6, at.x + 15, at.y - 6);
    p.g.lineBetween(at.x, at.y - 20, at.x + 12, at.y - 20);
  }
  bowtie(p, 425, 298, 60);
}

const DRAW: Record<ComicScene, (p: Panel) => void> = {
  b1p1,
  b1p2,
  b1p3,
  b2p1,
  b2p2,
  b2p3,
  b2p4,
  b3p1,
  b3p2,
  b3p3,
  b4p1,
  b4p2,
  b4p3,
  b5p1,
  b5p2,
  b5p3,
  b6p1,
  b6p2,
  b6p3,
  b7p1,
  b7p2,
  b7p3,
};

/** Paints a panel into `layer` (a Container at the art rect's origin). */
export function drawComicArt(
  scene: Phaser.Scene,
  layer: Phaser.GameObjects.Container,
  id: ComicScene,
): void {
  DRAW[id](new Panel(scene, layer));
}
