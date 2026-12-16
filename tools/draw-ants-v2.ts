/**
 * ANTS! Little Adventurer 2.0: master ant art, Gate A proof (R-09).
 *
 *   node tools/draw-ants-v2.ts          writes art/ants-v2/*.svg
 *   node tools/draw-ants-v2.ts --check  fails when art/ants-v2/*.svg is stale
 *
 * The owner picked this direction from the Little Adventurer 2.0 handoff
 * (CHARACTER_ART_SPEC.md). The concept images there are a guide for shape and
 * proportion only: every path here is original geometry written by hand in
 * code, nothing is traced or embedded.
 *
 * GATE A ONLY. This draws four proof frames (Blue side idle, Amber side idle,
 * Blue side aim, Blue hero idle). They are NOT in the atlas or the manifest:
 * the live game still uses art/ants (tools/draw-ants.ts) and
 * ANT_ART_APPROVED stays false. After owner review the same parts draw the
 * full set and replace tools/draw-ants.ts.
 *
 * Anatomy (owner's accepted stylisation): exactly six appendages on the
 * thorax: two expressive front forelimbs with rounded mitten hands, and four
 * walking legs (a middle and a rear pair). Every appendage is one <g> whose
 * id starts with `front-arm-` or `walking-leg-`, so a test can count them.
 *
 * Teams: one character. Blue and Amber differ only in the cap and scarf
 * colour and the badge shape (circle / rounded triangle). The cap, scarf and
 * badge are their own groups, so rivals and unlockables can swap them.
 *
 * Art rules: flat fills, one light and one shade tone, a thick plum `ink`
 * outline with round joins and caps, no gradients or filters. White appears
 * only in the eye catchlights and the badge ring.
 *
 * Colours are var(--token) only. Ant-specific colours (`ant2-*`) live in the
 * ant-only palette art/ants-v2/palette.json, NOT in the global UI theme
 * (src/ui/theme.json). The only theme tokens used are the shared identity
 * colours in the palette's `shared` list (ink outline, white, team colours).
 * resolveAntV2() swaps the ant tokens; tools/build-ui.ts substituteTokens()
 * then resolves the shared ones, as it does for every atlas frame.
 *
 * Aim: a simple gesture (near arm points, far hand a ready fist). There is
 * no held weapon: the game draws none and the frame does not rotate with the
 * aim angle (src/render/sprites.ts), and Gate A adds no renderer.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TEAM_NAMES } from '../src/assets/manifest.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
export const ANT_V2_DIR = join(root, 'art', 'ants-v2');
export const ANT_V2_PALETTE_PATH = join(ANT_V2_DIR, 'palette.json');

export interface AntV2Palette {
  colors: Record<string, string>;
  shared: string[];
}

export function loadAntV2Palette(): AntV2Palette {
  return JSON.parse(readFileSync(ANT_V2_PALETTE_PATH, 'utf8')) as AntV2Palette;
}

/** Replaces the ant-only tokens with their palette colours; theme tokens are left for build-ui. */
export function resolveAntV2(svg: string, palette = loadAntV2Palette()): string {
  return svg.replace(/var\(--(ant2-[a-z0-9-]+)\)/g, (_m, name: string) => {
    const c = palette.colors[name];
    if (!c) throw new Error(`unknown ant token --${name} (art/ants-v2/palette.json)`);
    return c;
  });
}

type Team = (typeof TEAM_NAMES)[number];
type Pt = readonly [number, number];

/** Same frames as the live art (tools/draw-ants.ts, CREATIVE §2): drop-in sizes. */
export const SIDE_FRAME = { w: 140, h: 100 } as const;
export const HERO_FRAME = { w: 120, h: 150 } as const;

const v = (token: string) => `var(--${token})`;
const INK = v('ink');
const BODY = v('ant2-body');
const LIGHT = v('ant2-light');
const SHADE = v('ant2-shade');
const IRIS = v('ant2-iris');
const SCLERA = v('ant2-sclera');
const WHITE = v('meaning-white');
const MOUTH = v('ant2-mouth');
const TONGUE = v('ant2-tongue');
const RIM = v('ant2-rim');

interface TeamLook {
  main: string;
  shade: string;
  badge: 'circle' | 'triangle';
}
export const TEAM_LOOK: Record<Team, TeamLook> = {
  blue: { main: v('team-a'), shade: v('team-a-shade'), badge: 'circle' },
  amber: { main: v('team-b'), shade: v('team-b-shade'), badge: 'triangle' },
};

const r1 = (n: number) => Math.round(n * 100) / 100;
const P = (p: Pt) => `${r1(p[0])} ${r1(p[1])}`;
const poly = (p: readonly Pt[]) => `M${p.map(P).join(' L')}`;
const g = (id: string, body: string, attrs = '') =>
  `<g id="${id}"${attrs ? ` ${attrs}` : ''}>${body}</g>`;

/** Stroke attributes in plum ink with round joins and caps. */
const inked = (w: number) =>
  `stroke="${INK}" stroke-width="${r1(w)}" stroke-linejoin="round" stroke-linecap="round"`;

/**
 * Shapes drawn as one outlined blob: every shape's ink outline first, then
 * every fill, so overlaps merge into one clean silhouette (no inner lines).
 * `shapes` are open element tags without fill or stroke, e.g. `<circle r="3"`.
 * `t` is the visible outline width.
 */
function blob(shapes: readonly string[], fill: string, t: number): string {
  return (
    shapes.map((s) => `${s} fill="${INK}" ${inked(t * 2)}/>`).join('') +
    shapes.map((s) => `${s} fill="${fill}"/>`).join('')
  );
}

/**
 * A jointed insect limb: straight segments with a small round knob at every
 * inner joint, one continuous outline. `w` is the limb width, `t` the outline.
 */
function limb(points: readonly Pt[], fill: string, w: number, t: number): string {
  const d = poly(points);
  const joints = points.slice(1, -1);
  const knob = (r: number, f: string) =>
    joints
      .map((j) => `<circle cx="${r1(j[0])}" cy="${r1(j[1])}" r="${r1(r)}" fill="${f}"/>`)
      .join('');
  return (
    `<path d="${d}" fill="none" ${inked(w + 2 * t)}/>` +
    knob(w * 0.62 + t, INK) +
    `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${r1(w)}" stroke-linejoin="round" stroke-linecap="round"/>` +
    knob(w * 0.62, fill)
  );
}

/** A rounded foot pad. Its outlined bottom sits on `groundY`. */
function foot(
  x: number,
  groundY: number,
  toe: 1 | -1,
  fill: string,
  t: number,
  rx = 6,
  ry = 3.6,
): string {
  const cy = groundY - ry - t / 2;
  return `<ellipse cx="${r1(x + toe * rx * 0.45)}" cy="${r1(cy)}" rx="${rx}" ry="${ry}" fill="${fill}" ${inked(t)}/>`;
}

interface LegDef {
  id: string;
  hip: Pt;
  knee: Pt;
  ankle: Pt;
  toe: 1 | -1;
}

function walkingLeg(l: LegDef, fill: string, w: number, t: number, groundY: number): string {
  return g(
    l.id,
    limb([l.hip, l.knee, l.ankle], fill, w, t) + foot(l.ankle[0], groundY, l.toe, fill, t),
  );
}

type HandKind = 'fist' | 'open' | 'point' | 'hip';

/**
 * A cartoon mitten hand at (x, y), radius r, pointing along `a` degrees
 * (0 = right). fist: palm and thumb lobe. point: fist plus one finger lobe.
 * open: palm, three finger lobes and a thumb. hip: a flat oval resting on the hip.
 */
function hand(
  kind: HandKind,
  x: number,
  y: number,
  r: number,
  a: number,
  fill: string,
  t: number,
): string {
  const rad = (a * Math.PI) / 180;
  const at = (d: number, off: number): Pt => [
    x + Math.cos(rad) * d - Math.sin(rad) * off,
    y + Math.sin(rad) * d + Math.cos(rad) * off,
  ];
  const c = (p: Pt, rr: number) => `<circle cx="${r1(p[0])}" cy="${r1(p[1])}" r="${r1(rr)}"`;
  const e = (p: Pt, rx: number, ry: number, deg: number) =>
    `<ellipse cx="${r1(p[0])}" cy="${r1(p[1])}" rx="${r1(rx)}" ry="${r1(ry)}" transform="rotate(${r1(deg)} ${r1(p[0])} ${r1(p[1])})"`;
  const shapes: string[] = [];
  switch (kind) {
    case 'fist':
      shapes.push(c([x, y], r), c(at(r * 0.15, -r * 0.85), r * 0.42));
      break;
    case 'point':
      shapes.push(
        c([x, y], r),
        e(at(r * 1.25, -r * 0.2), r * 0.85, r * 0.36, a),
        c(at(r * 0.2, -r * 0.85), r * 0.4),
      );
      break;
    case 'open':
      shapes.push(
        e([x, y], r, r * 0.9, a),
        e(at(r * 1.05, -r * 0.62), r * 0.6, r * 0.3, a - 22),
        e(at(r * 1.25, 0), r * 0.62, r * 0.3, a),
        e(at(r * 1.05, r * 0.62), r * 0.58, r * 0.3, a + 22),
        e(at(r * 0.15, r * 1.0), r * 0.45, r * 0.28, a + 70),
      );
      break;
    case 'hip':
      shapes.push(e([x, y], r * 1.15, r * 0.8, a));
      break;
  }
  return blob(shapes, fill, t);
}

/** The team badge: blue circle or amber rounded triangle, white rim, ink keyline. */
function badge(team: Team, cx: number, cy: number, r: number): string {
  const look = TEAM_LOOK[team];
  if (look.badge === 'circle') {
    return g(
      'badge-blue-circle',
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${INK}"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${r1(r * 0.82)}" fill="${WHITE}"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${r1(r * 0.58)}" fill="${look.main}"/>`,
    );
  }
  // Rounded triangle: one path stroked thick then thinner gives the rounded keyline and rim.
  const tri = (s: number) => {
    const p: Pt[] = [0, 1, 2].map((i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
      return [cx + Math.cos(a) * s, cy + 0.14 * r + Math.sin(a) * s];
    });
    return `${poly(p)} Z`;
  };
  return g(
    'badge-amber-rounded-triangle',
    `<path d="${tri(r * 0.66)}" fill="${INK}" stroke="${INK}" stroke-width="${r1(r * 0.8)}" stroke-linejoin="round"/>` +
      `<path d="${tri(r * 0.66)}" fill="${WHITE}" stroke="${WHITE}" stroke-width="${r1(r * 0.44)}" stroke-linejoin="round"/>` +
      `<path d="${tri(r * 0.5)}" fill="${look.main}" stroke="${look.main}" stroke-width="${r1(r * 0.14)}" stroke-linejoin="round"/>`,
  );
}

interface Ell {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
}
const ellTag = (e: Ell) =>
  `<ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}" transform="rotate(${e.rot} ${e.cx} ${e.cy})"`;

/** The gaster: light top, three shade segment bands (clipped), outline, team badge. */
function gaster(
  team: Team,
  e: Ell,
  bands: readonly string[],
  bandW: number,
  light: Ell,
  at: Pt,
  br: number,
  t: number,
): string {
  const tag = ellTag(e);
  return (
    g(
      'gaster',
      `<clipPath id="gaster-clip">${tag}/></clipPath>` +
        `${tag} fill="${BODY}"/>` +
        g(
          'gaster-segments',
          `${ellTag(light)} fill="${LIGHT}"/>` +
            bands
              .map(
                (d) =>
                  `<path d="${d}" fill="none" stroke="${SHADE}" stroke-width="${bandW}" stroke-linecap="round"/>`,
              )
              .join(''),
          'clip-path="url(#gaster-clip)"',
        ) +
        `${tag} fill="none" ${inked(t)}/>`,
    ) + badge(team, at[0], at[1], br)
  );
}

/** One open eye: warm off-white, big warm-brown iris, plum pupil, one small catchlight. */
function eye(
  id: string,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  look: Pt,
  t: number,
): string {
  const ir = Math.min(rx, ry) * 0.78;
  const ix = cx + look[0] * (rx - ir) * 0.9;
  const iy = cy + look[1] * (ry - ir) * 0.9;
  return g(
    id,
    `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="${SCLERA}" ${inked(t)}/>` +
      `<circle cx="${r1(ix)}" cy="${r1(iy)}" r="${r1(ir)}" fill="${IRIS}"/>` +
      `<circle cx="${r1(ix + ir * 0.12)}" cy="${r1(iy + ir * 0.08)}" r="${r1(ir * 0.52)}" fill="${INK}"/>` +
      `<circle cx="${r1(ix - ir * 0.36)}" cy="${r1(iy - ir * 0.4)}" r="${r1(ir * 0.3)}" fill="${WHITE}"/>`,
  );
}

/** A brow: a short thick rounded stroke, separate from the eye. */
const brow = (id: string, a: Pt, c: Pt, b: Pt, t: number) =>
  g(id, `<path d="M${P(a)} Q${P(c)} ${P(b)}" fill="none" ${inked(t)}/>`);

/** An antenna: a gently bent stem and a rounded club tip along its last segment. */
function antenna(
  id: string,
  base: Pt,
  elbow: Pt,
  tip: Pt,
  fill: string,
  w: number,
  t: number,
): string {
  const ang = (Math.atan2(tip[1] - elbow[1], tip[0] - elbow[0]) * 180) / Math.PI;
  const stem = `M${P(base)} Q${P(elbow)} ${P(tip)}`;
  return g(
    id,
    `<path d="${stem}" fill="none" ${inked(w + 2 * t)}/>` +
      `<path d="${stem}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round"/>` +
      `<ellipse cx="${r1(tip[0])}" cy="${r1(tip[1])}" rx="${r1(w * 1.45)}" ry="${r1(w * 0.95)}" transform="rotate(${r1(ang)} ${r1(tip[0])} ${r1(tip[1])})" fill="${fill}" ${inked(t)}/>`,
  );
}

/**
 * The explorer cap in head-local coordinates (head centre 0,0, radius hr),
 * brim forward (+x). `wide` widens the brim for the 3/4 hero view.
 */
function cap(team: Team, hr: number, t: number, wide: boolean): string {
  const look = TEAM_LOOK[team];
  const k = hr / 22;
  const s = (x: number, y: number) => `${r1(x * k)} ${r1(y * k)}`;
  // The cap sits high and tipped back, so the brows and eyes stay clear under the brim.
  const crown = wide
    ? `M${s(-23.5, -11)} C${s(-25, -24)} ${s(-12, -30)} ${s(1, -30)} C${s(14, -30)} ${s(23.5, -24)} ${s(22.5, -12)} Z`
    : `M${s(-23.5, -11)} C${s(-25, -24)} ${s(-12, -31.5)} ${s(1, -31.5)} C${s(14, -31.5)} ${s(23, -24)} ${s(21.5, -15)} Z`;
  const brim = wide
    ? `M${s(3, -14)} C${s(14, -20)} ${s(30, -19)} ${s(36, -12)} C${s(33, -7.5)} ${s(20, -7)} ${s(5, -9)} Z`
    : `M${s(12, -17)} C${s(20, -21)} ${s(30, -20)} ${s(36, -15)} C${s(34, -11.5)} ${s(24, -11)} ${s(12, -11.5)} Z`;
  const top = wide ? -30 : -31.5;
  const seam = `M${s(1, top + 0.5)} Q${s(10, -21)} ${s(11, wide ? -13 : -13.5)}`;
  return g(
    'cap',
    `<path d="${crown}" fill="${look.main}" ${inked(t)}/>` +
      `<path d="${seam}" fill="none" stroke="${look.shade}" stroke-width="${r1(t * 0.55)}" stroke-linecap="round"/>` +
      `<path d="${brim}" fill="${look.shade}" ${inked(t)}/>` +
      `<circle cx="${r1(1 * k)}" cy="${r1(top * k)}" r="${r1(2.6 * k)}" fill="${look.shade}" ${inked(t * 0.6)}/>`,
  );
}

/** The neckerchief: a band and a knotted triangle hanging at the front. */
function scarf(team: Team, band: string, flap: string, t: number, knot?: string): string {
  const look = TEAM_LOOK[team];
  return g(
    'scarf',
    (knot ? `<path d="${knot}" fill="${look.main}" ${inked(t)}/>` : '') +
      `<path d="${flap}" fill="${look.shade}" ${inked(t)}/>` +
      `<path d="${band}" fill="${look.main}" ${inked(t)}/>`,
  );
}

/**
 * A thin warm-cream edge (`ant2-rim`) outside the ink outline, for contrast on
 * very dark and soil-coloured ground without a thicker outline. It is the same
 * markup with every paint set to the rim colour and every stroke widened by
 * 2 x `r`, drawn underneath. Inner detail (clipped bands, eyes, mouth, badge)
 * lies inside the silhouette, so it is dropped, and ids are stripped.
 */
function rim(markup: string, r: number): string {
  const silhouette = markup
    .replace(/<clipPath\b[^>]*>[\s\S]*?<\/clipPath>/g, '')
    .replace(/<g\b[^>]*clip-path="[^"]*"[^>]*>[\s\S]*?<\/g>/g, '')
    .replace(/<g id="(?:badge-|eye-|mouth)[^"]*"[^>]*>[\s\S]*?<\/g>/g, '')
    .replace(/<(path|ellipse|circle|rect)\b[^>]*clip-path="[^"]*"[^>]*\/>/g, '')
    .replace(/\sid="[^"]*"/g, '')
    .replace(/<(path|ellipse|circle|rect)\b([^>]*?)\/>/g, (_m, tag: string, attrs: string) => {
      const sw = /stroke-width="([\d.]+)"/.exec(attrs);
      let a = attrs
        .replace(/fill="(?!none")[^"]*"/, `fill="${RIM}"`)
        .replace(/stroke="[^"]*"/, `stroke="${RIM}"`);
      if (sw) a = a.replace(/stroke-width="[\d.]+"/, `stroke-width="${r1(Number(sw[1]) + 2 * r)}"`);
      else
        a += ` stroke="${RIM}" stroke-width="${r1(2 * r)}" stroke-linejoin="round" stroke-linecap="round"`;
      return `<${tag}${a}/>`;
    });
  return `${g('rim', silhouette)}${markup}`;
}

// ------------------------------------------------------------- side view

const SIDE_T = 4.4; // body outline: 4.4 art px -> 2.6 px at 88 wide, 1.4 px at 48
const LEG_W = 6;
const LEG_T = 1.9; // thin limb outline: more fill shows, so limbs stay apart at 48 px
const SIDE_RIM = 1.8; // the cream edge outside the outline, art px
const GROUND = SIDE_FRAME.h;

export type SidePoseV2 = 'idle' | 'aim';

const SIDE_LEGS: Record<'near' | 'far', LegDef[]> = {
  far: [
    { id: 'walking-leg-rear-far', hip: [65, 66], knee: [50, 74], ankle: [33, 92], toe: -1 },
    { id: 'walking-leg-middle-far', hip: [74, 68], knee: [88, 80], ankle: [101, 92], toe: 1 },
  ],
  near: [
    { id: 'walking-leg-rear-near', hip: [68, 69], knee: [57, 81], ankle: [50, 93], toe: -1 },
    { id: 'walking-leg-middle-near', hip: [77, 70], knee: [83, 83], ankle: [86, 93], toe: 1 },
  ],
};

const HEAD = { x: 99, y: 42, r: 24 };
const HEAD_TILT = -12;
/** The side cap sits this far up the head, leaving forehead room for the brow under the brim. */
const SIDE_CAP_LIFT = 4;

function sideHead(team: Team, pose: SidePoseV2): string {
  const t = SIDE_T;
  const et = t * 0.62;
  const shape = blob(
    [
      `<circle cx="${HEAD.x}" cy="${HEAD.y}" r="${HEAD.r}"`,
      `<ellipse cx="${HEAD.x + 16}" cy="${HEAD.y + 8}" rx="11" ry="9.5"`,
    ],
    BODY,
    t / 2,
  );
  const cheek = `<ellipse cx="${HEAD.x + 7}" cy="${HEAD.y + 11}" rx="4.8" ry="3.1" fill="${LIGHT}"/>`;
  const aiming = pose === 'aim';
  const face = aiming
    ? eye('eye-near', HEAD.x + 12, HEAD.y - 0.5, 8.6, 10, [0.9, 0.15], et) +
      // Aim: a short, nearly flat line (focused), same weight as the idle mouth.
      g(
        'mouth',
        `<path d="M${HEAD.x + 18} ${HEAD.y + 13.5} Q${HEAD.x + 21.5} ${HEAD.y + 14.6} ${HEAD.x + 25} ${HEAD.y + 12.8}" fill="none" ${inked(et * 1.05)}/>`,
      )
    : eye('eye-near', HEAD.x + 12, HEAD.y + 1.2, 8.6, 9.6, [0.75, 0.1], et) +
      // Idle: one small curved ink line (owner request): matches the line
      // language of brow, joints and outline instead of an open, toothy shape.
      g(
        'mouth',
        `<path d="M${HEAD.x + 17} ${HEAD.y + 12.2} Q${HEAD.x + 21} ${HEAD.y + 15.4} ${HEAD.x + 25.5} ${HEAD.y + 11.6}" fill="none" ${inked(et * 1.05)}/>`,
      );
  // The side brow is drawn over the cap edge (a cartoon convention): under the
  // brim there is no room for it at this head size, and the expression must read.
  const browNear = aiming
    ? // Determined: tilted down to the front, low over the eye.
      brow(
        'brow-near',
        [HEAD.x + 5, HEAD.y - 13],
        [HEAD.x + 12.5, HEAD.y - 13],
        [HEAD.x + 20, HEAD.y - 9.5],
        t * 0.7,
      )
    : brow(
        'brow-near',
        [HEAD.x + 6, HEAD.y - 14],
        [HEAD.x + 12.5, HEAD.y - 17],
        [HEAD.x + 19, HEAD.y - 14],
        t * 0.7,
      );
  const capT = `transform="translate(${HEAD.x} ${HEAD.y}) rotate(${HEAD_TILT})"`;
  return `${g('head', shape + cheek)}${face}<g ${capT}><g transform="translate(0 ${-SIDE_CAP_LIFT})">${cap(team, HEAD.r, t, false)}</g></g>${browNear}`;
}

function sideAntennae(pose: SidePoseV2): { far: string; near: string } {
  const w = 3.4;
  const t = 2.3;
  const tr = `transform="translate(${HEAD.x} ${HEAD.y}) rotate(${HEAD_TILT})"`;
  const perk = pose === 'aim' ? 2 : 0; // aiming: antennae lean forward a touch
  return {
    far: `<g ${tr}>${antenna('antenna-far', [-7, -22], [-13, -32], [-2 + perk, -36], SHADE, w, t)}</g>`,
    near: `<g ${tr}>${antenna('antenna-near', [4, -23], [3, -34], [15 + perk, -36], BODY, w, t)}</g>`,
  };
}

const SIDE_SCARF = {
  band: `M77 52 Q89 62 104 62.5 L105 69 Q89 71 75 59 Z`,
  flap: `M93 65 L106 65 L99 77 Z`,
  knot: `M78 54 L67 47 L70 58 Z`,
};

function sideArms(pose: SidePoseV2): { far: string; near: string } {
  const t = LEG_T;
  const w = LEG_W * 0.95;
  if (pose === 'aim') {
    // A simple aiming gesture: the near arm points along the aim, the far hand is a ready fist.
    return {
      far: g(
        'front-arm-far',
        limb(
          [
            [80, 59],
            [96, 67],
            [108, 64],
          ],
          SHADE,
          w,
          t,
        ) + g('hand-far', hand('fist', 111, 63.5, 4.6, -15, SHADE, t / 2)),
      ),
      // The near arm points along the aim.
      near: g(
        'front-arm-near',
        limb(
          [
            [83, 62],
            [99, 72],
            [117, 70],
          ],
          BODY,
          w,
          t,
        ) + g('hand-near', hand('point', 120, 69.5, 4.8, -10, BODY, t / 2)),
      ),
    };
  }
  return {
    far: g(
      'front-arm-far',
      limb(
        [
          [80, 59],
          [98, 66],
          [115, 65],
        ],
        SHADE,
        w,
        t,
      ) + g('hand-far', hand('fist', 118, 65.5, 4.6, -10, SHADE, t / 2)),
    ),
    near: g(
      'front-arm-near',
      limb(
        [
          [83, 62],
          [96, 73],
          [109, 72],
        ],
        BODY,
        w,
        t,
      ) + g('hand-near', hand('fist', 112, 71.5, 4.8, 0, BODY, t / 2)),
    ),
  };
}

function sideSvg(team: Team, pose: SidePoseV2): string {
  const t = SIDE_T;
  const ant = sideAntennae(pose);
  const arms = sideArms(pose);
  const parts = [
    ant.far,
    ...SIDE_LEGS.far.map((l) => walkingLeg(l, SHADE, LEG_W, LEG_T, GROUND)),
    arms.far,
    gaster(
      team,
      { cx: 32, cy: 63, rx: 25, ry: 18, rot: -12 },
      ['M20 40 Q13 63 22 88', 'M32 38 Q26 63 34 90', 'M44 40 Q39 63 46 86'],
      3,
      { cx: 35, cy: 49, rx: 23, ry: 9.5, rot: -14 },
      [25, 62],
      8.2,
      t,
    ),
    g('petiole', `<ellipse cx="57.5" cy="64.5" rx="5" ry="4.4" fill="${BODY}" ${inked(t)}/>`),
    g(
      'thorax',
      `<ellipse cx="72" cy="61" rx="12.5" ry="9.5" transform="rotate(-18 72 61)" fill="${BODY}" ${inked(t)}/>` +
        `<ellipse cx="69" cy="57" rx="5.5" ry="2.4" transform="rotate(-18 69 57)" fill="${LIGHT}"/>`,
    ),
    ...SIDE_LEGS.near.map((l) => walkingLeg(l, BODY, LEG_W, LEG_T, GROUND)),
    sideHead(team, pose),
    ant.near,
    scarf(team, SIDE_SCARF.band, SIDE_SCARF.flap, t * 0.75, SIDE_SCARF.knot),
    arms.near,
  ];
  // Scaled about the bottom centre so the brim and gaster clear the sides; feet stay on the bottom.
  const fit = `translate(70 ${GROUND}) scale(0.94) translate(-70 ${-GROUND})`;
  return wrap(
    SIDE_FRAME,
    `side ${pose}, ${team}`,
    `<g transform="${fit}">${rim(parts.join(''), SIDE_RIM)}</g>`,
  );
}

// ------------------------------------------------------------- hero view

const HERO_T = 3.6;
const HERO_LEG_W = 5.4;
const HERO_LEG_T = 2;
const HERO_RIM = 1.6;

function heroSvg(team: Team): string {
  const t = HERO_T;
  const et = t * 0.7;
  const gy = HERO_FRAME.h;
  const hd = { x: 60, y: 53, r: 28 };
  const w = HERO_LEG_W;
  const lt = HERO_LEG_T;
  const legs = {
    far: [
      { id: 'walking-leg-rear-far', hip: [54, 112], knee: [34, 122], ankle: [21, 144], toe: -1 },
      { id: 'walking-leg-middle-far', hip: [68, 112], knee: [88, 121], ankle: [99, 144], toe: 1 },
    ] as LegDef[],
    near: [
      { id: 'walking-leg-rear-near', hip: [56, 115], knee: [44, 129], ankle: [38, 145], toe: -1 },
      { id: 'walking-leg-middle-near', hip: [66, 115], knee: [77, 129], ankle: [82, 145], toe: 1 },
    ] as LegDef[],
  };
  const tr = `transform="translate(${hd.x} ${hd.y}) rotate(-8)"`;
  const k = hd.r / 22;
  const antW = 4;
  const antT = 2.3;
  const ants = {
    far: antenna(
      'antenna-far',
      [-7 * k, -21 * k],
      [-13 * k, -30 * k],
      [-4 * k, -34.5 * k],
      SHADE,
      antW,
      antT,
    ),
    near: antenna(
      'antenna-near',
      [5 * k, -22 * k],
      [6 * k, -31 * k],
      [16 * k, -33.5 * k],
      BODY,
      antW,
      antT,
    ),
  };
  const fx = hd.x + 3; // the face sits a little right: the head is turned 3/4 to the right
  const smile = `M${fx - 10} ${hd.y + 13} Q${fx} ${hd.y + 16.5} ${fx + 10} ${hd.y + 12} Q${fx + 8.5} ${hd.y + 23} ${fx} ${hd.y + 23} Q${fx - 8.5} ${hd.y + 23} ${fx - 10} ${hd.y + 13} Z`;
  const head =
    g(
      'head',
      `<ellipse cx="${hd.x}" cy="${hd.y}" rx="${hd.r * 1.02}" ry="${hd.r}" fill="${BODY}" ${inked(t)}/>` +
        `<ellipse cx="${fx - 17}" cy="${hd.y + 12}" rx="5" ry="3.2" fill="${LIGHT}"/>` +
        `<ellipse cx="${fx + 17.5}" cy="${hd.y + 12}" rx="4.6" ry="3" fill="${LIGHT}"/>`,
    ) +
    eye('eye-far', fx - 9.5, hd.y, 7.8, 9.6, [0.35, 0.15], et) +
    eye('eye-near', fx + 9.5, hd.y, 8.2, 10, [0.35, 0.15], et) +
    brow('brow-far', [fx - 16, hd.y - 12], [fx - 10, hd.y - 15.5], [fx - 4, hd.y - 13], t * 0.75) +
    brow(
      'brow-near',
      [fx + 4, hd.y - 13],
      [fx + 10, hd.y - 16],
      [fx + 16.5, hd.y - 12.5],
      t * 0.75,
    ) +
    g(
      'mouth',
      `<clipPath id="mouth-clip"><path d="${smile}"/></clipPath>` +
        `<path d="${smile}" fill="${MOUTH}"/>` +
        `<ellipse cx="${fx + 1}" cy="${hd.y + 23}" rx="5" ry="3.8" fill="${TONGUE}" clip-path="url(#mouth-clip)"/>` +
        `<path d="${smile}" fill="none" ${inked(et)}/>`,
    );
  // Left arm (viewer's left): hand on the hip. Right arm: a friendly wave.
  const armL = g(
    'front-arm-far',
    limb(
      [
        [54, 91],
        [38, 87],
        [49, 98],
      ],
      BODY,
      w,
      lt,
    ) + g('hand-far', hand('hip', 51.5, 99.5, 5, 40, BODY, lt / 2)),
  );
  const armR = g(
    'front-arm-near',
    limb(
      [
        [69, 93],
        [88, 92],
        [97, 76],
      ],
      BODY,
      w,
      lt,
    ) + g('hand-near', hand('open', 99, 71, 5.4, -70, BODY, lt / 2)),
  );
  const parts = [
    `<g ${tr}>${ants.far}</g>`,
    ...legs.far.map((l) => walkingLeg(l, SHADE, w, lt, gy)),
    gaster(
      team,
      { cx: 36, cy: 114, rx: 24, ry: 20, rot: 22 },
      ['M14 102 Q32 96 46 84', 'M14 116 Q36 110 54 94', 'M20 130 Q42 124 60 106'],
      3,
      { cx: 32, cy: 100, rx: 20, ry: 9, rot: 22 },
      [30, 116],
      8.4,
      t,
    ),
    g('petiole', `<ellipse cx="54" cy="110" rx="5" ry="4.6" fill="${BODY}" ${inked(t)}/>`),
    g(
      'thorax',
      `<ellipse cx="61" cy="100" rx="12" ry="13.5" fill="${BODY}" ${inked(t)}/>` +
        `<ellipse cx="57" cy="94" rx="4" ry="5.5" fill="${LIGHT}"/>`,
    ),
    ...legs.near.map((l) => walkingLeg(l, BODY, w, lt, gy)),
    armL,
    head,
    `<g ${tr}>${ants.near}${cap(team, hd.r, t, true)}</g>`,
    scarf(team, `M43 77 Q60 85 78 76 L79 83 Q60 93 42 84 Z`, `M54 83 L71 83 L62 98 Z`, t * 0.8),
    armR,
  ];
  // A touch smaller about the feet, so the rim around the antennae clears the top edge.
  const fit = `translate(60 ${gy}) scale(0.985) translate(-60 ${-gy})`;
  return wrap(
    HERO_FRAME,
    `hero idle, ${team}`,
    `<g transform="${fit}">${rim(parts.join(''), HERO_RIM)}</g>`,
  );
}

function wrap(frame: { w: number; h: number }, what: string, body: string): string {
  return (
    `<!-- ANTS! Little Adventurer 2.0 ant (${what}). Gate A proof, not approved (R-09). ` +
    `Original flat vector drawn for this game by tools/draw-ants-v2.ts; do not edit by hand. ` +
    `ant colours: art/ants-v2/palette.json; shared colours: theme.json (DR-088). -->\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.w} ${frame.h}" width="${frame.w}" height="${frame.h}">` +
    `${body}</svg>\n`
  );
}

/** The Gate A proof frames, file name -> SVG text. */
export function antArtV2(): Map<string, string> {
  return new Map([
    ['side-idle-blue.svg', sideSvg('blue', 'idle')],
    ['side-idle-amber.svg', sideSvg('amber', 'idle')],
    ['side-aim-blue.svg', sideSvg('blue', 'aim')],
    ['hero-idle-blue.svg', heroSvg('blue')],
  ]);
}

function main(): void {
  const art = antArtV2();
  if (process.argv.includes('--check')) {
    const stale = [...art].filter(([name, text]) => {
      try {
        return readFileSync(join(ANT_V2_DIR, name), 'utf8') !== text;
      } catch {
        return true;
      }
    });
    if (stale.length > 0) {
      console.error(
        `stale v2 ant art: ${stale.map(([n]) => n).join(', ')} (run node tools/draw-ants-v2.ts)`,
      );
      process.exit(1);
    }
    return;
  }
  mkdirSync(ANT_V2_DIR, { recursive: true });
  for (const [name, text] of art) writeFileSync(join(ANT_V2_DIR, name), text);
  console.log(`v2 ant art: ${art.size} SVGs in art/ants-v2`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
