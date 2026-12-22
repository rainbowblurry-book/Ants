/**
 * STAND-IN comic panels (DR-111): vector scenes drawn from flat theme-colour shapes and ant
 * silhouettes, one per panel. They are NOT the final art (that is 1024x576 SVG per panel, built
 * by the art pipeline in stage 12). Each drawer paints a 868x408 inner art rect whose origin is
 * (0, 0); stage coordinates are art coordinates plus (46, 34).
 *
 * Composition follows STORY.md "Comic panels". Biome 1: the leaf-roof anthill and the Queen on her
 * flower; Pip on a mushroom holding up a seed and an amber Leafcutter on a branch; Dot squinting
 * down a twig. Biome 2: stumps and a giant sneaker landing over tiny ants; a giant gloved hand
 * lifting the Queen's flower into a clay pot; the pot riding off in a wheelbarrow while the Blue
 * Caps march; Sawdust Sappers in bottle-cap hard hats blocking a stump, Foreman Chip in front.
 * Biome 3: a night camp with glowing tents, a campfire and the pot on a camp table, heroes peeking
 * from the grass; a marshmallow on a stick and a Marauder licking it; Bruno bouncing off the tent
 * canvas. Humans appear only as giant props (a shoe, a glove, a wheelbarrow) and never as
 * targets (CREATIVE §1).
 */
import type * as Phaser from 'phaser';
import type { ComicScene } from '../game/comic';
import { color } from './theme';

export const ART = { w: 868, h: 408 } as const;

type G = Phaser.GameObjects.Graphics;

function blob(g: G, x: number, y: number, rx: number, ry: number, fill: number, line = 4): void {
  g.fillStyle(fill, 1).fillEllipse(x, y, rx * 2, ry * 2);
  g.lineStyle(line, color.ink, 1).strokeEllipse(x, y, rx * 2, ry * 2);
}

/** A side-on ant silhouette: gaster, thorax, head with a team cap, and a leg line. */
function ant(g: G, x: number, y: number, s: number, team: number): void {
  blob(g, x - 16 * s, y, 14 * s, 11 * s, color['ant-body'], 3);
  blob(g, x, y - 2 * s, 9 * s, 8 * s, color['ant-body'], 3);
  blob(g, x + 15 * s, y - 6 * s, 11 * s, 10 * s, color['ant-body'], 3);
  g.fillStyle(team, 1).fillEllipse(x + 15 * s, y - 13 * s, 20 * s, 9 * s);
  g.lineStyle(3, color.ink, 1).strokeEllipse(x + 15 * s, y - 13 * s, 20 * s, 9 * s);
  g.lineStyle(3, color.ink, 1);
  g.lineBetween(x - 6 * s, y + 6 * s, x - 12 * s, y + 18 * s);
  g.lineBetween(x + 4 * s, y + 6 * s, x + 10 * s, y + 18 * s);
}

function leaf(g: G, x: number, y: number, w: number, h: number, fill: number): void {
  blob(g, x, y, w / 2, h / 2, fill, 4);
  g.lineStyle(3, color.ink, 1).lineBetween(x - w / 2 + 8, y, x + w / 2 - 8, y);
}

function panel1(g: G): void {
  g.fillStyle(color.info, 1).fillRect(0, 0, ART.w, ART.h);
  g.fillStyle(color.secondary, 1).fillCircle(760, 80, 44);
  // The leaf roof over the anthill.
  leaf(g, 160, 70, 380, 110, color['move-fill']);
  leaf(g, 470, 50, 340, 100, color.success);
  leaf(g, 700, 150, 300, 90, color['move-fill']);
  // The mound.
  blob(g, 330, 400, 330, 150, color.acorn, 5);
  g.fillStyle(color['acorn-cap'], 1).fillEllipse(330, 300, 90, 70);
  // The Queen on her flower, right of the mound.
  g.lineStyle(6, color.success, 1).lineBetween(640, 400, 640, 270);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    blob(g, 640 + Math.cos(a) * 34, 250 + Math.sin(a) * 34, 20, 20, color.action, 3);
  }
  blob(g, 640, 250, 22, 22, color.secondary, 4);
  // Ants at play: Pip, Bruno, Dot and the Queen.
  ant(g, 150, 330, 1.2, color['team-a']);
  ant(g, 250, 280, 1.5, color['team-a']);
  ant(g, 420, 340, 1.0, color['team-a']);
  ant(g, 640, 226, 0.9, color['team-a']);
}

function panel2(g: G): void {
  g.fillStyle(color.heal, 1).fillRect(0, 0, ART.w, ART.h);
  // The branch at the top right, with the amber Leafcutter on it.
  g.fillStyle(color['acorn-shade'], 1).fillRect(480, 100, 388, 26);
  g.lineStyle(4, color.ink, 1).strokeRect(480, 100, 388, 26);
  ant(g, 700, 92, 1.5, color['team-b']);
  g.lineStyle(5, color.ink, 1).lineBetween(728, 60, 760, 30); // the shaken fist
  blob(g, 764, 26, 9, 9, color['ant-body'], 3);
  // The mushroom: Pip stands on it and holds a seed up.
  g.fillStyle(color.panel, 1).fillRect(150, 300, 50, 120);
  g.lineStyle(4, color.ink, 1).strokeRect(150, 300, 50, 120);
  blob(g, 174, 268, 80, 36, color.action, 5);
  ant(g, 160, 218, 1.4, color['team-a']);
  blob(g, 205, 160, 14, 18, color.acorn, 4); // the seed trophy
  g.lineStyle(5, color.ink, 1).lineBetween(190, 200, 202, 176);
  // Ground.
  g.fillStyle(color['move-fill'], 1).fillRect(0, 372, ART.w, 36);
}

function panel3(g: G): void {
  g.fillStyle(color.info, 1).fillRect(0, 0, ART.w, ART.h);
  // The twig, a long diagonal "telescope".
  g.lineStyle(26, color.ink, 1).lineBetween(130, 330, 560, 150);
  g.lineStyle(18, color['acorn-shade'], 1).lineBetween(130, 330, 560, 150);
  // Dot's big head, close-up, with a squinting eye.
  blob(g, 640, 200, 130, 120, color['ant-body'], 6);
  g.fillStyle(color['team-a'], 1).fillEllipse(640, 108, 190, 64);
  g.lineStyle(6, color.ink, 1).strokeEllipse(640, 108, 190, 64);
  g.fillStyle(color['meaning-white'], 1).fillEllipse(580, 190, 56, 40);
  g.lineStyle(5, color.ink, 1).strokeEllipse(580, 190, 56, 40);
  g.lineStyle(7, color.ink, 1).lineBetween(560, 176, 600, 176); // the squint
  g.fillStyle(color.ink, 1).fillCircle(588, 196, 9);
  g.lineStyle(6, color['ant-mouth'], 1).lineBetween(610, 262, 690, 250);
  // Wind lines, for "watch the wind".
  g.lineStyle(5, color.panel, 1);
  for (let k = 0; k < 3; k++) g.lineBetween(60, 80 + k * 34, 200 - k * 20, 80 + k * 34);
}

function stump(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle(color['acorn-shade'], 1).fillRect(x - w / 2, y, w, h);
  g.lineStyle(4, color.ink, 1).strokeRect(x - w / 2, y, w, h);
  blob(g, x, y, w / 2, w / 6, color.acorn, 4);
  g.lineStyle(2, color.ink, 1).strokeEllipse(x, y, w * 0.5, w / 6);
}

/** The Queen's flower: a stem, six petals and her centre. */
function flower(g: G, x: number, y: number, s: number): void {
  g.lineStyle(6 * s, color.success, 1).lineBetween(x, y + 120 * s, x, y);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    blob(g, x + Math.cos(a) * 30 * s, y + Math.sin(a) * 30 * s, 18 * s, 18 * s, color.action, 3);
  }
  blob(g, x, y, 20 * s, 20 * s, color.secondary, 4);
}

/** A clay pot (rim plus a tapering body). */
function pot(g: G, x: number, y: number, w: number, h: number): void {
  const b = w * 0.38;
  g.fillStyle(color['acorn-shade'], 1).fillTriangle(x - w / 2, y, x + w / 2, y, x + b, y + h);
  g.fillTriangle(x - w / 2, y, x + b, y + h, x - b, y + h);
  g.lineStyle(4, color.ink, 1).lineBetween(x + w / 2, y, x + b, y + h);
  g.lineBetween(x - w / 2, y, x - b, y + h).lineBetween(x - b, y + h, x + b, y + h);
  g.fillStyle(color.acorn, 1).fillRoundedRect(x - w / 2 - 8, y - 18, w + 16, 24, 8);
  g.lineStyle(4, color.ink, 1).strokeRoundedRect(x - w / 2 - 8, y - 18, w + 16, 24, 8);
}

/** A rival with a bottle-cap hard hat (a grey crimped cap over the team cap). */
function sapper(g: G, x: number, y: number, s: number): void {
  ant(g, x, y, s, color['team-b']);
  blob(g, x + 15 * s, y - 17 * s, 13 * s, 6 * s, color.disabled, 3);
}

function b2p1(g: G): void {
  g.fillStyle(color.info, 1).fillRect(0, 0, ART.w, ART.h);
  // The jungle edge: a few trees left, stumps where the rest stood.
  leaf(g, 60, 90, 200, 80, color.success);
  leaf(g, 170, 60, 180, 70, color['move-fill']);
  g.fillStyle(color['move-fill'], 1).fillRect(0, 300, ART.w, 108);
  for (const [x, w] of [
    [330, 70],
    [470, 90],
    [620, 60],
  ] as const)
    stump(g, x, 250, w, 60);
  // The giant sneaker landing from the top right (a human only as a prop).
  g.fillStyle(color.panel, 1).fillRoundedRect(560, 60, 300, 120, 50);
  g.lineStyle(5, color.ink, 1).strokeRoundedRect(560, 60, 300, 120, 50);
  g.fillStyle(color.action, 1).fillRoundedRect(540, 160, 330, 34, 16);
  g.lineStyle(5, color.ink, 1).strokeRoundedRect(540, 160, 330, 34, 16);
  g.fillStyle(color.ink, 0.35).fillEllipse(700, 300, 320, 30);
  // The ants, tiny, at the bottom left on a little mound: Bruno first.
  blob(g, 180, 300, 120, 30, color.acorn, 4);
  ant(g, 150, 270, 0.8, color['team-a']);
  ant(g, 220, 276, 0.6, color['team-a']);
  ant(g, 90, 280, 0.6, color['team-a']);
}

function b2p2(g: G): void {
  g.fillStyle(color.heal, 1).fillRect(0, 0, ART.w, ART.h);
  g.fillStyle(color['move-fill'], 1).fillRect(0, 340, ART.w, 68);
  pot(g, 560, 250, 200, 140);
  // The Queen's flower lifted over the pot, the Queen waving from it.
  flower(g, 560, 120, 1);
  ant(g, 560, 98, 0.9, color['team-a']);
  g.lineStyle(4, color.ink, 1).lineBetween(578, 80, 596, 58);
  // The giant gloved hand holding the stem.
  g.fillStyle(color.secondary, 1).fillRoundedRect(600, 150, 268, 110, 40);
  g.lineStyle(5, color.ink, 1).strokeRoundedRect(600, 150, 268, 110, 40);
  for (let k = 0; k < 3; k++) {
    g.fillStyle(color.secondary, 1).fillRoundedRect(570, 158 + k * 30, 70, 26, 13);
    g.lineStyle(4, color.ink, 1).strokeRoundedRect(570, 158 + k * 30, 70, 26, 13);
  }
}

function b2p3(g: G): void {
  g.fillStyle(color.info, 1).fillRect(0, 0, ART.w, ART.h);
  g.fillStyle(color['move-fill'], 1).fillRect(0, 300, ART.w, 108);
  // The pot rides away in a wheelbarrow (a tray, a wheel, two handles).
  g.fillStyle(color.disabled, 1).fillTriangle(560, 190, 800, 190, 760, 260);
  g.fillTriangle(560, 190, 760, 260, 610, 260);
  g.lineStyle(5, color.ink, 1).lineBetween(560, 190, 800, 190).lineBetween(800, 190, 760, 260);
  g.lineBetween(560, 190, 610, 260).lineBetween(610, 260, 760, 260);
  blob(g, 700, 290, 30, 30, color.ink, 4);
  g.lineStyle(8, color['acorn-shade'], 1).lineBetween(560, 200, 480, 230);
  pot(g, 680, 130, 110, 60);
  flower(g, 680, 50, 0.6);
  // The Blue Caps march after it in a line, low angle, biggest in front.
  ant(g, 110, 330, 1.6, color['team-a']);
  ant(g, 230, 320, 1.3, color['team-a']);
  ant(g, 330, 312, 1.1, color['team-a']);
  ant(g, 410, 306, 0.9, color['team-a']);
}

function b2p4(g: G): void {
  g.fillStyle(color.heal, 1).fillRect(0, 0, ART.w, ART.h);
  g.fillStyle(color['move-fill'], 1).fillRect(0, 300, ART.w, 108);
  // The stump the Sappers block, Foreman Chip in front of it.
  stump(g, 660, 150, 240, 160);
  sapper(g, 580, 140, 1.0);
  sapper(g, 740, 140, 1.0);
  sapper(g, 640, 300, 1.8);
  // Pip on the left, with a seed.
  ant(g, 190, 230, 1.3, color['team-a']);
  g.fillStyle(color['acorn-shade'], 1).fillRect(150, 250, 90, 50);
  g.lineStyle(4, color.ink, 1).strokeRect(150, 250, 90, 50);
  blob(g, 250, 190, 12, 15, color.acorn, 4);
}

function b3p1(g: G): void {
  g.fillStyle(color.ink, 1).fillRect(0, 0, ART.w, ART.h);
  g.fillStyle(color.panel, 1).fillCircle(330, 60, 30);
  for (const [x, y] of [
    [50, 40],
    [440, 50],
    [600, 30],
    [820, 60],
  ] as const)
    g.fillStyle(color.secondary, 1).fillCircle(x, y, 4);
  // The camp sits high in the panel: the caption covers the bottom right.
  g.fillStyle(color['ink-soft'], 1).fillRect(0, 225, ART.w, 183);
  // Glowing tents.
  for (const [x, w] of [
    [150, 200],
    [740, 240],
  ] as const) {
    g.fillStyle(color.secondary, 1).fillTriangle(x - w / 2, 235, x + w / 2, 235, x, 85);
    g.lineStyle(5, color.ink, 1).strokeTriangle(x - w / 2, 235, x + w / 2, 235, x, 85);
  }
  // The campfire.
  g.lineStyle(10, color['acorn-shade'], 1).lineBetween(340, 255, 410, 235);
  g.lineBetween(340, 235, 410, 255);
  blob(g, 375, 215, 26, 36, color.action, 4);
  blob(g, 375, 225, 14, 18, color.secondary, 3);
  // The camp table with the pot.
  g.fillStyle(color.acorn, 1).fillRect(460, 165, 120, 14);
  g.lineStyle(4, color.ink, 1).strokeRect(460, 165, 120, 14);
  g.lineStyle(6, color.acorn, 1);
  g.lineBetween(470, 181, 470, 240).lineBetween(570, 181, 570, 240);
  pot(g, 520, 125, 60, 40);
  flower(g, 520, 75, 0.4);
  // Heroes peeking from the grass.
  for (const x of [60, 150, 240]) {
    blob(g, x, 380, 20, 18, color['ant-body'], 3);
    g.fillStyle(color['team-a'], 1).fillEllipse(x, 366, 34, 14);
    g.lineStyle(3, color.ink, 1).strokeEllipse(x, 366, 34, 14);
  }
  g.fillStyle(color['move-fill'], 1).fillRect(0, 384, ART.w, 24);
}

function b3p2(g: G): void {
  g.fillStyle(color.ink, 1).fillRect(0, 0, ART.w, ART.h);
  // The stick and the marshmallow on it.
  g.lineStyle(14, color['acorn-shade'], 1).lineBetween(0, 380, 380, 180);
  g.fillStyle(color.panel, 1).fillRoundedRect(330, 120, 150, 110, 36);
  g.lineStyle(5, color.ink, 1).strokeRoundedRect(330, 120, 150, 110, 36);
  g.fillStyle(color.acorn, 1).fillRoundedRect(330, 196, 150, 34, 14);
  // The Marauder, big, licking it (a toasted-marshmallow helmet over the team cap).
  blob(g, 640, 210, 120, 110, color['ant-body'], 6);
  g.fillStyle(color['team-b'], 1).fillEllipse(640, 116, 180, 60);
  g.lineStyle(6, color.ink, 1).strokeEllipse(640, 116, 180, 60);
  blob(g, 640, 96, 60, 26, color.acorn, 4);
  g.fillStyle(color['meaning-white'], 1).fillEllipse(600, 190, 44, 44);
  g.lineStyle(5, color.ink, 1).strokeEllipse(600, 190, 44, 44);
  g.fillStyle(color.ink, 1).fillCircle(592, 192, 9);
  g.fillStyle(color['ant-tongue'], 1).fillEllipse(520, 236, 70, 26);
  g.lineStyle(4, color.ink, 1).strokeEllipse(520, 236, 70, 26);
}

function b3p3(g: G): void {
  g.fillStyle(color.ink, 1).fillRect(0, 0, ART.w, ART.h);
  g.fillStyle(color['ink-soft'], 1).fillRect(0, 330, ART.w, 78);
  // The taut tent canvas.
  g.fillStyle(color.action, 1).fillTriangle(240, 340, 640, 340, 440, 170);
  g.lineStyle(6, color.ink, 1).strokeTriangle(240, 340, 640, 340, 440, 170);
  // Bruno in the air over it, with bounce lines.
  ant(g, 300, 160, 1.4, color['team-a']);
  g.lineStyle(4, color.panel, 1);
  for (let k = 0; k < 3; k++) g.lineBetween(280 + k * 30, 200, 270 + k * 30, 226);
  // Dot watching from a stump on the right, above the caption.
  stump(g, 740, 220, 130, 188);
  ant(g, 740, 186, 1.2, color['team-a']);
}

const DRAW: Record<ComicScene, (g: G) => void> = {
  b1p1: panel1,
  b1p2: panel2,
  b1p3: panel3,
  b2p1,
  b2p2,
  b2p3,
  b2p4,
  b3p1,
  b3p2,
  b3p3,
};

/** Paints the stand-in art of a panel into `g` (a Graphics at the art rect's origin). */
export function drawComicArt(g: G, scene: ComicScene): void {
  DRAW[scene](g);
}
