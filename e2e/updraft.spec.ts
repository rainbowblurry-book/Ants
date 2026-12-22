/**
 * The Camp's smoke updraft on screen (DR-125, UI.md §4.5): Level 21 shows the "Updraft" chip and
 * draws the zone its wind pulls in; on Level 30 Captain S'more's cue keeps the chip beside the
 * dashed "Next" chip, inside the effects row, and its banner names the updraft, not the wind.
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

/** Opens level `n` from the map, as a player who cleared everything before it. */
async function playLevel(page: Page, n: number, touch: boolean): Promise<string[]> {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const save = {
    v: 1,
    progress: Object.fromEntries(
      Array.from({ length: n - 1 }, (_, i) => [
        String(i + 1),
        { done: true, goals: 1, skipped: false, losses: 0, bestTurns: 6 },
      ]),
    ),
    level0: { p1Done: true, trialsUsed: [], previewResult: '' },
    comicsSeen: ['1', '2', '3'],
    unlocks: [],
    wardrobe: {},
  };
  await page.addInitScript((s) => {
    if (!localStorage.getItem('ants.save.v1')) localStorage.setItem('ants.save.v1', s);
  }, JSON.stringify(save));
  await page.goto('./');
  await expect(page.locator('#gate')).toBeVisible({ timeout: 30_000 });
  if (touch) await page.locator('#gate').tap();
  else await page.locator('#gate').click();
  for (const key of ['title', 'levelSelect']) {
    await explained(page, `scene ${key}`, () =>
      page.waitForFunction((k) => window.__menu?.scene === k && window.__menu.ready, key, {
        timeout: 20_000,
      }),
    );
    await page.waitForFunction(
      () =>
        getComputedStyle(document.getElementById('screen-fade') as Element).pointerEvents ===
        'none',
    );
    if (key === 'levelSelect')
      await expect
        .poll(async () => (await page.evaluate(() => window.__menu?.facts()))?.selected)
        .toBe(n);
    await page.keyboard.press('Enter');
  }
  await explained(page, 'battle ready', () =>
    page.waitForFunction(
      () => window.__battle?.ready === true && window.__hud?.ready === true,
      null,
      { timeout: 20_000 },
    ),
  );
  expect(await page.evaluate(() => window.__battle?.mode())).toBe(`campaign:${n}`);
  return errors;
}

const chips = (page: Page) => page.evaluate(() => window.__hud?.state().chips ?? []);

test('Level 21: the updraft has a chip and a drawn zone', async ({ page }, info) => {
  const errors = await playLevel(page, 21, !!info.project.use.hasTouch);
  await expect.poll(() => chips(page)).toEqual(['updraft:Updraft']);
  const state = await page.evaluate(() => window.__battle?.columns());
  expect(state?.mul).toBe(1);
  expect(state?.zones).toHaveLength(1);
  expect(state?.zones[0]).toMatchObject({ halfWidth: 70, dir: -1 });
  await saveShot(page, info, 'updraft-l21');
  expect(errors).toEqual([]);
});

test("Level 30: S'more's cue names the updraft and both chips show", async ({ page }, info) => {
  const errors = await playLevel(page, 30, !!info.project.use.hasTouch);
  const cued = await page.evaluate(() => {
    const b = window.__battle as BattleHook;
    const h = window.__hud as HudHook;
    for (let i = 0; i < 6000; i++) {
      if (h.state().boss?.next) return true;
      b.stepTicks(10);
    }
    return false;
  });
  expect(cued, 'the boss cues his trick').toBe(true);
  await expect
    .poll(async () => (await chips(page)).slice(0, 2))
    .toEqual(['next:Smoke thickens', 'updraft:Updraft']);
  await expect
    .poll(async () => page.evaluate(() => window.__hud?.state().noticeText ?? ''))
    .toMatch(/^Captain S'more: dark smoke puffs\. Updraft grows next round/);
  await saveShot(page, info, 'updraft-l30-cue');
  expect(errors).toEqual([]);
});
