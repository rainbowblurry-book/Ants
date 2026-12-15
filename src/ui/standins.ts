/**
 * STAND-IN art for stage 8 (DR-195): flat vector shapes in the theme colours for the trinkets,
 * stickers, dances and weapon plates that have no drawn art yet. Never final art. Each drawer
 * returns a Container centred on (0, 0) whose content fits a `size` x `size` square.
 *
 * Gold variant (DR-162, J42): `gold` fill, ink outline, and DR-105 twinkle dots (the existing
 * `ui.acorn.twinkle` frame). No white glints (DR-003a).
 */
import type * as Phaser from 'phaser';
import { image } from './assets';
import { color } from './theme';

type Shape = (g: Phaser.GameObjects.Graphics, u: number, fill: number, gold: boolean) => void;

const OUT = 3;

function disc(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, fill: number): void {
  g.fillStyle(fill, 1).fillCircle(x, y, r);
  g.lineStyle(OUT, color.ink, 1).strokeCircle(x, y, r);
}

/** Per trinket: a leaf, a pin with a seed, a coconut, a brass knob. */
const TRINKET_SHAPES: Record<string, Shape> = {
  'trinket.leaf-feather': (g, u, fill) => {
    g.fillStyle(fill, 1).fillEllipse(0, 0, u * 0.5, u * 1.0);
    g.lineStyle(OUT, color.ink, 1).strokeEllipse(0, 0, u * 0.5, u * 1.0);
    g.lineStyle(2, color.ink, 1).lineBetween(0, -u * 0.4, 0, u * 0.45);
  },
  'trinket.seed-pin': (g, u, fill) => {
    g.lineStyle(OUT, color.ink, 1).lineBetween(-u * 0.3, u * 0.35, u * 0.3, -u * 0.35);
    disc(g, -u * 0.15, u * 0.15, u * 0.22, fill);
    g.fillStyle(color['acorn-cap'], 1).fillCircle(-u * 0.15, u * 0.15, u * 0.07);
  },
  'trinket.coconut-charm': (g, u, fill) => {
    disc(g, 0, u * 0.1, u * 0.34, fill);
    g.fillStyle(color['acorn-cap'], 1);
    for (const [x, y] of [
      [-0.1, 0.0],
      [0.1, 0.0],
      [0.0, 0.18],
    ] as const)
      g.fillCircle(x * u, (y + 0.05) * u, u * 0.05);
    g.lineStyle(OUT, color.ink, 1).lineBetween(0, -u * 0.25, 0, -u * 0.45);
  },
  'trinket.brass-doorknob-pin': (g, u, fill) => {
    disc(g, 0, 0, u * 0.36, fill);
    g.fillStyle(color['secondary-shade'], 1).fillCircle(-u * 0.1, -u * 0.1, u * 0.12);
  },
  // Biome 2 and 3 (stage 9 batch 1): a wood chip with its grain, a crimped bottle cap, a
  // marshmallow, a s'more (cracker, marshmallow, cracker).
  'trinket.wood-chip-charm': (g, u, fill) => {
    g.fillStyle(fill, 1).fillRoundedRect(-u * 0.32, -u * 0.22, u * 0.64, u * 0.44, u * 0.12);
    g.lineStyle(OUT, color.ink, 1).strokeRoundedRect(
      -u * 0.32,
      -u * 0.22,
      u * 0.64,
      u * 0.44,
      u * 0.12,
    );
    g.lineStyle(2, color.ink, 1).lineBetween(-u * 0.2, -u * 0.06, u * 0.2, -u * 0.06);
    g.lineBetween(-u * 0.14, u * 0.08, u * 0.16, u * 0.08);
  },
  'trinket.bottle-cap-badge': (g, u, fill) => {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      g.fillStyle(color.ink, 1).fillCircle(
        Math.cos(a) * u * 0.34,
        Math.sin(a) * u * 0.34,
        u * 0.06,
      );
    }
    disc(g, 0, 0, u * 0.32, fill);
    disc(g, 0, 0, u * 0.16, color.panel);
  },
  'trinket.marshmallow-charm': (g, u, fill) => {
    g.fillStyle(fill, 1).fillRoundedRect(-u * 0.26, -u * 0.3, u * 0.52, u * 0.6, u * 0.16);
    g.lineStyle(OUT, color.ink, 1).strokeRoundedRect(
      -u * 0.26,
      -u * 0.3,
      u * 0.52,
      u * 0.6,
      u * 0.16,
    );
    g.lineStyle(2, color.ink, 1).lineBetween(-u * 0.16, -u * 0.12, u * 0.16, -u * 0.12);
  },
  'trinket.smore-pin': (g, u, fill) => {
    for (const [y, h, f] of [
      [-0.3, 0.16, fill],
      [-0.14, 0.24, color.panel],
      [0.1, 0.16, fill],
    ] as const) {
      g.fillStyle(f, 1).fillRoundedRect(-u * 0.32, y * u, u * 0.64, h * u, u * 0.05);
      g.lineStyle(OUT, color.ink, 1).strokeRoundedRect(-u * 0.32, y * u, u * 0.64, h * u, u * 0.05);
    }
  },
};

const TRINKET_FILL: Record<string, number> = {
  'trinket.leaf-feather': color['move-fill'],
  'trinket.seed-pin': color.acorn,
  'trinket.coconut-charm': color['acorn-shade'],
  'trinket.brass-doorknob-pin': color.secondary,
  'trinket.wood-chip-charm': color.acorn,
  'trinket.bottle-cap-badge': color.info,
  'trinket.marshmallow-charm': color.panel,
  'trinket.smore-pin': color['acorn-shade'],
};

/** A trinket icon. `id` may carry the `gold.` prefix. */
export function trinketIcon(
  scene: Phaser.Scene,
  rawId: string,
  size: number,
  goldAlso = false,
): Phaser.GameObjects.Container {
  const gold = goldAlso || rawId.startsWith('gold.');
  const id = rawId.startsWith('gold.') ? rawId.slice(5) : rawId;
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  const shape = TRINKET_SHAPES[id];
  const fill = gold ? color.secondary : (TRINKET_FILL[id] ?? color.disabled);
  if (shape) shape(g, size, fill, gold);
  else disc(g, 0, 0, size * 0.3, fill);
  c.add(g);
  if (gold) {
    for (const [x, y] of [
      [-0.36, -0.34],
      [0.38, 0.3],
    ] as const)
      c.add(
        image(scene, x * size, y * size, 'ui.acorn.twinkle').setDisplaySize(size / 4, size / 4),
      );
  }
  return c;
}

/** A locked or unearned silhouette: flat stone shape, no detail (DR-160, DR-161). */
export function silhouette(scene: Phaser.Scene, size: number): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  g.fillStyle(color.disabled, 1).fillRoundedRect(
    -size * 0.38,
    -size * 0.38,
    size * 0.76,
    size * 0.76,
    size * 0.16,
  );
  c.add(g);
  return c;
}

const STICKER_FILLS = [
  color.action,
  color.info,
  color.secondary,
  color['move-fill'],
  color.acorn,
  color['team-a'],
];

/** A sticker stand-in: a round card with a shape that changes with the slot. */
export function stickerArt(
  scene: Phaser.Scene,
  slot: number,
  size: number,
  gold = false,
): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  const fill = gold ? color.secondary : (STICKER_FILLS[slot % STICKER_FILLS.length] as number);
  disc(g, 0, 0, size * 0.44, color.panel);
  const r = size * 0.28;
  g.fillStyle(fill, 1);
  g.lineStyle(OUT, color.ink, 1);
  switch (slot % 3) {
    case 0:
      g.fillCircle(0, 0, r).strokeCircle(0, 0, r);
      break;
    case 1:
      g.fillRoundedRect(-r, -r, r * 2, r * 2, r * 0.3).strokeRoundedRect(
        -r,
        -r,
        r * 2,
        r * 2,
        r * 0.3,
      );
      break;
    default:
      g.fillTriangle(0, -r, r, r, -r, r).strokeTriangle(0, -r, r, r, -r, r);
  }
  c.add(g);
  if (gold)
    c.add(
      image(scene, size * 0.34, -size * 0.34, 'ui.acorn.twinkle').setDisplaySize(
        size / 4,
        size / 4,
      ),
    );
  return c;
}

/** A dance icon (wiggle: a zigzag, spin: a ring with an arrow, shuffle: two feet, bounce: a hop). */
export function danceIcon(
  scene: Phaser.Scene,
  id: string,
  size: number,
): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  disc(g, 0, 0, size * 0.42, color.panel);
  if (id === 'dance.spin') {
    g.lineStyle(OUT + 1, color.info, 1).beginPath();
    g.arc(0, 0, size * 0.24, 0.3, Math.PI * 1.7, false).strokePath();
    g.fillStyle(color.info, 1).fillTriangle(
      size * 0.26,
      -size * 0.04,
      size * 0.12,
      -size * 0.18,
      size * 0.36,
      -size * 0.2,
    );
  } else if (id === 'dance.shuffle') {
    // Two feet side by side.
    for (const x of [-0.14, 0.14])
      g.fillStyle(color['ant-body'], 1)
        .fillEllipse(x * size, size * 0.08, size * 0.18, size * 0.3)
        .lineStyle(OUT, color.ink, 1)
        .strokeEllipse(x * size, size * 0.08, size * 0.18, size * 0.3);
  } else if (id === 'dance.bounce') {
    // A hop: a ball over a ground line, with an up arrow.
    disc(g, 0, -size * 0.06, size * 0.12, color.action);
    g.lineStyle(OUT, color.ink, 1).lineBetween(-size * 0.24, size * 0.22, size * 0.24, size * 0.22);
    g.lineBetween(size * 0.22, -size * 0.04, size * 0.22, -size * 0.24);
  } else {
    g.lineStyle(OUT + 1, color.action, 1);
    g.beginPath().moveTo(-size * 0.26, size * 0.06);
    g.lineTo(-size * 0.1, -size * 0.1)
      .lineTo(size * 0.06, size * 0.1)
      .lineTo(size * 0.26, -size * 0.06)
      .strokePath();
  }
  c.add(g);
  return c;
}

/** A small padlock for locked cells (DR-161): the existing lock icon. */
export function padlock(scene: Phaser.Scene, size: number): Phaser.GameObjects.Image {
  return image(scene, 0, 0, 'ui.icon.lock').setDisplaySize(size, size).setTint(color['ink-soft']);
}
