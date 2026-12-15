/**
 * Level 0 "Training Grounds" rules the screens read (DR-058, DR-070, DR-150 to DR-154).
 * Pure: no Phaser, no clock.
 *
 * The sim rules (sparring rivals pop back up, the player's 1 HP floor, no dew or round cap, the
 * Sneak Shot ammo) are in the match (src/levels/match.ts `practiceRules`, src/sim/turn.ts). This
 * file answers what the HUD, the map and the cards show: Next after turn 3, the Sneak Shot chip
 * states, the panel and sign states, and what a finished Part 1 or Preview writes to the save.
 */
import type { LevelFile, PracticeRules } from '../levels/schema.ts';
import type { PreviewResult, SaveV1 } from '../save/schema.ts';
import type { Match } from '../sim/match.ts';
import type { WeaponId } from '../sim/weapons/types.ts';
import { needsComic } from './comic.ts';
import { applyGrants, autoEquip, type Grant, grantForPreview } from './rewards.ts';

/** The player's team in Level 0 (DR-041: the player moves first). */
export const L0_PLAYER = 0;

/** The Sneak Shot weapons, in tray order (DR-152: chips 4 to 6). */
export const SNEAK_WEAPONS: readonly WeaponId[] = ['grub', 'roller', 'plop'];

/** Turns the player has finished: a turn still running (TurnStart to Resolve) does not count. */
export function playerTurnsDone(match: Match): number {
  const t = match.turns;
  const taken = t.turnsTaken[L0_PLAYER] ?? 0;
  const running = t.team === L0_PLAYER && t.phase !== 'turnEnd' && t.phase !== 'matchEnd' ? 1 : 0;
  return taken - running;
}

/** DR-151: "Next" appears after the player's 3rd turn. */
export function nextShown(match: Match, p: PracticeRules): boolean {
  return playerTurnsDone(match) >= p.nextAfterTurn;
}

/** DR-152: the Sneak Shot is offered (its ammo arrives) after the player's 3rd turn. */
export function sneakOffered(match: Match, p: PracticeRules): boolean {
  return playerTurnsDone(match) >= p.nextAfterTurn;
}

export type SneakChip = 'hidden' | 'idle' | 'armed' | 'tried';

/**
 * A Sneak Shot chip (DR-152): hidden before the offer, then idle (locked look), armed (it is the
 * weapon picked and its one shot is left) or tried (its shot is spent: the chip only shows the
 * tab and cannot be armed).
 */
export function sneakChip(
  match: Match,
  p: PracticeRules,
  w: WeaponId,
  selected: WeaponId,
): SneakChip {
  if (!(w in p.sneakShots)) return 'hidden';
  if (!sneakOffered(match, p)) return 'hidden';
  const left = match.ammo[L0_PLAYER]?.[w] ?? 0;
  if (left <= 0) return 'tried';
  return selected === w ? 'armed' : 'idle';
}

/** The trial weapons already fired in this Part 1 (the save's `trialsUsed`, DR-070). */
export function trialsTried(match: Match, p: PracticeRules): WeaponId[] {
  if (!sneakOffered(match, p)) return [];
  return SNEAK_WEAPONS.filter((w) => w in p.sneakShots && (match.ammo[L0_PLAYER]?.[w] ?? 0) <= 0);
}

/**
 * DR-070: "After all 3 are used (or Next is pressed), Dot says 'Ready for a peek at Level 70?'".
 * True once every trial shot is spent and the last one has resolved (TurnEnd or later).
 */
export function trialsDone(match: Match, p: PracticeRules): boolean {
  const n = SNEAK_WEAPONS.filter((w) => w in p.sneakShots).length;
  if (n === 0 || trialsTried(match, p).length < n) return false;
  const ph = match.phase;
  return !(match.turns.team === L0_PLAYER && (ph === 'fire' || ph === 'resolve'));
}

const doneMemo = new WeakMap<Match, { tick: number; phase: string; done: boolean }>();

/**
 * `trialsDone`, worked out once per sim tick and phase (C7: the Battle asks every frame, and
 * the answer only changes when the sim steps).
 */
export function trialsDoneAt(match: Match, p: PracticeRules): boolean {
  const hit = doneMemo.get(match);
  if (hit && hit.tick === match.tick && hit.phase === match.phase) return hit.done;
  const done = trialsDone(match, p);
  doneMemo.set(match, { tick: match.tick, phase: match.phase, done });
  return done;
}

/** DR-152: after a trial shot, Seed Spitter is reselected. */
export function weaponAfterShot(match: Match, picked: WeaponId): WeaponId {
  const left = match.ammo[L0_PLAYER]?.[picked] ?? 0;
  return left > 0 ? picked : 'seed';
}

/** DR-153: the Preview has one attempt, so Pause has no Restart. */
export function canRestart(file: LevelFile | null): boolean {
  return file?.maxAttempts !== 1;
}

/**
 * Is this the player's first Part 1 (CP1 B5)? Read when Part 1 starts, before `settlePractice`
 * writes `p1Done`: nothing of Level 0 Part 1 or the campaign is in the save yet. Only then do
 * Skip, Esc and back on the Ready card lead on to Level 1 (DR-153); a replay goes back to the map.
 */
export function practiceFirst(save: SaveV1): boolean {
  return !save.level0.p1Done && Object.keys(save.progress).length === 0;
}

/** The game registry key that carries `practiceFirst` from Part 1's start to the Ready card. */
export const REG_PRACTICE_FIRST = 'level0.practiceFirst';

/**
 * Part 1 is over (Next, or the Ready card after the trials): `p1Done`, and the trials tried join
 * `trialsUsed`. Trials unlock nothing (DR-070): no `unlocks`, no kit change.
 */
export function settlePractice(save: SaveV1, tried: readonly WeaponId[]): void {
  save.level0.p1Done = true;
  for (const w of tried) if (!save.level0.trialsUsed.includes(w)) save.level0.trialsUsed.push(w);
}

export interface PreviewOutcome {
  won: boolean;
  /** A result was already saved: the replay card, nothing written (DR-154). */
  replay: boolean;
  /** The reward newly earned (empty on a replay). */
  rewards: Grant[];
}

/**
 * The end of the Level 70 Preview (DR-070, DR-154). The first result is saved with its reward
 * (Brass Doorknob Pin on a win, Brave Scout on a loss; a draw is a loss, DR-044). A replay
 * saves nothing and earns nothing. Mutates `save` only on the first result.
 */
export function settlePreview(save: SaveV1, won: boolean): PreviewOutcome {
  if (save.level0.previewResult !== '') return { won, replay: true, rewards: [] };
  const rewards = grantForPreview(won, save);
  save.level0.previewResult = won ? 'win' : 'lose';
  save.level0.previewStarted = true;
  applyGrants(save, rewards);
  autoEquip(save, rewards);
  return { won, replay: false, rewards };
}

/**
 * DR-070 "One attempt" (CP1 review A6): the attempt started but its match is gone (the slot was
 * replaced by another level, the match was restarted from the resume card, or the game closed
 * before its first save). It counts as played and lost (DR-044: anything but a win is a loss),
 * with the lose reward, so the next Preview is a replay. Returns true if it settled one.
 */
export function settleAbandonedPreview(save: SaveV1, previewSaved: boolean): boolean {
  const l0 = save.level0;
  if (previewSaved || !l0.previewStarted || l0.previewResult !== '') return false;
  settlePreview(save, false);
  return true;
}

/**
 * A fresh (not resumed) Preview match starts. The first one is the one attempt: the started
 * marker is saved now, so leaving it any way but Quit and Resume does not give a fresh attempt.
 * Any later fresh start is a replay (an abandoned attempt is settled as a loss first).
 */
export function startPreview(save: SaveV1): 'attempt' | 'replay' {
  settleAbandonedPreview(save, false);
  if (save.level0.previewResult !== '') return 'replay';
  save.level0.previewStarted = true;
  return 'attempt';
}

/** DR-150: Level 0 opens by itself only on a brand-new save. */
export function level0AutoOpen(save: SaveV1): boolean {
  return (
    Object.keys(save.progress).length === 0 &&
    !save.level0.p1Done &&
    save.level0.previewResult === '' &&
    !save.level0.previewStarted
  );
}

/** DR-153 Ready card (192,112,576,316): Dot 96 at its top-left, a 2-line title (40) beside it. */
export const READY_CARD = { x: 192, y: 112, w: 576, h: 316 } as const;
/**
 * The Ready card's body box: the card's full width below Dot (96 at y 136..232) and the title,
 * above the buttons, so a long locale keeps to 3 lines (CP1 B8).
 */
export const READY_BODY = {
  x: READY_CARD.x + 24,
  y: READY_CARD.y + 128,
  w: READY_CARD.w - 48,
  h: 88,
} as const;
/** The Ready card's buttons row (DR-153: 256x72, 24 above the card's bottom). */
export const READY_BUTTONS_Y = READY_CARD.y + READY_CARD.h - 24 - 72;

/** DR-150: the plate under the sign's "0" is 88x24 with caption 18; `pad` is the text inset. */
export const SIGN_PLATE = { w: 88, h: 24, pad: 6 } as const;

/**
 * The plate's width for a caption `textW` wide: 88, or wider when a longer locale needs it
 * (caption never shrinks, DR-087), never past `maxW` (the room to the screen margin).
 */
export function signPlateWidth(textW: number, maxW: number): number {
  return Math.min(Math.max(SIGN_PLATE.w, Math.ceil(textW) + 2 * SIGN_PLATE.pad), maxW);
}

export interface Level0SignState {
  /** A new save: the sign wiggles, with a bobbing arrow. */
  isNew: boolean;
  /** Part 1 done: the check badge. */
  p1Done: boolean;
  /** Preview tried: the reward badge (the pin on a win, the sticker on a loss). */
  preview: PreviewResult;
  /** A Preview match is saved: the raspberry dot. */
  saved: boolean;
}

export function level0Sign(save: SaveV1, previewSaved: boolean): Level0SignState {
  return {
    isNew: level0AutoOpen(save),
    p1Done: save.level0.p1Done,
    preview: save.level0.previewResult,
    saved: previewSaved,
  };
}

export interface Level0PanelState {
  practice: 'play' | 'replay';
  preview: 'play' | 'resume' | 'replay';
  /** "Skip to Level 1" (UI.md §4.3: new save only). */
  skip: boolean;
}

/** DR-150 panel buttons: nothing is ever disabled. A saved Preview match offers Resume. */
export function level0Panel(save: SaveV1, previewSaved: boolean): Level0PanelState {
  return {
    practice: save.level0.p1Done ? 'replay' : 'play',
    preview: previewSaved ? 'resume' : previewPlayed(save) ? 'replay' : 'play',
    skip: Object.keys(save.progress).length === 0,
  };
}

export interface PreviewIntroState {
  /** "Let's go!" becomes "Resume" (a saved match). */
  resume: boolean;
  /** Already played: "(replay)" in the title and the row "Rewards already collected." */
  replay: boolean;
}

export function previewIntro(save: SaveV1, previewSaved: boolean): PreviewIntroState {
  // A saved match of the attempt itself resumes as the attempt (no "(replay)").
  const replay = previewSaved ? save.level0.previewResult !== '' : previewPlayed(save);
  return { resume: previewSaved, replay };
}

/** The one attempt is spent or under way (a result, or the started marker). */
function previewPlayed(save: SaveV1): boolean {
  return save.level0.previewResult !== '' || save.level0.previewStarted;
}

/** The campaign slot's level id while a Preview match is saved (DR-070: Quit and Resume). */
export const PREVIEW_SLOT_ID = 'level-0-preview';

/** Is the campaign slot a saved Preview match? */
export function isPreviewSlot(slot: { levelId?: string } | undefined | null): boolean {
  return slot?.levelId === PREVIEW_SLOT_ID;
}

/** The first screen of the Level 1 flow (DR-153: Skip, Not now and Let's go lead there). */
export type LevelOneStep =
  | { scene: 'comic'; data: { biome: 1; mode: 'first'; level: 1 } }
  | { scene: 'battle'; data: { kind: 'campaign'; level: 1 } };

/** DR-152 conflicts: Skip goes to the comic if it is unseen, then Battle. */
export function levelOneStep(save: SaveV1): LevelOneStep {
  return needsComic(save.comicsSeen, 1)
    ? { scene: 'comic', data: { biome: 1, mode: 'first', level: 1 } }
    : { scene: 'battle', data: { kind: 'campaign', level: 1 } };
}

/** The numbers in the intro card's second row, from the Preview file (DR-153: "They have 60 HP"). */
export function previewNumbers(file: LevelFile): { ants: number; rivals: number; hp: number } {
  const count = (team: number) => file.spawns.filter((s) => s.team === team).length;
  return { ants: count(0), rivals: count(1), hp: file.teamHp?.[1] ?? 100 };
}
