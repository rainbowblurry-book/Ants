/**
 * CP0 review fixes for the save and result flow: the result is written before the match slot is
 * cleared, a cleared level offers no skip, locked cards point at the level that unlocks them,
 * the dev entry saves nothing, a failed resume names its reason, and Erase clears a saved match.
 */
import { describe, expect, it } from 'vitest';
import { BUILT_LEVELS, campaignMatch, levelDef } from '../src/game/campaign.ts';
import { savesMatch, settleCampaign } from '../src/game/matchEnd.ts';
import { frontierLevel, pagerEnabled, unlockingLevel } from '../src/game/progress.ts';
import { campaignResult, lossOffer } from '../src/game/results.ts';
import { failedResumeCard, resumeSlot } from '../src/game/resume.ts';
import { clearSlot, MATCH_KEY, readSlots, slotOf, writeSlot } from '../src/save/matchSlot.ts';
import { freshSave, recordLoss, recordWin } from '../src/save/schema.ts';
import { SaveService } from '../src/save/service.ts';
import { MemoryStore, SaveStore } from '../src/save/store.ts';
import { Match } from '../src/sim/match.ts';

const level = (id: number) => levelDef(id) as NonNullable<ReturnType<typeof levelDef>>;

function slotFor(id: number) {
  const m = new Match(campaignMatch(level(id), false));
  for (let i = 0; i < 120; i++) m.step();
  return slotOf(m, 'b1', { mode: 'campaign', levelId: String(id) });
}

describe('result before slot (fix 2)', () => {
  it('writes the result while the slot is still there, then clears the slot', () => {
    const svc = new SaveService(new SaveStore(new MemoryStore()));
    writeSlot(svc.store, slotFor(1));
    const seen: boolean[] = [];
    svc.onWrite(() => seen.push(readSlots(svc.store).campaign !== undefined));
    const r = settleCampaign(svc, level(1), { winner: 0, ownKo: 0, ownTurns: 2 });
    expect(r.won).toBe(true);
    expect(seen).toEqual([true]); // the result write came first
    expect(svc.save.progress['1']?.done).toBe(true);
    expect(readSlots(svc.store).campaign).toBeUndefined();
  });
  it('a loss is recorded once, and the versus slot is left alone', () => {
    const svc = new SaveService(new SaveStore(new MemoryStore()));
    writeSlot(svc.store, slotFor(1));
    writeSlot(svc.store, { ...slotFor(1), mode: 'versus' });
    settleCampaign(svc, level(1), { winner: 1, ownKo: 1, ownTurns: 3 });
    expect(svc.save.progress['1']?.losses).toBe(1);
    expect(readSlots(svc.store).versus).toBeDefined();
  });
});

describe('locked card (fix 3)', () => {
  it('points at the frontier level, not the one before the locked node', () => {
    const s = freshSave();
    expect(unlockingLevel(s, 5, BUILT_LEVELS)).toBe(1);
    recordWin(s, 1, 1);
    recordWin(s, 2, 1);
    expect(frontierLevel(s, BUILT_LEVELS)).toBe(3);
    expect(unlockingLevel(s, 6, BUILT_LEVELS)).toBe(3);
    expect(unlockingLevel(s, 2, BUILT_LEVELS)).toBe(1);
    expect(unlockingLevel(s, 4, BUILT_LEVELS)).toBe(3);
  });
});

describe('skip offer on a cleared level (fix 4)', () => {
  it('never offers a skip when the level was already cleared', () => {
    expect(lossOffer(3, false)).toBe('offer');
    expect(lossOffer(3, false, true)).toBe('tip');
    expect(lossOffer(5, true, true)).toBe('tip');
    expect(lossOffer(1, false, true)).toBe('none');
  });
  it('the result knows the level was done before the match', () => {
    const s = freshSave();
    const lose = { winner: 1, ownKo: 0, ownTurns: 2 };
    expect(campaignResult(s, level(1), lose).wasDone).toBe(false);
    recordWin(s, 1, 1);
    recordLoss(s, 1);
    recordLoss(s, 1);
    const r = campaignResult(s, level(1), lose);
    expect(r.wasDone).toBe(true);
    expect(lossOffer(r.losses, r.boss, r.wasDone)).toBe('tip');
  });
});

describe('the dev entry saves nothing (fix 5)', () => {
  it('only a menus Battle that is not static keeps a slot', () => {
    expect(savesMatch(true, false)).toBe(true);
    expect(savesMatch(false, false)).toBe(false);
    expect(savesMatch(true, true)).toBe(false);
  });
});

describe('failed resume wording (fix 6)', () => {
  it('says "older version" only for another build, and offers Start over to versus', () => {
    expect(failedResumeCard('build', 'campaign')).toEqual({
      body: 'save.oldBuild',
      confirm: 'save.restartLevel',
    });
    expect(failedResumeCard('failed', 'campaign').body).toBe('save.damaged');
    expect(failedResumeCard('failed', 'versus')).toEqual({
      body: 'save.damaged',
      confirm: 'save.startOver',
    });
  });
  it('resumeSlot reports each reason', () => {
    const slot = slotFor(2);
    expect(resumeSlot(slot, 'other')).toEqual({ ok: false, reason: 'build' });
    expect(resumeSlot({ ...slot, hash: slot.hash + 1 }, 'b1')).toEqual({
      ok: false,
      reason: 'failed',
    });
    expect(resumeSlot(slot, 'b1').ok).toBe(true);
  });
  it('a dropped slot is not offered again', () => {
    const store = new SaveStore(new MemoryStore());
    writeSlot(store, slotFor(2));
    clearSlot(store, 'campaign');
    expect(readSlots(store).campaign).toBeUndefined();
  });
});

describe('Erase clears a saved match (fix 9)', () => {
  it('reset drops both match slots and the progress', () => {
    const svc = new SaveService(new SaveStore(new MemoryStore()));
    svc.update((s) => recordWin(s, 1, 1));
    writeSlot(svc.store, slotFor(2));
    writeSlot(svc.store, { ...slotFor(2), mode: 'versus' });
    svc.reset();
    expect(svc.store.read(MATCH_KEY)).toBeNull();
    expect(Object.keys(svc.save.progress)).toEqual([]);
  });
});

describe('pager under a modal (fix 13)', () => {
  it('ignores page keys while a modal or an HTML overlay is open', () => {
    expect(pagerEnabled(false, false)).toBe(true);
    expect(pagerEnabled(true, false)).toBe(false);
    expect(pagerEnabled(false, true)).toBe(false);
  });
});
