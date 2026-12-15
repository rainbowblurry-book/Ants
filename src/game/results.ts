/**
 * What a finished match turns into (DR-040, DR-055, DR-140, DR-143, DR-145,
 * J17, J48). Pure: no Phaser, no clock.
 *
 * `campaignResult` reads the save as it was before the match and returns the
 * Results data; `applyCampaign` writes it (a win adds goal bits and the fewest
 * turns, a loss or a draw adds one to the loss run). The two are separate so
 * a screen can show "New best!" without having written anything yet.
 */
import {
  acornCount,
  goalBits,
  recordLoss,
  recordWin,
  type SaveV1,
  type TwoPlayerSetup,
} from '../save/schema.ts';
import type { Match } from '../sim/match.ts';
import type { LevelDef } from './campaign.ts';
import type { CampaignResult, VersusResult } from './flow.ts';

/** The player's team in a campaign match (DR-041). */
export const PLAYER_TEAM = 0;

export interface Finish {
  /** Winning team, or null for a draw (DR-044). */
  winner: number | null;
  /** Own ants knocked out (the player's team), and own turns taken. */
  ownKo: number;
  ownTurns: number;
}

/** Reads the end of a match; null while it has no result. */
export function finishOf(match: Match): Finish | null {
  const r = match.result;
  if (!r) return null;
  return {
    winner: r.winner,
    ownKo: match.turns.koCount[PLAYER_TEAM] ?? 0,
    ownTurns: match.turns.turnsTaken[PLAYER_TEAM] ?? 0,
  };
}

export function campaignResult(save: SaveV1, level: LevelDef, f: Finish): CampaignResult {
  const won = f.winner === PLAYER_TEAM;
  const draw = f.winner === null;
  const goals = goalBits({ won, ownKnockOuts: f.ownKo, ownTurns: f.ownTurns, par: level.par });
  const before = save.progress[String(level.id)];
  const beforeAcorns = before ? acornCount(before.goals) : 0;
  const beforeTurns = before?.bestTurns ?? 0;
  const merged = (before?.goals ?? 0) | goals;
  const bestAcorns = won ? acornCount(merged) : beforeAcorns;
  const bestTurns = won
    ? beforeTurns > 0
      ? Math.min(beforeTurns, f.ownTurns)
      : f.ownTurns
    : beforeTurns;
  const newBest =
    won && (acornCount(goals) > beforeAcorns || beforeTurns === 0 || f.ownTurns < beforeTurns);
  return {
    kind: 'campaign',
    level: level.id,
    won,
    draw,
    goals,
    acorns: acornCount(goals),
    ownKo: f.ownKo,
    ownTurns: f.ownTurns,
    par: level.par,
    boss: level.boss,
    wasDone: before?.done ?? false,
    losses: won ? 0 : (before?.losses ?? 0) + 1,
    bestAcorns,
    bestTurns,
    newBest,
  };
}

/** Writes a campaign result into the save (a win, or one more loss). */
export function applyCampaign(save: SaveV1, r: CampaignResult): void {
  if (r.won) recordWin(save, r.level, r.goals, r.ownTurns);
  else recordLoss(save, r.level);
}

export function versusResult(
  setup: TwoPlayerSetup,
  names: [string, string],
  match: Match,
  matchSeed: number,
): VersusResult | null {
  const r = match.result;
  if (!r) return null;
  return {
    kind: 'versus',
    setup,
    names,
    winner: r.winner,
    hp: r.hp.slice(),
    round: r.round,
    turns: [match.turns.turnsTaken[0] ?? 0, match.turns.turnsTaken[1] ?? 0],
    ko: [match.turns.koCount[0] ?? 0, match.turns.koCount[1] ?? 0],
    matchSeed,
  };
}

export type LossOffer = 'none' | 'tip' | 'offer';

/** DR-143: a Dot tip from the 2nd loss in a row; the skip offer from the 3rd (the 5th on a boss), never on a cleared level. */
export function lossOffer(losses: number, boss: boolean, wasDone = false): LossOffer {
  // A cleared level is already behind the player: skipping it would do nothing (DR-055).
  if (!wasDone && losses >= (boss ? 5 : 3)) return 'offer';
  if (losses >= 2) return 'tip';
  return 'none';
}

export type TipKey =
  | 'results.tipWind'
  | 'results.tipShort'
  | 'results.tipFriendly'
  | 'results.tipRelaxed';

/**
 * DR-143 "chosen by cause". The match log keeps no aim record yet, so the one cause
 * the result knows is the player's own ants being knocked out (friendly fire); otherwise the
 * general tips take turns by the length of the loss run (OVR-028).
 */
export function tipFor(r: Pick<CampaignResult, 'ownKo' | 'losses'>, relaxed: boolean): TipKey {
  if (r.ownKo > 0) return 'results.tipFriendly';
  const general: TipKey[] = ['results.tipWind', 'results.tipShort'];
  if (!relaxed) general.push('results.tipRelaxed');
  return general[Math.max(0, r.losses - 2) % general.length] as TipKey;
}

/** The level "Next" opens: the one after, or null at the end of what is built. */
export function nextLevel(level: number, built: number): number | null {
  return level + 1 <= built ? level + 1 : null;
}
