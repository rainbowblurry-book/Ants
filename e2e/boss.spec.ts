/**
 * Stage 9 boss loop in the browser (DR-053, DR-126): Level 10 shows Big Mama Leafy's boss plate
 * in place of the Team B pill; at her cue the telegraph banner plays, the dashed "Next" chip leads
 * the effects row and the wind readout shows the ghost of the coming leaf gust (3 to the left),
 * one full player turn before it blows. Read through `__hud.state().boss`; the sim is stepped
 * through `__battle.stepTicks`, so nothing waits on real time.
 */
import { expect, type Page, test } from '@playwright/test';
import type { BattleHook } from '../src/scenes/Battle';
import type { HudHook } from '../src/scenes/Hud';
import type { MenuHook } from '../src/ui/menu';
import { explained, pageErrors, saveShot } from './helpers';

declare global {
  interface Window {
    __battle?: BattleHook;
    __hud?: HudHook;
    __menu?: MenuHook;
  }
}

const cleared = (n: number) =>
  Object.fromEntries(
    Array.from({ length: n }, (_, i) => [
      String(i + 1),
      { done: true, goals: 1, skipped: false, losses: 0, bestTurns: 6 },
    ]),
  );

/** Levels 1–9 cleared and the Biome 1 comic seen: the map opens on Level 10. */
const BEFORE_L10 = {
  v: 1,
  progress: cleared(9),
  level0: { p1Done: true, trialsUsed: [], previewResult: '' },
  comicsSeen: ['1'],
  unlocks: [],
  wardrobe: {},
};

async function scene(page: Page, key: string): Promise<void> {
  await explained(page, `scene ${key}`, () =>
    page.waitForFunction((k) => window.__menu?.scene === k && window.__menu.ready, key, {
      timeout: 20_000,
    }),
  );
  await page.waitForFunction(
    () =>
      getComputedStyle(document.getElementById('screen-fade') as Element).pointerEvents === 'none',
  );
}

const bossState = (page: Page) => page.evaluate(() => window.__hud?.state().boss ?? null);
const chips = (page: Page) => page.evaluate(() => window.__hud?.state().chips ?? []);

test('Level 10: boss plate, then the cue: banner, Next chip and ghost arrow a turn ahead (DR-126)', async ({
  page,
}, info) => {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript((s) => {
    if (!localStorage.getItem('ants.save.v1')) localStorage.setItem('ants.save.v1', s);
  }, JSON.stringify(BEFORE_L10));
  await page.goto('./');
  await expect(page.locator('#gate')).toBeVisible({ timeout: 30_000 });
  if (info.project.use.hasTouch) await page.locator('#gate').tap();
  else await page.locator('#gate').click();
  await scene(page, 'title');
  await page.keyboard.press('Enter'); // Continue
  await scene(page, 'levelSelect');
  await expect
    .poll(async () => (await page.evaluate(() => window.__menu?.facts()))?.selected)
    .toBe(10);
  await page.keyboard.press('Enter'); // Play
  await explained(page, 'battle ready', () =>
    page.waitForFunction(
      () => window.__battle?.ready === true && window.__hud?.ready === true,
      null,
      {
        timeout: 20_000,
      },
    ),
  );
  expect(await page.evaluate(() => window.__battle?.mode())).toBe('campaign:10');

  // The boss plate replaces the Team B pill: name, 300 HP, one segment (one phase).
  expect(await bossState(page)).toMatchObject({
    name: 'Big Mama Leafy',
    hp: 300,
    maxHp: 300,
    segments: 1,
    phase: 1,
    plate: true,
    next: null,
    active: null,
    ghost: null,
  });

  // Stage 10: the boss track plays, and Pause ducks it without swapping it for the menu theme.
  const audio = () =>
    page.evaluate(() => {
      const a = window.__ants?.audio;
      return { playing: a?.playing, ducked: a?.isDucked };
    });
  await expect.poll(audio).toEqual({ playing: 'boss-1', ducked: false });
  await page.keyboard.press('Escape');
  await expect.poll(audio).toEqual({ playing: 'boss-1', ducked: true });
  await page.waitForFunction(() => window.__ants?.game.scene.isActive('pause'));
  await page.keyboard.press('Escape');
  await expect.poll(audio).toEqual({ playing: 'boss-1', ducked: false });
  // The system takes the sound away (a call): the match lands on Pause (DR-171), and the next
  // key brings the sound back.
  await page.waitForFunction(() => window.__ants?.game.scene.isActive('battle'));
  await page.evaluate(() =>
    (window.__ants?.audio as unknown as { ctx: AudioContext } | undefined)?.ctx.suspend(),
  );
  await page.waitForFunction(() => window.__ants?.game.scene.isActive('pause'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(
    () => window.__ants?.audio.running && window.__ants.game.scene.isActive('battle'),
  );

  // Step the sim until the cue: the TurnEnd just before her telegraph turn.
  const cued = await page.evaluate(() => {
    const b = window.__battle as BattleHook;
    const h = window.__hud as HudHook;
    for (let i = 0; i < 2000; i++) {
      if (h.state().boss?.next) return true;
      b.stepTicks(10);
    }
    return false;
  });
  expect(cued, 'the boss cues her trick').toBe(true);
  // The leaf gust blows 3 away from her (she is on the right): −3, shown as the ghost arrow and
  // the dashed Next chip; the banner names her and the cue.
  await expect.poll(() => chips(page)).toContain('next:Leaf gust −3 · in 2');
  const s = await bossState(page);
  expect(s?.next).toEqual({ trick: 'leafGust', level: -3, mul: 1 });
  expect(s?.ghost).toBe(-3);
  await expect
    .poll(async () => page.evaluate(() => window.__hud?.state().noticeText ?? ''))
    .toMatch(/^Big Mama Leafy: the giant leaf lifts/);
  await saveShot(page, info, 'boss-l10-telegraph');

  // The cue holds through a whole player turn before the trick blows.
  const seen = await page.evaluate(() => {
    const b = window.__battle as BattleHook;
    const h = window.__hud as HudHook;
    const playerTurnTicks: boolean[] = [];
    for (let i = 0; i < 8000; i++) {
      const st = h.state();
      if (st.boss?.active) return { playerTurnTicks, active: st.boss.active, wind: st.wind };
      if (st.team === 0 && st.phase === 'aim') playerTurnTicks.push(st.boss?.next !== null);
      b.stepTicks(5);
    }
    return null;
  });
  expect(seen).not.toBeNull();
  expect(seen?.playerTurnTicks.length).toBeGreaterThan(0);
  expect(seen?.playerTurnTicks.every(Boolean)).toBe(true);
  expect(seen?.active).toMatchObject({ trick: 'leafGust', level: -3, roundsLeft: 1 });
  expect(seen?.wind).toBe(-3);
  await expect.poll(() => chips(page)).toContain('solid:Leaf gust · 1 left');
  expect(errors).toEqual([]);
});
