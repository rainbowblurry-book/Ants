/**
 * Level 0 rules (DR-058, DR-070, DR-150 to DR-154): the Practice sim rules (the player's 1 HP
 * floor, sparring rivals popping back up at 50 HP, no dew or round cap, the Sneak Shot ammo after
 * turn 3), what the screens read (Next, the chips, the panel and sign states), and what a
 * finished Part 1 or Preview writes (rewards via grantForPreview, nothing on a replay).
 */
import { describe, expect, it } from 'vitest';
import { LEVEL0_PREFIX, level0Def, level0Match } from '../src/game/campaign.ts';
import {
  canRestart,
  isPreviewSlot,
  level0AutoOpen,
  level0Panel,
  level0Sign,
  levelOneStep,
  nextShown,
  PREVIEW_SLOT_ID,
  playerTurnsDone,
  previewIntro,
  previewNumbers,
  settleAbandonedPreview,
  settlePractice,
  settlePreview,
  sneakChip,
  startPreview,
  trialsDone,
  trialsTried,
  weaponAfterShot,
} from '../src/game/level0.ts';
import { configFromSlot } from '../src/game/resume.ts';
import { PREVIEW_LOSE, PREVIEW_WIN } from '../src/game/rewards.ts';
import { slotOf } from '../src/save/matchSlot.ts';
import { freshSave } from '../src/save/schema.ts';
import { Match } from '../src/sim/match.ts';
import { isActive } from '../src/sim/movement.ts';
import type { WeaponId } from '../src/sim/weapons/types.ts';
import { eventsOf, runToAim } from '../tools/match-fixture.ts';

const practice = () => {
  const d = level0Def('practice');
  if (!d?.file.practice) throw new Error('no practice data');
  return d.file.practice;
};

function practiceMatch(): Match {
  return new Match(level0Match('practice', false));
}

/** Plays the active ant's turn: a shot, then on to the next Move/Aim (or the match end). */
function shoot(m: Match, weapon: WeaponId = 'seed', angleDeci = 800, powerMille = 300): void {
  const turn = m.turns.turn;
  runToAim(m, turn);
  expect(m.push({ kind: 'fire', weapon, angleDeci, powerMille })).toBe(true);
  for (let i = 0; i < 20000 && !m.over && m.turns.turn === turn; i++) m.step();
}

describe('Level 0 Practice: the sim rules (DR-058, DR-070)', () => {
  it("a blast never takes the player's ants below 1 HP; they are not knocked out", () => {
    const m = practiceMatch();
    runToAim(m, 0);
    const [a0, a1] = m.ants;
    if (!a0 || !a1) throw new Error('ants');
    // Ant 1 stands right in front of ant 0, nearly knocked out: a flat Seed hits it directly.
    a1.x = a0.x + 44;
    a1.y = a0.y;
    a1.hp = 5;
    expect(m.push({ kind: 'fire', weapon: 'seed', angleDeci: 0, powerMille: 400 })).toBe(true);
    for (let i = 0; i < 2000 && m.turns.turn === 0; i++) m.step();
    expect(m.shots.at(-1)?.events.some((e) => e.kind === 'blast')).toBe(true);
    expect(a1.hp).toBe(1);
    expect(isActive(a1)).toBe(true);
    expect(eventsOf(m, 'ko')).toEqual([]);
    expect(m.result).toBeNull();
  });

  it('the rivals are not floored: the same blast knocks a rival out', () => {
    const m = practiceMatch();
    runToAim(m, 0);
    const a0 = m.ants[0];
    const r = m.ants[2];
    if (!a0 || !r) throw new Error('ants');
    r.x = a0.x + 44;
    r.y = a0.y;
    r.hp = 5;
    m.push({ kind: 'fire', weapon: 'seed', angleDeci: 0, powerMille: 400 });
    for (let i = 0; i < 300 && r.state !== 'ko'; i++) m.step();
    expect(r.state).toBe('ko');
  });

  it('knocked-out sparring rivals pop back up at 50 HP at TurnEnd, so Part 1 never ends', () => {
    const m = practiceMatch();
    runToAim(m, 0);
    for (const a of m.ants) {
      if (a.team !== 1) continue;
      a.hp = 0;
      a.state = 'ko';
      a.koBy = 'hp';
    }
    shoot(m);
    expect(m.over).toBe(false);
    expect(m.result).toBeNull();
    const rivals = m.ants.filter((a) => a.team === 1);
    expect(rivals.map((a) => a.hp)).toEqual([50, 50]);
    expect(rivals.every(isActive)).toBe(true);
    expect(eventsOf(m, 'popBack').map((e) => e.hp)).toEqual([50, 50]);
    // It is the rivals' turn now: a revived ant plays.
    expect(m.turns.team).toBe(1);
    expect(m.activeAnt?.team).toBe(1);
  });

  it('no dew and no round cap: nothing ends Part 1 but Next', () => {
    const r = level0Match('practice', false).rules;
    expect(r?.dewFromRound).toBe(Number.POSITIVE_INFINITY);
    expect(r?.capRound).toBe(Number.POSITIVE_INFINITY);
    expect(r?.turnTicks).toBeNull();
    // The Preview keeps its dew (round 10) and the normal cap.
    const p = level0Match('preview', false).rules;
    expect(p?.dewFromRound).toBe(10);
    expect(p?.capRound).toBeUndefined();
    expect(p?.popBack).toBeUndefined();
  });

  it('Sneak Shot: one trial each of Grub, Roller and Plop for the player, after turn 3', () => {
    const p = practice();
    const m = practiceMatch();
    const pool = m.ammo[0];
    if (!pool) throw new Error('pool');
    for (let k = 0; k < 5; k++) {
      // Before the player's 3rd turn ends: no trial ammo, no Next, no chips.
      expect([pool.grub, pool.roller, pool.plop]).toEqual([0, 0, 0]);
      expect(nextShown(m, p)).toBe(false);
      expect(sneakChip(m, p, 'grub', 'seed')).toBe('hidden');
      shoot(m);
      if (k === 4) break;
    }
    // Turns 0, 2, 4 were the player's; the 3rd ended in the TurnEnd before turn 5.
    expect(playerTurnsDone(m)).toBe(3);
    expect([pool.grub, pool.roller, pool.plop]).toEqual([1, 1, 1]);
    expect(m.ammo[1]).toMatchObject({ grub: 0, roller: 0, plop: 0 });
    expect(eventsOf(m, 'bonusAmmo')).toHaveLength(1);
    expect(nextShown(m, p)).toBe(true);
    expect(sneakChip(m, p, 'grub', 'seed')).toBe('idle');
    expect(sneakChip(m, p, 'grub', 'grub')).toBe('armed');
    // The rest of the kit stays unlimited.
    expect([pool.seed, pool.dewdrop, pool.pollen]).toEqual([Infinity, Infinity, Infinity]);
  });

  it('a trial shot is spent once: the chip reads tried, Seed is reselected, all 3 open the Ready card', () => {
    const p = practice();
    const m = practiceMatch();
    for (let k = 0; k < 6; k++) shoot(m);
    expect(m.turns.team).toBe(0);
    for (const [i, w] of (['grub', 'roller', 'plop'] as const).entries()) {
      if (i > 0) shoot(m); // the rivals' turn in between
      runToAim(m, m.turns.turn);
      expect(trialsDone(m, p)).toBe(false);
      m.push({ kind: 'fire', weapon: w, angleDeci: 600, powerMille: 400 });
      for (let n = 0; n < 40; n++) m.step();
      expect(m.ammo[0]?.[w]).toBe(0);
      expect(sneakChip(m, p, w, 'seed')).toBe('tried');
      expect(weaponAfterShot(m, w)).toBe('seed');
      // The chip cannot be armed again: the sim refuses a second trial shot.
      for (let n = 0; n < 20000 && m.turns.team === 0; n++) m.step();
    }
    expect(trialsTried(m, p)).toEqual(['grub', 'roller', 'plop']);
    expect(trialsDone(m, p)).toBe(true);
    runToAim(m, m.turns.turn);
    if (m.turns.team === 1) shoot(m);
    runToAim(m, m.turns.turn);
    m.push({ kind: 'fire', weapon: 'grub', angleDeci: 600, powerMille: 400 });
    m.step();
    m.step();
    expect(m.events.some((e) => e.kind === 'reject' && e.why === 'ammo')).toBe(true);
  });

  it('trials unlock nothing: Part 1 writes p1Done and trialsUsed only', () => {
    const save = freshSave();
    settlePractice(save, ['grub', 'plop']);
    settlePractice(save, ['plop', 'roller']);
    expect(save.level0.p1Done).toBe(true);
    expect(save.level0.trialsUsed).toEqual(['grub', 'plop', 'roller']);
    expect(save.unlocks).toEqual([]);
    expect(save.progress).toEqual({});
  });
});

describe('Level 0 Preview: one try, the cards and the rewards (DR-070, DR-153, DR-154)', () => {
  it('one attempt: no Restart in the Preview; Practice and levels keep it', () => {
    expect(canRestart(level0Def('preview')?.file ?? null)).toBe(false);
    expect(canRestart(level0Def('practice')?.file ?? null)).toBe(true);
    expect(canRestart(null)).toBe(true);
  });

  it('first win: the Brass Doorknob Pin, saved with the result and worn by ant 0', () => {
    const save = freshSave();
    const out = settlePreview(save, true);
    expect(out.replay).toBe(false);
    expect(out.rewards.map((g) => g.id)).toEqual([PREVIEW_WIN.id]);
    expect(save.level0.previewResult).toBe('win');
    expect(save.unlocks).toEqual([PREVIEW_WIN.id]);
    expect(save.wardrobe['0']?.trinket).toBe(PREVIEW_WIN.id);
  });

  it('first loss: the Brave Scout sticker', () => {
    const save = freshSave();
    const out = settlePreview(save, false);
    expect(out.rewards.map((g) => g.id)).toEqual([PREVIEW_LOSE.id]);
    expect(save.level0.previewResult).toBe('lose');
    expect(save.unlocks).toEqual([PREVIEW_LOSE.id]);
  });

  it('a replay saves nothing and earns nothing, win or lose', () => {
    const save = freshSave();
    settlePreview(save, false);
    const before = structuredClone(save);
    const again = settlePreview(save, true);
    expect(again).toEqual({ won: true, replay: true, rewards: [] });
    expect(save).toEqual(before);
  });

  it('the panel, the sign and the intro card read the save (DR-150, DR-153)', () => {
    const save = freshSave();
    expect(level0AutoOpen(save)).toBe(true);
    expect(level0Panel(save, false)).toEqual({ practice: 'play', preview: 'play', skip: true });
    expect(level0Sign(save, false)).toEqual({
      isNew: true,
      p1Done: false,
      preview: '',
      saved: false,
    });
    expect(previewIntro(save, false)).toEqual({ resume: false, replay: false });
    settlePractice(save, []);
    expect(level0AutoOpen(save)).toBe(false);
    expect(level0Panel(save, true).preview).toBe('resume');
    expect(previewIntro(save, true)).toEqual({ resume: true, replay: false });
    settlePreview(save, true);
    expect(level0Panel(save, false)).toEqual({ practice: 'replay', preview: 'replay', skip: true });
    expect(level0Sign(save, false)).toMatchObject({ isNew: false, p1Done: true, preview: 'win' });
    expect(previewIntro(save, false)).toEqual({ resume: false, replay: true });
    save.progress['1'] = { done: true, goals: 1, skipped: false, losses: 0 };
    expect(level0Panel(save, false).skip).toBe(false);
  });

  it('one attempt (CP1 A6): the started marker is saved when the attempt starts', () => {
    const save = freshSave();
    expect(startPreview(save)).toBe('attempt');
    expect(save.level0).toMatchObject({ previewStarted: true, previewResult: '' });
    // It is no longer a brand-new save, and the sign does not wiggle.
    expect(level0AutoOpen(save)).toBe(false);
    // Quit and Resume: the attempt's match is saved; it resumes as the attempt.
    expect(level0Panel(save, true).preview).toBe('resume');
    expect(previewIntro(save, true)).toEqual({ resume: true, replay: false });
    expect(settleAbandonedPreview(save, true)).toBe(false);
    // The resumed attempt ends: the first result is saved with its reward.
    const out = settlePreview(save, true);
    expect(out.replay).toBe(false);
    expect(save.level0.previewResult).toBe('win');
    // DR-154 replay after a finished Preview still works: a fresh start is a replay, nothing saved.
    const before = structuredClone(save);
    expect(startPreview(save)).toBe('replay');
    expect(settlePreview(save, false)).toEqual({ won: false, replay: true, rewards: [] });
    expect(save).toEqual(before);
  });

  for (const how of [
    'its slot was replaced by another level',
    'it was quit before its first save',
    'it was restarted from the resume card',
  ]) {
    it(`one attempt (CP1 A6): no fresh attempt when ${how}`, () => {
      const save = freshSave();
      startPreview(save);
      // The attempt's match is gone (no Preview slot), or a fresh start was asked for anyway.
      if (how.includes('restarted')) {
        expect(level0Panel(save, true).preview).toBe('resume');
      } else {
        // The map shows the attempt as played (a replay), and settles it as a loss.
        expect(level0Panel(save, false).preview).toBe('replay');
        expect(previewIntro(save, false).replay).toBe(true);
        expect(settleAbandonedPreview(save, false)).toBe(true);
        expect(save.level0.previewResult).toBe('lose');
        expect(save.unlocks).toEqual([PREVIEW_LOSE.id]);
      }
      // Starting again is a replay: a win now saves nothing and earns no pin.
      expect(startPreview(save)).toBe('replay');
      expect(save.level0.previewResult).toBe('lose');
      expect(settlePreview(save, true)).toEqual({ won: true, replay: true, rewards: [] });
      expect(save.unlocks).not.toContain(PREVIEW_WIN.id);
    });
  }

  it('one attempt (CP1 A6): a fresh Preview saved at tick 0 (Battle writes it at once) resumes', () => {
    const m = new Match(level0Match('preview', false));
    const slot = slotOf(m, 'b1', { mode: 'campaign', levelId: PREVIEW_SLOT_ID, relaxed: false });
    expect(isPreviewSlot(slot)).toBe(true);
    const cfg = configFromSlot(slot);
    expect(cfg).not.toBeNull();
    expect(new Match(cfg as NonNullable<typeof cfg>).stateHash()).toBe(m.stateHash());
  });

  it('the Preview slot is the campaign slot under level-0-preview (Quit and Resume, DR-070)', () => {
    expect(PREVIEW_SLOT_ID).toBe(`${LEVEL0_PREFIX}preview`);
    expect(isPreviewSlot({ levelId: PREVIEW_SLOT_ID })).toBe(true);
    expect(isPreviewSlot({ levelId: 'level-3' })).toBe(false);
    expect(isPreviewSlot(undefined)).toBe(false);
  });

  it("Skip, Not now and Let's go lead to the Level 1 flow: the comic first if unseen (DR-153)", () => {
    const save = freshSave();
    expect(levelOneStep(save)).toEqual({
      scene: 'comic',
      data: { biome: 1, mode: 'first', level: 1 },
    });
    save.comicsSeen.push('1');
    expect(levelOneStep(save)).toEqual({ scene: 'battle', data: { kind: 'campaign', level: 1 } });
  });

  it('the intro card row 2 reads the Preview file: 3 ants vs 2 Porch Scouts at 60 HP', () => {
    const file = level0Def('preview')?.file;
    if (!file) throw new Error('no preview');
    expect(previewNumbers(file)).toEqual({ ants: 3, rivals: 2, hp: 60 });
  });
});
