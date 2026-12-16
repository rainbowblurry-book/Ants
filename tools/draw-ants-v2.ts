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
 * GATE B: the full set of 24 frames with the same names and sizes as the
 * live art (art/ants, tools/draw-ants.ts): six side poses and four hero
 * poses for each team, and four face tiles. Gate A (side idle, Amber side
 * idle, side aim, hero idle) passed review as the master on 2026-12-16
 * (DR-007b); every other frame is drawn from the same parts and the same
 * proportions. They are NOT in the atlas or the manifest yet: the live game
 * still uses art/ants and ANT_ART_APPROVED stays false until the owner
 * reviews the complete set (Gate C integrates it).
 *
 * Poses are data on one rig (SIDE_POSE, HERO_POSE): limb positions, the
 * face and a few group transforms. There is no animation runtime: the game
 * swaps whole frames as it does today (src/render/sprites.ts).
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
 * aim angle (src/render/sprites.ts), and no renderer is added (DR-007b C7).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FACES, HERO_POSES, SIDE_POSES, type TEAM_NAMES } from '../src/assets/manifest.ts';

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
const TEAMS: readonly Team[] = ['blue', 'amber'];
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
const STAR = v('ant2-star');
const SWEAT = v('ant2-sweat');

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
  /** Where the foot's outlined bottom sits; default the ground. Air poses lift it. */
  footY?: number;
}

function walkingLeg(l: LegDef, fill: string, w: number, t: number, groundY: number): string {
  return g(
    l.id,
    limb([l.hip, l.knee, l.ankle], fill, w, t) +
      foot(l.ankle[0], l.footY ?? groundY, l.toe, fill, t),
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
  irisK = 0.78,
): string {
  const ir = Math.min(rx, ry) * irisK;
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

export type SidePoseV2 = (typeof SIDE_POSES)[number];

/** One front arm: the jointed limb and its mitten hand (kind, centre, radius, angle). */
interface ArmDef {
  pts: readonly Pt[];
  hand: HandKind;
  at: Pt;
  r: number;
  a: number;
}

type SideFace = 'smile' | 'aim' | 'hop' | 'flip' | 'dizzy';
type AntennaDef = readonly [Pt, Pt, Pt];

/**
 * A side pose is data on the one side rig: leg and arm positions, the face,
 * and optional transforms. The body, head, cap, scarf and gaster geometry is
 * shared by every pose, so the character cannot drift between frames.
 */
interface SideSpec {
  legs: { far: LegDef[]; near: LegDef[] };
  arms: { far: ArmDef; near: ArmDef };
  face: SideFace;
  antennae?: { far: AntennaDef; near: AntennaDef };
  /** Moves the body (gaster, petiole, thorax, scarf, head), e.g. the KO slump. */
  body?: string;
  /** Turns the head, cap and antennae inside `body`, e.g. the KO droop. */
  head?: string;
  /** Turns the whole ant, e.g. the back-flip. */
  whole?: string;
  stars?: boolean;
  /** Motion arcs around the ant (the back-flip), drawn behind it and not turned with it. */
  spin?: boolean;
}

const leg = (id: string, hip: Pt, knee: Pt, ankle: Pt, toe: 1 | -1, footY?: number): LegDef =>
  footY === undefined ? { id, hip, knee, ankle, toe } : { id, hip, knee, ankle, toe, footY };

const STAND: SideSpec['legs'] = {
  far: [
    leg('walking-leg-rear-far', [65, 66], [50, 74], [33, 92], -1),
    leg('walking-leg-middle-far', [74, 68], [88, 80], [101, 92], 1),
  ],
  near: [
    leg('walking-leg-rear-near', [68, 69], [57, 81], [50, 93], -1),
    leg('walking-leg-middle-near', [77, 70], [83, 83], [86, 93], 1),
  ],
};
// Walk: the step frame. It swaps with idle every 8 px walked (src/render/sprites.ts),
// so the body stays put and only the legs and arms move. Diagonal pairs swing
// together: near middle and far rear step forward and lift, the other two push back.
const STEP: SideSpec['legs'] = {
  far: [
    leg('walking-leg-rear-far', [65, 66], [53, 72], [43, 89], -1, 97),
    leg('walking-leg-middle-far', [74, 68], [85, 80], [93, 92], 1),
  ],
  near: [
    leg('walking-leg-rear-near', [68, 69], [55, 81], [40, 93], -1),
    leg('walking-leg-middle-near', [77, 70], [90, 79], [99, 89], 1, 97),
  ],
};
// Hop and flip: legs tucked up under the body, feet clear of the ground.
const TUCK: SideSpec['legs'] = {
  far: [
    leg('walking-leg-rear-far', [65, 66], [52, 76], [43, 84], -1, 92),
    leg('walking-leg-middle-far', [74, 68], [87, 77], [92, 85], 1, 93),
  ],
  near: [
    leg('walking-leg-rear-near', [68, 69], [58, 81], [51, 87], -1, 95),
    leg('walking-leg-middle-near', [77, 70], [87, 80], [86, 88], 1, 96),
  ],
};
// KO: the body sinks 6 px and the legs splay out flat; the feet stay on the ground.
const KO_DROP = 6;
/** The back-flip's turning centre in the side frame. */
const FLIP_C: Pt = [80, 47];
const SPLAY: SideSpec['legs'] = {
  far: [
    leg('walking-leg-rear-far', [65, 66 + KO_DROP], [47, 82], [28, 93], -1),
    leg('walking-leg-middle-far', [74, 68 + KO_DROP], [92, 84], [107, 93], 1),
  ],
  near: [
    leg('walking-leg-rear-near', [68, 69 + KO_DROP], [55, 86], [42, 94], -1),
    leg('walking-leg-middle-near', [77, 70 + KO_DROP], [89, 87], [97, 94], 1),
  ],
};

const arm = (pts: readonly Pt[], h: HandKind, at: Pt, r: number, a: number): ArmDef => ({
  pts,
  hand: h,
  at,
  r,
  a,
});

const SIDE_POSE: Record<SidePoseV2, SideSpec> = {
  idle: {
    legs: STAND,
    face: 'smile',
    arms: {
      far: arm(
        [
          [80, 59],
          [98, 66],
          [115, 65],
        ],
        'fist',
        [118, 65.5],
        4.6,
        -10,
      ),
      near: arm(
        [
          [83, 62],
          [96, 73],
          [109, 72],
        ],
        'fist',
        [112, 71.5],
        4.8,
        0,
      ),
    },
  },
  walk: {
    legs: STEP,
    face: 'smile',
    // A small arm swing against the step: far fist forward, near fist back.
    arms: {
      far: arm(
        [
          [80, 59],
          [99, 65],
          [117, 62],
        ],
        'fist',
        [120, 62],
        4.6,
        -14,
      ),
      near: arm(
        [
          [83, 62],
          [94, 74],
          [106, 75],
        ],
        'fist',
        [109, 75],
        4.8,
        5,
      ),
    },
  },
  // A simple aiming gesture: the near arm points along the aim, the far hand is a ready fist.
  aim: {
    legs: STAND,
    face: 'aim',
    antennae: {
      far: [
        [-7, -22],
        [-13, -32],
        [0, -36],
      ],
      near: [
        [4, -23],
        [3, -34],
        [17, -36],
      ],
    },
    arms: {
      far: arm(
        [
          [80, 59],
          [96, 67],
          [108, 64],
        ],
        'fist',
        [111, 63.5],
        4.6,
        -15,
      ),
      near: arm(
        [
          [83, 62],
          [99, 72],
          [117, 70],
        ],
        'point',
        [120, 69.5],
        4.8,
        -10,
      ),
    },
  },
  // Hop: a forward leap: legs tucked, both arms reaching ahead with open hands.
  hop: {
    legs: TUCK,
    face: 'hop',
    antennae: {
      far: [
        [-7, -22],
        [-15, -30],
        [-9, -35.5],
      ],
      near: [
        [4, -23],
        [1, -33],
        [11, -36.5],
      ],
    },
    arms: {
      far: arm(
        [
          [80, 59],
          [99, 62],
          [116, 61],
        ],
        'open',
        [121, 60.5],
        4.4,
        -12,
      ),
      near: arm(
        [
          [83, 62],
          [99, 74],
          [113, 78],
        ],
        'open',
        [117.5, 79],
        4.6,
        12,
      ),
    },
  },
  // Flip: the back-flip. Tucked and tipped back, fists tucked in, a happy closed eye.
  flip: {
    legs: TUCK,
    face: 'flip',
    // Turned well past upright (head back and down, feet up), so the one frame reads as
    // mid-flip; two motion arcs carry the turn. The renderer still only swaps frames.
    whole: `translate(${FLIP_C[0]} ${FLIP_C[1]}) rotate(-135) scale(0.84) translate(-72 -60)`,
    spin: true,
    antennae: {
      far: [
        [-7, -22],
        [-17, -28],
        [-19, -34],
      ],
      near: [
        [4, -23],
        [-3, -31],
        [-2, -37],
      ],
    },
    arms: {
      far: arm(
        [
          [80, 59],
          [92, 70],
          [100, 70],
        ],
        'fist',
        [103, 69],
        4.6,
        -20,
      ),
      near: arm(
        [
          [83, 62],
          [92, 77],
          [101, 77.5],
        ],
        'fist',
        [104, 77],
        4.8,
        -10,
      ),
    },
  },
  // KO: dizzy, no injury. Slumped, head drooped, arms limp, stars orbiting.
  ko: {
    legs: SPLAY,
    face: 'dizzy',
    body: `translate(0 ${KO_DROP})`,
    head: 'rotate(7 84 58)',
    whole: 'translate(-3 0)',
    stars: true,
    antennae: {
      far: [
        [-7, -22],
        [-17, -28],
        [-24, -22],
      ],
      near: [
        [4, -23],
        [12, -31],
        [22, -25],
      ],
    },
    arms: {
      far: arm(
        [
          [80, 59 + KO_DROP],
          [91, 76],
          [99, 85],
        ],
        'open',
        [102, 88],
        4.4,
        45,
      ),
      near: arm(
        [
          [83, 62 + KO_DROP],
          [93, 80],
          [104, 89],
        ],
        'open',
        [108, 91],
        4.6,
        30,
      ),
    },
  },
};

const HEAD = { x: 99, y: 42, r: 24 };
const HEAD_TILT = -12;
/** The side cap sits this far up the head, leaving forehead room for the brow under the brim. */
const SIDE_CAP_LIFT = 4;

/** The side face: one visible eye, a small ink-line mouth (DR-007b) and a brow. */
function sideFace(face: SideFace, et: number, bt: number): { face: string; brow: string } {
  const x = HEAD.x;
  const y = HEAD.y;
  const line = (d: string) => g('mouth', `<path d="${d}" fill="none" ${inked(et * 1.05)}/>`);
  const browAt = (a: Pt, c: Pt, b: Pt) => brow('brow-near', a, c, b, bt);
  const idleBrow = browAt([x + 6, y - 14], [x + 12.5, y - 17], [x + 19, y - 14]);
  const grin = line(`M${x + 16.5} ${y + 11.5} Q${x + 21} ${y + 17.5} ${x + 26} ${y + 10.5}`);
  switch (face) {
    case 'aim':
      return {
        // Aim: a short, nearly flat line (focused), same weight as the idle mouth.
        face:
          eye('eye-near', x + 12, y - 0.5, 8.6, 10, [0.9, 0.15], et) +
          line(`M${x + 18} ${y + 13.5} Q${x + 21.5} ${y + 14.6} ${x + 25} ${y + 12.8}`),
        // Determined: tilted down to the front, low over the eye.
        brow: browAt([x + 5, y - 13], [x + 12.5, y - 13], [x + 20, y - 9.5]),
      };
    case 'hop':
      // Hop: eye wide and looking up ahead, a bigger grin line, brow raised.
      return {
        face: eye('eye-near', x + 12, y + 0.6, 9, 10.2, [0.75, -0.55], et) + grin,
        brow: browAt([x + 6, y - 15], [x + 12.5, y - 18.2], [x + 19, y - 15]),
      };
    case 'flip':
      // Flip: a happy closed eye (an upward arc) and the grin line.
      return {
        face:
          g(
            'eye-near',
            `<path d="M${x + 5.5} ${y + 3.5} Q${x + 12} ${y - 6} ${x + 18.5} ${y + 3.5}" fill="none" ${inked(et * 1.3)}/>`,
          ) + grin,
        brow: idleBrow,
      };
    case 'dizzy': {
      // Dizzy: an X eye, a wobbly line mouth, worried brow. No injury, ever.
      const cx = x + 12;
      const cy = y + 1;
      const k = 4;
      return {
        face:
          g(
            'eye-near',
            `<ellipse cx="${cx}" cy="${cy}" rx="8.2" ry="9" fill="${SCLERA}" ${inked(et)}/>` +
              `<path d="M${cx - k} ${cy - k} L${cx + k} ${cy + k} M${cx + k} ${cy - k} L${cx - k} ${cy + k}" fill="none" ${inked(et * 1.15)}/>`,
          ) +
          line(
            `M${x + 16} ${y + 13} Q${x + 18.5} ${y + 10.8} ${x + 21} ${y + 13} Q${x + 23.5} ${y + 15.2} ${x + 26} ${y + 12.5}`,
          ),
        brow: browAt([x + 6, y - 12], [x + 12.5, y - 15.5], [x + 19, y - 13.5]),
      };
    }
    default:
      return {
        // Idle: one small curved ink line (owner request): matches the line
        // language of brow, joints and outline instead of an open, toothy shape.
        face:
          eye('eye-near', x + 12, y + 1.2, 8.6, 9.6, [0.75, 0.1], et) +
          line(`M${x + 17} ${y + 12.2} Q${x + 21} ${y + 15.4} ${x + 25.5} ${y + 11.6}`),
        brow: idleBrow,
      };
  }
}

function sideHead(team: Team, face: SideFace): string {
  const t = SIDE_T;
  const shape = blob(
    [
      `<circle cx="${HEAD.x}" cy="${HEAD.y}" r="${HEAD.r}"`,
      `<ellipse cx="${HEAD.x + 16}" cy="${HEAD.y + 8}" rx="11" ry="9.5"`,
    ],
    BODY,
    t / 2,
  );
  const cheek = `<ellipse cx="${HEAD.x + 7}" cy="${HEAD.y + 11}" rx="4.8" ry="3.1" fill="${LIGHT}"/>`;
  const f = sideFace(face, t * 0.62, t * 0.7);
  // The side brow is drawn after the cap, below the lifted brim, so the expression reads.
  const capT = `transform="translate(${HEAD.x} ${HEAD.y}) rotate(${HEAD_TILT})"`;
  return `${g('head', shape + cheek)}${f.face}<g ${capT}><g transform="translate(0 ${-SIDE_CAP_LIFT})">${cap(team, HEAD.r, t, false)}</g></g>${f.brow}`;
}

const SIDE_ANTENNAE: { far: AntennaDef; near: AntennaDef } = {
  far: [
    [-7, -22],
    [-13, -32],
    [-2, -36],
  ],
  near: [
    [4, -23],
    [3, -34],
    [15, -36],
  ],
};

function sideAntennae(spec: SideSpec): { far: string; near: string } {
  const w = 3.4;
  const t = 2.3;
  const tr = `transform="translate(${HEAD.x} ${HEAD.y}) rotate(${HEAD_TILT})"`;
  const a = spec.antennae ?? SIDE_ANTENNAE;
  return {
    far: `<g ${tr}>${antenna('antenna-far', a.far[0], a.far[1], a.far[2], SHADE, w, t)}</g>`,
    near: `<g ${tr}>${antenna('antenna-near', a.near[0], a.near[1], a.near[2], BODY, w, t)}</g>`,
  };
}

const SIDE_SCARF = {
  band: `M77 52 Q89 62 104 62.5 L105 69 Q89 71 75 59 Z`,
  flap: `M93 65 L106 65 L99 77 Z`,
  knot: `M78 54 L67 47 L70 58 Z`,
};

function sideArm(side: 'far' | 'near', d: ArmDef): string {
  const t = LEG_T;
  const fill = side === 'far' ? SHADE : BODY;
  return g(
    `front-arm-${side}`,
    limb(d.pts, fill, LEG_W * 0.95, t) +
      g(`hand-${side}`, hand(d.hand, d.at[0], d.at[1], d.r, d.a, fill, t / 2)),
  );
}

/** Orbiting dizzy stars: a broken orbit line and three rounded stars (KO, no injury). */
function dizzyStars(cx: number, cy: number, rx: number, ry: number, sr: number, t: number): string {
  const star = (x: number, y: number, s: number) => {
    const p: Pt[] = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? s : s * 0.5;
      p.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
    }
    return `<path d="${poly(p)} Z" fill="${STAR}" ${inked(t)}/>`;
  };
  const orbit = `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" ${inked(t * 0.7)} stroke-dasharray="${r1(rx * 0.5)} ${r1(rx * 0.32)}"/>`;
  return g(
    'dizzy-stars',
    orbit +
      star(cx - rx * 0.78, cy + ry * 0.55, sr) +
      star(cx + rx * 0.12, cy - ry * 0.95, sr * 0.9) +
      star(cx + rx * 0.86, cy + ry * 0.35, sr * 0.8),
  );
}

/**
 * Two curved motion arcs around the flipping ant (a cartoon spin cue). Each arc
 * has a shorter companion streak inside it; round caps, ink, the rim around it.
 */
function flipArcs(): string {
  const c = FLIP_C;
  const at = (rx: number, ry: number, deg: number): Pt => {
    const a = (deg * Math.PI) / 180;
    return [c[0] + rx * Math.cos(a), c[1] + ry * Math.sin(a)];
  };
  const arc = (rx: number, ry: number, a0: number, a1: number, w: number) =>
    `<path d="M${P(at(rx, ry, a0))} A${rx} ${ry} 0 0 0 ${P(at(rx, ry, a1))}" fill="none" ${inked(w)}/>`;
  // Counter-clockwise, as a back-flip turns for an ant facing right.
  return g(
    'flip-arcs',
    arc(54, 42, 75, 25, 3.2) +
      arc(47, 36, 62, 34, 2.2) +
      arc(54, 42, 255, 205, 3.2) +
      arc(47, 36, 242, 214, 2.2),
  );
}

const tf = (tr: string | undefined, s: string) => (tr ? `<g transform="${tr}">${s}</g>` : s);

function sideSvg(team: Team, pose: SidePoseV2): string {
  const t = SIDE_T;
  const spec = SIDE_POSE[pose];
  const ant = sideAntennae(spec);
  const B = (s: string) => tf(spec.body, s);
  const H = (s: string) => tf(spec.body, tf(spec.head, s));
  const parts = [
    H(ant.far),
    ...spec.legs.far.map((l) => walkingLeg(l, SHADE, LEG_W, LEG_T, GROUND)),
    sideArm('far', spec.arms.far),
    B(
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
    ),
    B(g('petiole', `<ellipse cx="57.5" cy="64.5" rx="5" ry="4.4" fill="${BODY}" ${inked(t)}/>`)),
    B(
      g(
        'thorax',
        `<ellipse cx="72" cy="61" rx="12.5" ry="9.5" transform="rotate(-18 72 61)" fill="${BODY}" ${inked(t)}/>` +
          `<ellipse cx="69" cy="57" rx="5.5" ry="2.4" transform="rotate(-18 69 57)" fill="${LIGHT}"/>`,
      ),
    ),
    ...spec.legs.near.map((l) => walkingLeg(l, BODY, LEG_W, LEG_T, GROUND)),
    H(sideHead(team, spec.face)),
    H(ant.near),
    B(scarf(team, SIDE_SCARF.band, SIDE_SCARF.flap, t * 0.75, SIDE_SCARF.knot)),
    sideArm('near', spec.arms.near),
    spec.stars ? H(dizzyStars(HEAD.x - 4, HEAD.y - 38, 24, 5.5, 5.2, t * 0.5)) : '',
  ];
  // Scaled about the bottom centre so the brim and gaster clear the sides; feet stay on the bottom.
  const fit = `translate(70 ${GROUND}) scale(0.94) translate(-70 ${-GROUND})`;
  return wrap(
    SIDE_FRAME,
    `side ${pose}, ${team}`,
    `<g transform="${fit}">${rim((spec.spin ? flipArcs() : '') + tf(spec.whole, parts.join('')), SIDE_RIM)}</g>`,
  );
}

// ------------------------------------------------------------- hero view

const HERO_T = 3.6;
const HERO_LEG_W = 5.4;
const HERO_LEG_T = 2;
const HERO_RIM = 1.6;

export type HeroPoseV2 = (typeof HERO_POSES)[number];
export type FaceV2 = (typeof FACES)[number];
type FrontFace = 'smile' | FaceV2 | 'win';

/** The hero head: centre and radius in the 120x150 hero frame. */
const HD = { x: 60, y: 53, r: 28 };
const HK = HD.r / 22;
const FRONT_TILT = `transform="translate(${HD.x} ${HD.y}) rotate(-8)"`;

/** A closed happy eye: an upward ink arc. */
const happyEye = (id: string, cx: number, cy: number, w: number, t: number) =>
  g(
    id,
    `<path d="M${r1(cx - w)} ${r1(cy + 2.5)} Q${r1(cx)} ${r1(cy - 7.5)} ${r1(cx + w)} ${r1(cy + 2.5)}" fill="none" ${inked(t * 1.35)}/>`,
  );

/** An X eye on the eye white (dizzy, no injury). */
const xEye = (id: string, cx: number, cy: number, rx: number, ry: number, t: number) => {
  const k = rx * 0.5;
  return g(
    id,
    `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${rx}" ry="${ry}" fill="${SCLERA}" ${inked(t)}/>` +
      `<path d="M${r1(cx - k)} ${r1(cy - k)} L${r1(cx + k)} ${r1(cy + k)} M${r1(cx + k)} ${r1(cy - k)} L${r1(cx - k)} ${r1(cy + k)}" fill="none" ${inked(t * 1.2)}/>`,
  );
};

/**
 * A half-closed eye (smug): the open eye, then a body-coloured upper lid that
 * follows the top of the eye and ends in a soft downward curve, inked along its
 * whole edge. The lid covers the top of the eye's own ring, so there is no
 * full circle and no straight bar (which read as glasses).
 */
function lidEye(
  id: string,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  look: Pt,
  lid: number,
  t: number,
): string {
  const ly = cy - ry + lid * 2 * ry;
  const half = rx * Math.sqrt(Math.max(0, 1 - ((ly - cy) / ry) ** 2));
  const pad = t * 0.45; // the lid sits just over the eye's ink ring
  const L: Pt = [cx - half - pad, ly];
  const R: Pt = [cx + half + pad, ly];
  const lidPath =
    `M${P(L)} A${r1(rx + pad)} ${r1(ry + pad)} 0 0 1 ${P(R)} ` +
    `Q${r1(cx)} ${r1(ly + ry * 0.34)} ${P(L)} Z`;
  return g(
    id,
    eye(`${id}-open`, cx, cy, rx, ry, look, t).replace(/^<g id="[^"]+">|<\/g>$/g, '') +
      `<path d="${lidPath}" fill="${BODY}" ${inked(t)}/>`,
  );
}

/** An open mouth: dark fill, tongue clipped inside, ink edge. */
function openMouth(d: string, tongue: Ell | null, et: number, clipId = 'mouth-clip'): string {
  return g(
    'mouth',
    `<clipPath id="${clipId}"><path d="${d}"/></clipPath>` +
      `<path d="${d}" fill="${MOUTH}"/>` +
      (tongue
        ? `<ellipse cx="${tongue.cx}" cy="${tongue.cy}" rx="${tongue.rx}" ry="${tongue.ry}" fill="${TONGUE}" clip-path="url(#${clipId})"/>`
        : '') +
      `<path d="${d}" fill="none" ${inked(et)}/>`,
  );
}

/**
 * The front (3/4) head in hero-frame coordinates: head, cheeks, two eyes,
 * two brows and a mouth for one expression. Shared by the hero poses and
 * the face tiles, so every view has the same face.
 */
function frontFace(face: FrontFace, t: number): string {
  const et = t * 0.7;
  const bt = t * 0.75;
  const y = HD.y;
  const fx = HD.x + 3; // the face sits a little right: the head is turned 3/4 to the right
  const head = g(
    'head',
    `<ellipse cx="${HD.x}" cy="${y}" rx="${HD.r * 1.02}" ry="${HD.r}" fill="${BODY}" ${inked(t)}/>` +
      `<ellipse cx="${fx - 17}" cy="${y + 12}" rx="5" ry="3.2" fill="${LIGHT}"/>` +
      `<ellipse cx="${fx + 17.5}" cy="${y + 12}" rx="4.6" ry="3" fill="${LIGHT}"/>`,
  );
  const brows = (far: [Pt, Pt, Pt], near: [Pt, Pt, Pt]) =>
    brow('brow-far', far[0], far[1], far[2], bt) + brow('brow-near', near[0], near[1], near[2], bt);
  const idleBrows = brows(
    [
      [fx - 16, y - 12],
      [fx - 10, y - 15.5],
      [fx - 4, y - 13],
    ],
    [
      [fx + 4, y - 13],
      [fx + 10, y - 16],
      [fx + 16.5, y - 12.5],
    ],
  );
  const smile = `M${fx - 10} ${y + 13} Q${fx} ${y + 16.5} ${fx + 10} ${y + 12} Q${fx + 8.5} ${y + 23} ${fx} ${y + 23} Q${fx - 8.5} ${y + 23} ${fx - 10} ${y + 13} Z`;
  switch (face) {
    case 'cocky':
      // Smug: half-lidded eyes glancing right, one brow up, a lopsided grin.
      return (
        head +
        lidEye('eye-far', fx - 9.5, y, 7.8, 9.6, [0.55, 0.3], 0.36, et) +
        lidEye('eye-near', fx + 9.5, y, 8.2, 10, [0.55, 0.3], 0.3, et) +
        brows(
          [
            [fx - 16, y - 11],
            [fx - 10, y - 12.5],
            [fx - 4, y - 11],
          ],
          [
            [fx + 4, y - 14],
            [fx + 10, y - 18.5],
            [fx + 16.5, y - 14.5],
          ],
        ) +
        openMouth(
          `M${fx - 9} ${y + 14.5} Q${fx + 1} ${y + 17.5} ${fx + 12} ${y + 10.5} Q${fx + 10.5} ${y + 21.5} ${fx + 1.5} ${y + 22} Q${fx - 6} ${y + 21.5} ${fx - 9} ${y + 14.5} Z`,
          { cx: fx + 3, cy: y + 22, rx: 4.6, ry: 3.4, rot: 0 },
          et,
        )
      );
    case 'win':
      // Delighted: happy closed eyes, brows high, a big open smile.
      return (
        head +
        happyEye('eye-far', fx - 9.5, y + 1, 6.2, et) +
        happyEye('eye-near', fx + 9.5, y + 1, 6.6, et) +
        brows(
          [
            [fx - 16, y - 14],
            [fx - 10, y - 18],
            [fx - 4, y - 15],
          ],
          [
            [fx + 4, y - 15],
            [fx + 10, y - 18.5],
            [fx + 16.5, y - 14.5],
          ],
        ) +
        openMouth(
          `M${fx - 12} ${y + 11.5} Q${fx} ${y + 15.5} ${fx + 12} ${y + 10.5} Q${fx + 10.5} ${y + 25} ${fx} ${y + 25} Q${fx - 10.5} ${y + 25} ${fx - 12} ${y + 11.5} Z`,
          { cx: fx + 1, cy: y + 25, rx: 6, ry: 4.4, rot: 0 },
          et,
        )
      );
    case 'oops':
      // Oops: wide eyes with small irises, worried brows, a small O mouth, a sweat drop.
      return (
        head +
        eye('eye-far', fx - 9.5, y - 0.5, 8.2, 10.2, [-0.1, -0.1], et, 0.58) +
        eye('eye-near', fx + 9.5, y - 0.5, 8.6, 10.6, [-0.1, -0.1], et, 0.58) +
        brows(
          [
            [fx - 16, y - 15],
            [fx - 10, y - 17.5],
            [fx - 4, y - 18.5],
          ],
          [
            [fx + 4, y - 18.5],
            [fx + 10, y - 17.5],
            [fx + 16.5, y - 15],
          ],
        ) +
        g(
          'mouth',
          `<ellipse cx="${fx + 1}" cy="${y + 18}" rx="4" ry="4.8" fill="${MOUTH}" ${inked(et)}/>`,
        ) +
        g(
          'sweat',
          `<path d="M${HD.x + 27} ${y - 14} Q${HD.x + 33} ${y - 5} ${HD.x + 30} ${y - 2} Q${HD.x + 26} ${y + 1} ${HD.x + 24.5} ${y - 3} Q${HD.x + 24} ${y - 7} ${HD.x + 27} ${y - 14} Z" fill="${SWEAT}" ${inked(et)}/>`,
        )
      );
    case 'aim':
      // Aim: far eye squinted shut, near eye open and focused, determined brows, tongue tip out.
      return (
        head +
        g(
          'eye-far',
          `<path d="M${fx - 15.5} ${y + 0.5} Q${fx - 9.5} ${y - 3.5} ${fx - 3.5} ${y + 0.5}" fill="none" ${inked(et * 1.35)}/>`,
        ) +
        eye('eye-near', fx + 9.5, y, 8.2, 9.4, [0.5, 0.05], et) +
        brows(
          [
            [fx - 16, y - 9],
            [fx - 10, y - 9.5],
            [fx - 4, y - 7],
          ],
          [
            [fx + 4, y - 11.5],
            [fx + 10, y - 14],
            [fx + 16.5, y - 13.5],
          ],
        ) +
        g(
          'mouth',
          `<ellipse cx="${fx + 8}" cy="${y + 17.5}" rx="2.8" ry="3.4" transform="rotate(-20 ${fx + 8} ${y + 17.5})" fill="${TONGUE}" ${inked(et * 0.9)}/>` +
            `<path d="M${fx - 6} ${y + 15} Q${fx + 1} ${y + 17} ${fx + 9} ${y + 14.5}" fill="none" ${inked(et * 1.1)}/>`,
        )
      );
    case 'dizzy':
      // Dizzy: X eyes, a wobbly line mouth, tongue out. No injury, ever.
      return (
        head +
        xEye('eye-far', fx - 9.5, y, 7.6, 9, et) +
        xEye('eye-near', fx + 9.5, y, 8, 9.4, et) +
        brows(
          [
            [fx - 16, y - 13],
            [fx - 10, y - 16],
            [fx - 4, y - 15],
          ],
          [
            [fx + 4, y - 15],
            [fx + 10, y - 16],
            [fx + 16.5, y - 13],
          ],
        ) +
        g(
          'mouth',
          `<ellipse cx="${fx + 3}" cy="${y + 19}" rx="3.2" ry="3.8" fill="${TONGUE}" ${inked(et * 0.9)}/>` +
            `<path d="M${fx - 8} ${y + 15.5} Q${fx - 4} ${y + 12.5} ${fx} ${y + 15.5} Q${fx + 4} ${y + 18.5} ${fx + 8} ${y + 15.5}" fill="none" ${inked(et * 1.1)}/>`,
        )
      );
    default:
      return (
        head +
        eye('eye-far', fx - 9.5, y, 7.8, 9.6, [0.35, 0.15], et) +
        eye('eye-near', fx + 9.5, y, 8.2, 10, [0.35, 0.15], et) +
        idleBrows +
        openMouth(smile, { cx: fx + 1, cy: y + 23, rx: 5, ry: 3.8, rot: 0 }, et)
      );
  }
}

type AntennaPair = { far: AntennaDef; near: AntennaDef };
const k2 = (p: Pt): Pt => [p[0] * HK, p[1] * HK];
const FRONT_ANTENNAE: Record<'idle' | 'perk' | 'droop', AntennaPair> = {
  idle: {
    far: [k2([-7, -21]), k2([-13, -30]), k2([-4, -34.5])],
    near: [k2([5, -22]), k2([6, -31]), k2([16, -33.5])],
  },
  perk: {
    far: [k2([-7, -21]), k2([-12, -29.5]), k2([-6.5, -34])],
    near: [k2([5, -22]), k2([5, -30.5]), k2([12.5, -33.5])],
  },
  droop: {
    far: [k2([-7, -21]), k2([-16, -27]), k2([-22, -22])],
    near: [k2([5, -22]), k2([12, -29]), k2([21, -25])],
  },
};

function frontAntennae(a: AntennaPair): { far: string; near: string } {
  const w = 4;
  const at = 2.3;
  return {
    far: antenna('antenna-far', a.far[0], a.far[1], a.far[2], SHADE, w, at),
    near: antenna('antenna-near', a.near[0], a.near[1], a.near[2], BODY, w, at),
  };
}

interface HeroSpec {
  face: FrontFace;
  antennae: keyof typeof FRONT_ANTENNAE;
  /** Viewer's left arm (drawn behind the head) and right arm (drawn in front). */
  armL: ArmDef;
  armR: ArmDef;
}

const HIP: ArmDef = arm(
  [
    [54, 91],
    [38, 87],
    [49, 98],
  ],
  'hip',
  [51.5, 99.5],
  5,
  40,
);

const HERO_POSE: Record<HeroPoseV2, HeroSpec> = {
  // Idle: hand on the hip, a friendly wave.
  idle: {
    face: 'smile',
    antennae: 'idle',
    armL: HIP,
    armR: arm(
      [
        [69, 93],
        [88, 92],
        [97, 76],
      ],
      'open',
      [99, 71],
      5.4,
      -70,
    ),
  },
  // Cocky: hand on the hip, a flexed arm, a smug face.
  cocky: {
    face: 'cocky',
    antennae: 'perk',
    armL: HIP,
    armR: arm(
      [
        [69, 93],
        [91, 93],
        [94, 77],
      ],
      'fist',
      [94.5, 72.5],
      5.6,
      -95,
    ),
  },
  // Win: both fists up, delighted.
  win: {
    face: 'win',
    antennae: 'perk',
    armL: arm(
      [
        [54, 91],
        [37, 81],
        [29, 64],
      ],
      'fist',
      [27.5, 60],
      5.6,
      -100,
    ),
    armR: arm(
      [
        [69, 93],
        [87, 83],
        [95, 66],
      ],
      'fist',
      [96.5, 62],
      5.6,
      -80,
    ),
  },
  // Lose: a sheepish oops: arms hanging, antennae drooped. Friendly, not sad.
  lose: {
    face: 'oops',
    antennae: 'droop',
    // Arms hang loosely at the sides with plain mitten hands that stop beside the
    // thorax, above the legs, so nothing overlaps the knees.
    armL: arm(
      [
        [54, 92],
        [45, 100],
        [46, 106],
      ],
      'hip',
      [46.5, 109.5],
      4.4,
      95,
    ),
    armR: arm(
      [
        [69, 93],
        [78, 100],
        [76, 106],
      ],
      'hip',
      [75.5, 109.5],
      4.4,
      85,
    ),
  },
};

function heroArm(id: 'far' | 'near', d: ArmDef): string {
  return g(
    `front-arm-${id}`,
    limb(d.pts, BODY, HERO_LEG_W, HERO_LEG_T) +
      g(`hand-${id}`, hand(d.hand, d.at[0], d.at[1], d.r, d.a, BODY, HERO_LEG_T / 2)),
  );
}

function heroSvg(team: Team, pose: HeroPoseV2): string {
  const t = HERO_T;
  const gy = HERO_FRAME.h;
  const w = HERO_LEG_W;
  const lt = HERO_LEG_T;
  const spec = HERO_POSE[pose];
  const legs = {
    far: [
      leg('walking-leg-rear-far', [54, 112], [34, 122], [21, 144], -1),
      leg('walking-leg-middle-far', [68, 112], [88, 121], [99, 144], 1),
    ],
    near: [
      leg('walking-leg-rear-near', [56, 115], [44, 129], [38, 145], -1),
      leg('walking-leg-middle-near', [66, 115], [77, 129], [82, 145], 1),
    ],
  };
  const ants = frontAntennae(FRONT_ANTENNAE[spec.antennae]);
  // Viewer's left arm is the far arm (behind the head), the right arm the near one.
  const parts = [
    `<g ${FRONT_TILT}>${ants.far}</g>`,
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
    heroArm('far', spec.armL),
    frontFace(spec.face, t),
    `<g ${FRONT_TILT}>${ants.near}${cap(team, HD.r, t, true)}</g>`,
    scarf(team, `M43 77 Q60 85 78 76 L79 83 Q60 93 42 84 Z`, `M54 83 L71 83 L62 98 Z`, t * 0.8),
    heroArm('near', spec.armR),
  ];
  // A touch smaller about the feet, so the rim around the antennae clears the top edge.
  const fit = `translate(60 ${gy}) scale(0.985) translate(-60 ${-gy})`;
  return wrap(
    HERO_FRAME,
    `hero ${pose}, ${team}`,
    `<g transform="${fit}">${rim(parts.join(''), HERO_RIM)}</g>`,
  );
}

// ------------------------------------------------------------- face tiles

export const FACE_FRAME = { w: 100, h: 100 } as const;

/**
 * A face tile (64x64 in use: Dot, comics, rewards): the hero head, cap and
 * antennae, team-neutral in use and drawn with the player's Blue cap, as the
 * live tiles are.
 */
function faceSvg(face: FaceV2): string {
  const t = HERO_T;
  const ants = frontAntennae(FRONT_ANTENNAE[face === 'dizzy' ? 'droop' : 'idle']);
  const parts = [
    `<g ${FRONT_TILT}>${ants.far}</g>`,
    frontFace(face, t),
    `<g ${FRONT_TILT}>${ants.near}${cap('blue', HD.r, t, true)}</g>`,
    face === 'dizzy' ? dizzyStars(HD.x + 4, HD.y - 41, 25, 5.5, 5.4, t * 0.5) : '',
  ];
  // Measured: the head, brim and antennae span about x 24..107, y 1..85 in hero units.
  // The drooped dizzy antennae reach further left, so that tile is centred a little left.
  const fit =
    face === 'dizzy'
      ? 'translate(50 51) scale(1.07) translate(-63 -43.5)'
      : 'translate(50 50) scale(1.1) translate(-65.5 -42.7)';
  return wrap(
    FACE_FRAME,
    `face ${face}`,
    `<g transform="${fit}">${rim(parts.join(''), HERO_RIM)}</g>`,
  );
}

function wrap(frame: { w: number; h: number }, what: string, body: string): string {
  return (
    `<!-- ANTS! Little Adventurer 2.0 ant (${what}). Gate B set, not approved (R-09). ` +
    `Original flat vector drawn for this game by tools/draw-ants-v2.ts; do not edit by hand. ` +
    `ant colours: art/ants-v2/palette.json; shared colours: theme.json (DR-088). -->\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.w} ${frame.h}" width="${frame.w}" height="${frame.h}">` +
    `${body}</svg>\n`
  );
}

/** The full v2 set (24 frames, the same names as art/ants), file name -> SVG text. */
export function antArtV2(): Map<string, string> {
  const out = new Map<string, string>();
  for (const team of TEAMS) {
    for (const pose of SIDE_POSES) out.set(`side-${pose}-${team}.svg`, sideSvg(team, pose));
    for (const pose of HERO_POSES) out.set(`hero-${pose}-${team}.svg`, heroSvg(team, pose));
  }
  for (const f of FACES) out.set(`face-${f}.svg`, faceSvg(f));
  return out;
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
