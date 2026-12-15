/**
 * Wind fields from level data (DR-031, DR-032), plus the Level 0 practice
 * script (DR-070: "wind 0 → 2 → 4 → ±4").
 *
 * Builder's reading of the script: one value per round (a round is one turn
 * each, DR-044), so round 1 has wind 0, round 2 has 2, round 3 has 4; from
 * round 4 on each round is +4 or −4, the sign drawn on the `wind` stream when
 * the round is first needed (one turn ahead, so the telegraph is exact).
 *
 * Pure: no Phaser, no clock.
 */
import { WIND_K } from '../sim/physics.ts';
import type { Rng } from '../sim/rng.ts';
import {
  CompositeWind,
  LevelWind,
  type Vec2,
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

function field(f: WindFieldSpec): WindField {
  if (f.type === 'script') return new ScriptedWind(f.levels, f.thenAbs);
  return new LevelWind({
    maxAbs: f.max,
    maxStep: f.step,
    everyNTurns: f.every,
    ...(f.min !== undefined ? { minAbs: f.min } : {}),
    ...(f.fixedSign !== undefined ? { sign: f.fixedSign } : {}),
    ...(f.start !== undefined ? { start: f.start } : {}),
  });
}

/** The wind of a level: its one field, or a composite of several (DR-032). */
export function levelWind(spec: LevelWindSpec): WindField {
  const fields = spec.fields.map(field);
  if (fields.length === 1) return fields[0] as WindField;
  return new CompositeWind(fields);
}

/** The largest |level| a level's wind can reach (for the reachability check). */
export function maxWindAbs(spec: LevelWindSpec): number {
  let sum = 0;
  for (const f of spec.fields) {
    if (f.type === 'level') sum += f.max;
    else sum += Math.max(f.thenAbs, ...f.levels.map((v) => (v < 0 ? -v : v)));
  }
  return Math.min(5, sum);
}
