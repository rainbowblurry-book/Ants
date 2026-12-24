/**
 * Wind fields from level data (DR-031, DR-032), plus the Level 0 practice
 * script (DR-070: "wind 0 → 2 → 4 → ±4"), the gust turn (DR-032: Porch
 * "Level 0 + gust turn ±5", capped at 3 in the Level 70 Preview, DR-070) and
 * the twist levels' one mid-level wind flip (DR-051, PLAN §6 rows 7–8).
 *
 * Builder's reading of the script: one value per round (a round is one turn
 * each, DR-044), so round 1 has wind 0, round 2 has 2, round 3 has 4; from
 * round 4 on each round is +4 or −4, the sign drawn on the `wind` stream when
 * the round is first needed (one turn ahead, so the telegraph is exact).
 *
 * The Camp's smoke updraft is a DR-032 Column (src/sim/wind.ts `ColumnWind`) at an authored x:
 * it depends on the shot's x but not on the tick, so it too is the same whenever the bot fires.
 *
 * The Trail's bell gust is a gust turn along the trail's own wind (`fixedSign`), and the Garden's
 * swirl is a DR-032 field that turns 45° a turn (src/sim/wind.ts `SwirlWind`).
 *
 * Every field here is constant within a turn (set at turn start, not by the
 * tick), so the bot's plan is exact whenever it fires (OVR-021).
 *
 * Pure: no Phaser, no clock.
 */
import { WIND_K } from '../sim/physics.ts';
import type { Rng } from '../sim/rng.ts';
import { roundOfTurn } from '../sim/turn.ts';
import {
  ColumnWind,
  CompositeWind,
  LevelWind,
  SwirlWind,
  type Vec2,
  WIND_MAX_LEVEL,
  type WindField,
  type WindGauge,
} from '../sim/wind.ts';
import type { LevelWindSpec, WindFieldSpec } from './schema.ts';

export class ScriptedWind implements WindField {
  readonly levels: readonly number[];
  readonly thenAbs: number;
  current = 0;
  nextLevel = 0;
  /** Rolled values for rounds past the script, in round order. */
  private rolled: number[] = [];
  private lastTurn = -1;

  constructor(levels: readonly number[], thenAbs: number) {
    this.levels = levels;
    this.thenAbs = thenAbs;
    this.current = levels[0] ?? 0;
    this.nextLevel = this.current;
  }

  private forTurn(turn: number, rng: Rng): number {
    const round = (turn >> 1) + 1;
    if (round <= this.levels.length) return this.levels[round - 1] as number;
    const i = round - this.levels.length - 1;
    while (this.rolled.length <= i)
      this.rolled.push(rng.int(0, 1) === 0 ? -this.thenAbs : this.thenAbs);
    return this.rolled[i] as number;
  }

  onTurnStart(turn: number, rng: Rng): void {
    if (turn <= this.lastTurn) throw new RangeError('ScriptedWind: turns must increase');
    this.current = this.forTurn(turn, rng);
    this.nextLevel = this.forTurn(turn + 1, rng);
    this.lastTurn = turn;
  }

  accel(): Vec2 {
    return { x: this.current * WIND_K, y: 0 };
  }

  gauge(): WindGauge {
    return { level: this.current, vertical: 0, gust: false, next: this.nextLevel };
  }
}

/**
 * A gust turn (DR-032, "gust turn" fields): each turn is a gust turn with a chance of
 * `chancePct`%, blowing ±`abs` (the sign drawn too) for that whole turn; other turns add 0.
 * Rolled one turn ahead on the `wind` stream, so the gauge's `next` telegraphs it (the Porch
 * door creak, "a turn ahead"). The first turn never gusts: no turn before it could have told.
 * With `apart` two gust turns never follow each other, so every gust has a calm turn that shows
 * its cue (the Porch: "calm until the screen door opens").
 */
export class GustWind implements WindField {
  readonly chancePct: number;
  readonly abs: number;
  /** The gust always blows this way (The Trail's bell, along its wind); absent: either way. */
  readonly sign: 1 | -1 | undefined;
  readonly apart: boolean;
  current = 0;
  nextLevel = 0;
  private lastTurn = -1;

  constructor(chancePct: number, abs: number, sign?: 1 | -1, apart = false) {
    if (!Number.isInteger(chancePct) || chancePct < 0 || chancePct > 100)
      throw new RangeError('GustWind: chancePct must be 0..100');
    if (!Number.isInteger(abs) || abs < 0 || abs > WIND_MAX_LEVEL)
      throw new RangeError('GustWind: abs must be 0..5');
    this.chancePct = chancePct;
    this.abs = abs;
    this.sign = sign;
    this.apart = apart;
  }

  private roll(rng: Rng): number {
    if (rng.int(0, 99) >= this.chancePct) return 0;
    if (this.sign) return this.sign * this.abs;
    return rng.int(0, 1) === 0 ? -this.abs : this.abs;
  }

  onTurnStart(turn: number, rng: Rng): void {
    if (turn <= this.lastTurn) throw new RangeError('GustWind: turns must increase');
    // The first turn's roll is drawn and dropped, so the turns after it keep their draws.
    if (this.lastTurn < 0) this.roll(rng);
    this.current = this.nextLevel;
    const rolled = this.roll(rng);
    this.nextLevel = this.apart && this.current !== 0 ? 0 : rolled;
    this.lastTurn = turn;
  }

  accel(): Vec2 {
    return { x: this.current * WIND_K, y: 0 };
  }

  gauge(): WindGauge {
    return {
      level: this.current,
      vertical: 0,
      gust: this.current !== 0,
      next: this.nextLevel,
      nextGust: this.nextLevel !== 0,
    };
  }
}

/**
 * The twist levels' "one mid-level wind flip" (DR-051): from the first turn of round
 * `flipRound` on, the horizontal wind of the inner field blows the other way. The flip is a
 * turn-start change like any wind roll, and the gauge's `next` shows it a turn ahead.
 */
export class FlipWind implements WindField {
  readonly inner: WindField;
  readonly flipRound: number;
  private turn = 0;

  constructor(inner: WindField, flipRound: number) {
    if (!Number.isInteger(flipRound) || flipRound < 2)
      throw new RangeError('FlipWind: flipRound must be an integer ≥ 2');
    this.inner = inner;
    this.flipRound = flipRound;
  }

  /** −1 once the flip round has started, else +1. */
  signAt(turn: number): 1 | -1 {
    return roundOfTurn(turn) >= this.flipRound ? -1 : 1;
  }

  onTurnStart(turn: number, rng: Rng): void {
    this.inner.onTurnStart(turn, rng);
    this.turn = turn;
  }

  accel(x: number, y: number, tick: number): Vec2 {
    const a = this.inner.accel(x, y, tick);
    return { x: this.signAt(this.turn) * a.x, y: a.y };
  }

  gauge(tick?: number): WindGauge {
    const g = this.inner.gauge(tick);
    const out: WindGauge = { ...g, level: this.signAt(this.turn) * g.level };
    if (g.next !== undefined) out.next = this.signAt(this.turn + 1) * g.next;
    return out;
  }
}

type ColumnFieldSpec = Extract<WindFieldSpec, { type: 'column' }>;

function column(f: ColumnFieldSpec): ColumnWind {
  return new ColumnWind({
    x: f.x,
    halfWidth: f.halfWidth,
    strength: f.strength,
    dir: f.dir,
    ...(f.every !== undefined ? { everyNTurns: f.every } : {}),
    ...(f.phase !== undefined ? { phase: f.phase } : {}),
  });
}

/** The level's Column fields (DR-032), always on, for a check on the starting terrain (the validator). */
export function columnFields(spec: LevelWindSpec): ColumnWind[] {
  return spec.fields
    .filter((f): f is ColumnFieldSpec => f.type === 'column')
    .map((f) => column({ ...f, every: 1, phase: 0 }));
}

function field(f: WindFieldSpec): WindField {
  if (f.type === 'script') return new ScriptedWind(f.levels, f.thenAbs);
  if (f.type === 'gust') return new GustWind(f.chancePct, f.abs, f.fixedSign, f.apart);
  if (f.type === 'swirl') return new SwirlWind({ magnitude: f.magnitude, start: f.start });
  if (f.type === 'column') return column(f);
  return new LevelWind({
    maxAbs: f.max,
    maxStep: f.step,
    everyNTurns: f.every,
    ...(f.min !== undefined ? { minAbs: f.min } : {}),
    ...(f.fixedSign !== undefined ? { sign: f.fixedSign } : {}),
    ...(f.start !== undefined ? { start: f.start } : {}),
  });
}

/** The wind of a level: its one field, or a composite of several (DR-032), flipped once if set. */
export function levelWind(spec: LevelWindSpec): WindField {
  const fields = spec.fields.map(field);
  const wind = fields.length === 1 ? (fields[0] as WindField) : new CompositeWind(fields);
  return spec.flipRound !== undefined ? new FlipWind(wind, spec.flipRound) : wind;
}

/** The largest |level| a level's wind can reach (for the reachability check). */
export function maxWindAbs(spec: LevelWindSpec): number {
  let sum = 0;
  for (const f of spec.fields) {
    if (f.type === 'level') sum += f.max;
    else if (f.type === 'gust') sum += f.abs;
    else if (f.type === 'swirl') sum += f.magnitude;
    // A Column pulls up or down only: no horizontal level.
    else if (f.type === 'column') continue;
    else sum += Math.max(f.thenAbs, ...f.levels.map((v) => (v < 0 ? -v : v)));
  }
  return Math.min(5, sum);
}
