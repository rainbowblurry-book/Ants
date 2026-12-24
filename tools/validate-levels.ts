/**
 * Level validator (DR-025, DR-056 authoring rules; J50; PLAN §8 "Validator (CI)").
 *
 *   node --experimental-transform-types tools/validate-levels.ts   (npm run levels:validate)
 *
 * Also run by `tests/levels.test.ts` (the `levels` test). It loads every
 * catalog level from disk and fails on:
 *
 * 1. size ≠ [960, 540] (DR-020); a malformed file.
 * 2. checksum: the mask bytes' FNV-1a ≠ the file's checksum, or the recipe,
 *    compiled again, ≠ the checked-in mask (a stale mask).
 * 3. thin solid (DR-025 "solid features ≥ 6 px"): every solid cell must lie in
 *    some all-solid 6x6 square. Cells that do not (the residue of a 6x6
 *    opening) are grouped 8-connected; a group of THIN_MAX_CELLS or more is a
 *    feature under 6 px. Smaller groups are the top pixel or two of a smooth
 *    hill, which the opening also trims and which are not features.
 * 4. low tunnel (DR-025 "tunnels ≥ 48 px high"): in every column, a run of
 *    non-solid cells with solid right above it and solid (or a floor bottom)
 *    right below it must be at least 48 px tall.
 * 5. spawns (DR-025 "no spawn embedded"): the ant stands at the ground-scan
 *    y; that cell must be ground (not water, not the bottom of the world);
 *    no solid cell lies inside the DR-027 hurtbox capsule (1 px in from its
 *    edge) or at the head probe (44 px up);
 *    all three feet find ground within 44 px and the left and right feet
 *    differ by at most SPAWN_SLOPE_PX (not on a slope edge); left alone for
 *    2 s (the real `stepAnt`), it stays on the ground within 1 px. Spawns are
 *    inside the ant walls and SPAWN_GAP_PX apart.
 * 6. J50: none of a spawn's three feet (x −16, 0, +16, on the ground) inside
 *    any always-on HUD control hit rect (the DR-120 rects as amended,
 *    `hudLayout`), right- or left-handed, at every screen width W 960..1260
 *    (even), over a DR-085 safe-area margin envelope (sides 16..80 and bottom
 *    16..48 in steps of 8, top 16), plus the notch case (iPhone 14 landscape,
 *    844x390, insets left/right 47 and bottom 21, through the real
 *    `computeMargins`), with the level's tray size, boss plate and Level 0
 *    "Next".
 * 7. reachability (DR-025 "every rival reachable by some shot", PLAN §8 "a
 *    rival that the bot solver cannot reach"): for every rival spawn, some
 *    player spawn must reach it, and for every player spawn some rival must
 *    reach it (so the bot can play). "Reach" is the bot solver
 *    (`src/ai/solver.ts`, the real shot physics) run for the shooter alone
 *    against that one target on the starting terrain, Seed Spitter only, no
 *    walking, at the level's strongest wind blowing each way (and calm when
 *    the level has no wind), plus the level's Column fields (The Camp's smoke
 *    updraft) switched on, or for a swirl (Village Garden) in all eight directions
 *    (with a gust field too, Picnic Park's twist: also with the gust blowing each way), and on a boss level also at
 *    the strongest level its trick sets: its best shot must deal at least
 *    REACH_MIN_DAMAGE. Seed only is the weakest case: every kit has it.
 *
 * The Level 70 Preview odds (ai-cap assert 9, OVR-023) are a separate test:
 * tests/preview-odds.test.ts.
 */
import { pathToFileURL } from 'node:url';
import { solve } from '../src/ai/solver.ts';
import { hudLayout } from '../src/hud/layout.ts';
import { compileMask, maskChecksum } from '../src/levels/compile.ts';
import { groundY, levelAnts, levelGrid } from '../src/levels/match.ts';
import { LEVEL_SIZE } from '../src/levels/schema.ts';
import type { LoadedLevel } from '../src/levels/store.ts';
import { columnFields, maxWindAbs } from '../src/levels/wind.ts';
import { bossDef } from '../src/sim/boss.ts';
import {
  type Ant,
  FEET,
  footContact,
  HEAD_PROBE,
  isSupported,
  stepAnt,
  WALL_MAX_X,
  WALL_MIN_X,
  WALL_PROBE_X,
} from '../src/sim/movement.ts';
import { ANT_CAPSULE } from '../src/sim/physics.ts';
import { Rng } from '../src/sim/rng.ts';
import { isSolidMaterial, Material, type TerrainGrid } from '../src/sim/terrain.ts';
import {
  CompositeWind,
  LevelWind,
  SWIRL_STEPS,
  SwirlWind,
  type WindField,
} from '../src/sim/wind.ts';
import {
  computeMargins,
  fitCanvas,
  type Margins,
  type Rect,
  SCREEN_W_MAX,
  SCREEN_W_MIN,
  screenWidthFor,
} from '../src/ui/layout.ts';
import { catalogMismatch, loadAllLevels, readMask } from './levelFiles.ts';

export const MIN_FEATURE_PX = 6;
export const MIN_TUNNEL_PX = 48;
/** A residue group this big is a thin feature, not a hill-top pixel (rule 3). */
export const THIN_MAX_CELLS = 12;
export const SPAWN_SLOPE_PX = 12;
export const SPAWN_GAP_PX = 60;
export const SPAWN_SETTLE_TICKS = 120;
export const REACH_MIN_DAMAGE = 10;
/** J50 margin envelope (DR-085): side margins (left = right) and bottom margins checked. */
export const HUD_SIDE_MARGINS: readonly number[] = [16, 24, 32, 40, 48, 56, 64, 72, 80];
export const HUD_BOTTOM_MARGINS: readonly number[] = [16, 24, 32, 40, 48];
/** The notch case: iPhone 14 in landscape (CSS px), through the real DR-085 maths. */
export const NOTCH_PHONE = {
  viewport: { w: 844, h: 390 },
  insets: { top: 0, right: 47, bottom: 21, left: 47 },
} as const;

export interface LevelProblem {
  key: string;
  rule: 'size' | 'checksum' | 'thin' | 'tunnel' | 'spawn' | 'hud' | 'reach';
  detail: string;
}

/** Rule 2: the file's checksum and the recompiled recipe both match the mask. */
export function checksumProblems(level: LoadedLevel, mask: Uint8Array): string[] {
  const out: string[] = [];
  const sum = maskChecksum(mask);
  if (sum !== level.file.checksum) out.push(`mask checksum ${sum} != file ${level.file.checksum}`);
  const fresh = compileMask(level.file);
  let same = fresh.length === mask.length;
  for (let i = 0; same && i < fresh.length; i++) same = fresh[i] === mask[i];
  if (!same) out.push('the recipe compiles to different bytes than the checked-in mask');
  return out;
}

/** Summed-area table of a 0/1 grid, (w+1) x (h+1). */
function sat(w: number, h: number, on: (i: number) => boolean): Int32Array {
  const s = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += on(y * w + x) ? 1 : 0;
      s[(y + 1) * (w + 1) + x + 1] = (s[y * (w + 1) + x + 1] as number) + row;
    }
  }
  return s;
}

function boxSum(s: Int32Array, w: number, x0: number, y0: number, x1: number, y1: number) {
  const W = w + 1;
  return (
    (s[y1 * W + x1] as number) -
    (s[y0 * W + x1] as number) -
    (s[y1 * W + x0] as number) +
    (s[y0 * W + x0] as number)
  );
}

/** Rule 3: groups of solid cells that no 6x6 solid square covers. */
export function thinProblems(grid: TerrainGrid): string[] {
  const { w, h, cells } = grid;
  const k = MIN_FEATURE_PX;
  const solid = (i: number) => isSolidMaterial(cells[i] as number);
  const s = sat(w, h, solid);
  // E: the k x k square with top-left (x, y) is all solid.
  const e = new Uint8Array(w * h);
  for (let y = 0; y + k <= h; y++)
    for (let x = 0; x + k <= w; x++)
      if (boxSum(s, w, x, y, x + k, y + k) === k * k) e[y * w + x] = 1;
  const se = sat(w, h, (i) => e[i] === 1);
  const thin = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(y * w + x)) continue;
      const x0 = Math.max(0, x - k + 1);
      const y0 = Math.max(0, y - k + 1);
      if (boxSum(se, w, x0, y0, x + 1, y + 1) === 0) thin[y * w + x] = 1;
    }
  }
  const out: string[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (thin[i] !== 1) continue;
    let n = 0;
    let minX = w;
    let minY = h;
    thin[i] = 2;
    stack.push(i);
    while (stack.length > 0) {
      const j = stack.pop() as number;
      n++;
      const x = j % w;
      const y = (j - x) / w;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (thin[q] === 1) {
            thin[q] = 2;
            stack.push(q);
          }
        }
    }
    if (n >= THIN_MAX_CELLS)
      out.push(`solid thinner than ${k} px near (${minX}, ${minY}), ${n} cells`);
  }
  return out;
}

/** Rule 4: covered air pockets lower than 48 px (one report per run of columns). */
export function tunnelProblems(grid: TerrainGrid): string[] {
  const out: string[] = [];
  let open: { x0: number; y: number; low: number } | null = null;
  const close = (x: number) => {
    if (open) out.push(`tunnel ${open.low} px high at x ${open.x0}..${x - 1}, y ${open.y}`);
    open = null;
  };
  for (let x = 0; x < grid.w; x++) {
    let low = Number.POSITIVE_INFINITY;
    let at = 0;
    let y = 0;
    while (y < grid.h) {
      if (grid.solidAt(x, y)) {
        y++;
        continue;
      }
      const y0 = y;
      while (y < grid.h && !grid.solidAt(x, y)) y++;
      const covered = y0 > 0 && grid.solidAt(x, y0 - 1);
      if (covered && grid.solidAt(x, y) && y - y0 < MIN_TUNNEL_PX && y - y0 < low) {
        low = y - y0;
        at = y0;
      }
    }
    if (low === Number.POSITIVE_INFINITY) close(x);
    else if (open) open.low = Math.min(open.low, low);
    else open = { x0: x, y: at, low };
  }
  close(grid.w);
  return out;
}

/** True if any cell strictly inside the DR-027 hurtbox capsule at feet (x, y) is solid. */
export function bodyInSolid(grid: TerrainGrid, x: number, y: number): boolean {
  const { halfSeg, radius, centreUp } = ANT_CAPSULE;
  const cy = y - centreUp;
  const r = radius - 1;
  for (let py = Math.floor(cy - r); py <= Math.ceil(cy + r); py++) {
    for (let px = Math.floor(x - halfSeg - r); px <= Math.ceil(x + halfSeg + r); px++) {
      const qx = px + 0.5;
      const qy = py + 0.5;
      const dx = qx < x - halfSeg ? qx - (x - halfSeg) : qx > x + halfSeg ? qx - (x + halfSeg) : 0;
      const dy = qy - cy;
      if (dx * dx + dy * dy <= r * r && grid.solidAt(px, py)) return true;
    }
  }
  return false;
}

/** Rule 5: each spawn stands on ground, is not embedded and stays put. */
export function spawnProblems(level: LoadedLevel): string[] {
  const out: string[] = [];
  const grid = levelGrid(level);
  const xs = level.file.spawns.map((s) => s.x).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++)
    if ((xs[i] as number) - (xs[i - 1] as number) < SPAWN_GAP_PX)
      out.push(`spawns at x ${xs[i - 1]} and ${xs[i]} are under ${SPAWN_GAP_PX} px apart`);
  for (const s of level.file.spawns) {
    const at = `spawn team ${s.team} x ${s.x}`;
    if (s.x < WALL_MIN_X + WALL_PROBE_X || s.x > WALL_MAX_X - WALL_PROBE_X) {
      out.push(`${at}: outside the ant walls`);
      continue;
    }
    const y = groundY(grid, s.x);
    if (y >= grid.h) {
      out.push(`${at}: no ground under it`);
      continue;
    }
    if (grid.materialAt(s.x, y - 1) === Material.WATER) out.push(`${at}: stands in water`);
    if (bodyInSolid(grid, s.x, y) || grid.solidAt(s.x, y - HEAD_PROBE))
      out.push(`${at}: embedded in solid`);
    const c = [-16, 0, 16].map((f) => footContact(grid, s.x + f, y));
    if (c.some((v) => v === null)) out.push(`${at}: a foot has no ground under it`);
    else {
      const l = c[0] as number;
      const r = c[2] as number;
      if (Math.abs(l - r) > SPAWN_SLOPE_PX) out.push(`${at}: on a slope edge (feet ${l} / ${r})`);
    }
    const ant: Ant = levelAnts(level.file, grid).find((a) => a.x === s.x) as Ant;
    if (!isSupported(grid, ant)) out.push(`${at}: not supported`);
    for (let t = 0; t < SPAWN_SETTLE_TICKS; t++) stepAnt(ant, grid);
    if (ant.state !== 'ground' || Math.abs(ant.x - s.x) > 1 || Math.abs(ant.y - y) > 1)
      out.push(
        `${at}: does not stay put (${ant.state} at ${ant.x.toFixed(1)}, ${ant.y.toFixed(1)})`,
      );
  }
  return out;
}

/** One HUD case of the J50 envelope: a screen width, a margin set and a hand. */
interface HudCase {
  label: string;
  /** The world strip's left edge on this screen. */
  offset: number;
  controls: { id: string; r: Rect }[];
}

/** The screen widths and margins J50 checks (the DR-085 envelope plus the notch phone). */
export function hudEnvelope(): { W: number; m: Margins; label: string }[] {
  const out: { W: number; m: Margins; label: string }[] = [];
  for (let W = SCREEN_W_MIN; W <= SCREEN_W_MAX; W += 2)
    for (const side of HUD_SIDE_MARGINS)
      for (const bottom of HUD_BOTTOM_MARGINS)
        out.push({
          W,
          m: { top: 16, right: side, bottom, left: side },
          label: `W ${W}, margins side ${side} bottom ${bottom}`,
        });
  const W = screenWidthFor(NOTCH_PHONE.viewport);
  const m = computeMargins(
    NOTCH_PHONE.insets,
    NOTCH_PHONE.viewport,
    fitCanvas(NOTCH_PHONE.viewport, W),
  );
  out.push({
    W,
    m,
    label: `notch 844x390: W ${W}, margins side ${m.left.toFixed(1)} bottom ${m.bottom.toFixed(1)}`,
  });
  return out;
}

const hudCases = new Map<string, HudCase[]>(); // det-ok: a cache keyed by HUD mode, never iterated.

function casesFor(mode: { weapons: number; boss: boolean; level0Next: boolean }): HudCase[] {
  const key = `${mode.weapons}:${mode.boss}:${mode.level0Next}`;
  const hit = hudCases.get(key);
  if (hit) return hit;
  const out: HudCase[] = [];
  for (const e of hudEnvelope())
    for (const hand of ['right', 'left'] as const) {
      const l = hudLayout(e.m, hand, mode, null, e.W);
      out.push({
        label: `${hand}-handed, ${e.label}`,
        offset: (e.W - LEVEL_SIZE[0]) / 2,
        controls: l.controls.map((id) => ({ id, r: l.rects[id] as Rect })),
      });
    }
  hudCases.set(key, out);
  return out;
}

/** Rule 6 (J50): every spawn foot outside every HUD control hit rect, over the margin envelope. */
export function hudProblems(level: LoadedLevel): string[] {
  const out: string[] = [];
  const grid = levelGrid(level);
  const f = level.file;
  const cases = casesFor({
    weapons: f.kit.length,
    boss: f.boss !== null,
    level0Next: f.part === 'practice',
  });
  for (const s of f.spawns) {
    const y = groundY(grid, s.x);
    const feet = FEET.map((dx) => ({ x: s.x + dx, y: footContact(grid, s.x + dx, y) ?? y }));
    let hitBy: string | null = null;
    for (const c of cases) {
      for (const foot of feet) {
        const sx = foot.x + c.offset;
        const hit = c.controls.find(
          ({ r }) => sx >= r.x && sx <= r.x + r.w && foot.y >= r.y && foot.y <= r.y + r.h,
        );
        if (hit) {
          hitBy = `foot x ${foot.x} under the HUD ${hit.id} (${c.label})`;
          break;
        }
      }
      if (hitBy) break;
    }
    if (hitBy) out.push(`spawn team ${s.team} x ${s.x}, feet y ${y}: ${hitBy}`);
  }
  return out;
}

/** The solver's best Seed shot from `from` at `to`, alone on the starting terrain, in a fixed wind (a level, or a field). */
export function bestSeedScore(
  level: LoadedLevel,
  from: number,
  to: number,
  wind: number | WindField,
): number {
  const grid = levelGrid(level);
  const all = levelAnts(level.file, grid);
  const ants = [all[from] as Ant, all[to] as Ant].map((a, i) => ({ ...a, id: i }));
  const lw =
    typeof wind === 'number'
      ? new LevelWind({ maxAbs: Math.abs(wind), maxStep: 0, everyNTurns: 1, start: wind })
      : wind;
  const cols = columnFields(level.file.wind);
  const w: WindField = cols.length > 0 ? new CompositeWind([lw, ...cols]) : lw;
  const res = solve({
    world: {
      grid,
      ants,
      wind: w,
      tick: 0,
      spread: Rng.fromString('validate'),
      pickups: [],
      friendlyFire: true,
    },
    shooter: 0,
    ammo: { seed: Number.POSITIVE_INFINITY, dewdrop: 0, pollen: 0, grub: 0, roller: 0, plop: 0 },
    wind: w,
    allowMove: false,
    weapons: ['seed'],
  });
  return res.ranked[0]?.score ?? Number.NEGATIVE_INFINITY;
}

/** The strongest level a boss's tricks set, 0 without one. */
function bossTrickAbs(id: string | undefined): number {
  const tricks = (id ? (bossDef(id)?.phases ?? []) : []).map((p) => p.trick);
  return Math.min(5, Math.max(0, ...tricks.map((k) => (k.kind === 'updraft' ? 0 : k.strength))));
}

/** Rule 7: every rival is reachable by a player spawn, and every player spawn by a rival. */
export function reachProblems(level: LoadedLevel): string[] {
  const out: string[] = [];
  const spawns = level.file.spawns;
  const max = maxWindAbs(level.file.wind);
  const swirl = level.file.wind.fields.find((f) => f.type === 'swirl');
  // A swirl is tried in each of its eight directions: up and down change the reach too.
  const gust = level.file.wind.fields.reduce((n, f) => n + (f.type === 'gust' ? f.abs : 0), 0);
  const winds: { w: number | WindField; label: string }[] = swirl
    ? Array.from({ length: SWIRL_STEPS }, (_, start) => start).flatMap((start) =>
        (gust ? [-gust, 0, gust] : [0]).map((g) => {
          const s = new SwirlWind({ magnitude: swirl.magnitude, start });
          const blow = new LevelWind({ maxAbs: 5, maxStep: 0, everyNTurns: 1, start: g });
          return {
            w: g ? new CompositeWind([s, blow]) : s,
            label: `swirl step ${start}${g ? ` with a gust of ${g}` : ''}`,
          };
        }),
      )
    : (max === 0 ? [0] : [-max, max]).map((w) => ({ w, label: `wind ${w}` }));
  // A boss's trick can blow harder than the level's own wind (DR-053).
  const trick = bossTrickAbs(level.file.boss?.id);
  if (trick > max)
    for (const w of [-trick, trick]) winds.push({ w, label: `the boss's wind ${w}` });
  const team = (t: 0 | 1) => spawns.map((s, i) => (s.team === t ? i : -1)).filter((i) => i >= 0);
  for (const [targets, shooters, who] of [
    [team(1), team(0), 'rival'],
    [team(0), team(1), 'player ant'],
  ] as const) {
    for (const t of targets) {
      for (const { w, label } of winds) {
        const ok = shooters.some((s) => bestSeedScore(level, s, t, w) >= REACH_MIN_DAMAGE);
        if (!ok)
          out.push(`${who} at x ${spawns[t]?.x} cannot be reached by a Seed shot in ${label}`);
      }
    }
  }
  return out;
}

export interface ValidateOptions {
  /** Skip the solver check (fast unit tests of the other rules). */
  reach?: boolean;
}

/** Every rule for one loaded level; `mask` is the checked-in mask bytes. */
export function validateLevel(
  level: LoadedLevel,
  mask: Uint8Array,
  opts: ValidateOptions = {},
): LevelProblem[] {
  const key = level.key;
  const out: LevelProblem[] = [];
  const add = (rule: LevelProblem['rule'], list: string[]) => {
    for (const detail of list) out.push({ key, rule, detail });
  };
  const [w, h] = level.file.size;
  if (w !== LEVEL_SIZE[0] || h !== LEVEL_SIZE[1]) add('size', [`size ${w}x${h} is not 960x540`]);
  add('checksum', checksumProblems(level, mask));
  const grid = levelGrid(level);
  add('thin', thinProblems(grid));
  add('tunnel', tunnelProblems(grid));
  add('spawn', spawnProblems(level));
  add('hud', hudProblems(level));
  if (opts.reach !== false) add('reach', reachProblems(level));
  return out;
}

function main(): void {
  const cat = catalogMismatch();
  if (cat.length > 0) {
    console.error(`levels: ${cat.join('; ')}`);
    process.exit(1);
  }
  let bad = 0;
  for (const level of loadAllLevels()) {
    const problems = validateLevel(level, readMask(level.key));
    bad += problems.length;
    console.log(`${level.key}: ${problems.length === 0 ? 'ok' : `${problems.length} problem(s)`}`);
    for (const p of problems) console.log(`  [${p.rule}] ${p.detail}`);
  }
  if (bad > 0) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
