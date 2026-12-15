/**
 * STAND-IN comic panels (DR-111): vector scenes drawn from flat theme-colour shapes and ant
 * silhouettes, one per panel. They are NOT the final art (that is 1024x576 SVG per panel, built
 * by the art pipeline in stage 12). Each drawer paints a 868x408 inner art rect whose origin is
 * (0, 0); stage coordinates are art coordinates plus (46, 34).
 *
 * Composition follows STORY.md "Biome 1 · Jungle Home": panel 1 the leaf-roof anthill and the
 * Queen on her flower, panel 2 Pip on a mushroom holding up a seed and an amber Leafcutter on a
 * branch, panel 3 Dot squinting down a twig. Humans never appear as targets (CREATIVE §1).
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

const DRAW: Record<ComicScene, (g: G) => void> = { b1p1: panel1, b1p2: panel2, b1p3: panel3 };

/** Paints the stand-in art of a panel into `g` (a Graphics at the art rect's origin). */
export function drawComicArt(g: G, scene: ComicScene): void {
  DRAW[scene](g);
}
