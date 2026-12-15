/**
 * Stage 8 rewards and the Comic in the browser (DR-071, DR-110, DR-141, DR-160 to DR-164): a won
 * Level 1 shows the reward pop-up and its trinket reaches the Wardrobe; a won Level 2 earns the
 * sticker page and "See in album" opens it; the Biome 1 comic steps, goes back, skips and replays;
 * the Wardrobe equips a trinket and a dance and names an ant. Like menus.spec.ts: the screens are
 * driven through the `__menu` hook, a match is ended with `__battle.knockOut`, and nothing waits on
 * the sim.
 */
import { expect, type Page, test } from '@playwright/test';
import type { BattleHook } from '../src/scenes/Battle';
import type { MenuHook } from '../src/ui/menu';
import { cssPoint } from './helpers';

declare global {
  interface Window {
    __battle?: BattleHook;
    __menu?: MenuHook;
  }
}

type Facts = Record<string, unknown>;

/** A save with Level 1 cleared and its comic seen, as a player would have after the first win. */
const AFTER_L1 = {
  v: 1,
  progress: { '1': { done: true, goals: 1, skipped: false, losses: 0, bestTurns: 6 } },
  level0: { p1Done: true, trialsUsed: [], previewResult: '' },
  comicsSeen: ['1'],
  unlocks: ['trinket.leaf-feather'],
  wardrobe: {},
};

async function openMenus(page: Page, touch: boolean, seed?: object): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  if (seed) {
    await page.addInitScript((s) => {
      if (!localStorage.getItem('ants.save.v1')) localStorage.setItem('ants.save.v1', s);
    }, JSON.stringify(seed));
  }
  await page.goto('./');
  await expect(page.locator('#gate')).toBeVisible({ timeout: 30_000 });
  if (touch) await page.locator('#gate').tap();
  else await page.locator('#gate').click();
  await scene(page, 'title');
  await expect(page.locator('#splash')).toBeHidden();
  return errors;
}

async function scene(page: Page, key: string): Promise<void> {
  await page.waitForFunction((k) => window.__menu?.scene === k && window.__menu.ready, key, {
    timeout: 20_000,
  });
  // Taps during the ink transition fall on the cover: wait for it to lift.
  await page.waitForFunction(
    () =>
      getComputedStyle(document.getElementById('screen-fade') as Element).pointerEvents === 'none',
  );
}

const facts = (page: Page): Promise<Facts> => page.evaluate(() => window.__menu?.facts() ?? {});
const ids = (page: Page): Promise<string[]> => page.evaluate(() => window.__menu?.ids() ?? []);

async function tapId(page: Page, id: string, touch: boolean): Promise<void> {
  const r = await page.evaluate((i) => window.__menu?.rect(i) ?? null, id);
  if (!r) throw new Error(`no rect ${id}`);
  await tapAt(page, r.x + r.w / 2, r.y + r.h / 2, touch);
}

async function tapAt(page: Page, x: number, y: number, touch: boolean): Promise<void> {
  const p = await cssPoint(page, x, y, true);
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

async function battleReady(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__battle?.ready === true, null, { timeout: 20_000 });
}

async function resultsLive(page: Page): Promise<void> {
  await page.waitForFunction(
    () => window.__menu?.scene === 'results' && window.__menu.facts().live === true,
    null,
    { timeout: 20_000 },
  );
}

const saveOf = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('ants.save.v1') ?? 'null'));

/** Title → map, and Play on the card the map opens on (Level 0 on a new save: Skip to Level 1 first). */
async function playFromTitle(page: Page, fresh: boolean): Promise<void> {
  await page.keyboard.press('Enter'); // Play / Continue
  await scene(page, 'levelSelect');
  if (fresh) await page.keyboard.press('Enter'); // Skip to Level 1
  await expect.poll(async () => (await facts(page)).selected).toBeGreaterThan(0);
}

test.describe('rewards', () => {
  test('win Level 1: the reward pop-up shows, closes, and the trinket is in the Wardrobe', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch);
    await playFromTitle(page, true);
    await page.keyboard.press('Enter'); // Play → the first play shows the comic
    await scene(page, 'comic');
    await page.keyboard.press('s'); // Skip
    await battleReady(page);
    await page.evaluate(() => window.__battle?.knockOut(1));
    await scene(page, 'results');
    await resultsLive(page);
    // The reward row is up: Leaf Feather, written to the save before it played.
    expect((await facts(page)).rewards).toEqual(['trinket.leaf-feather']);
    await expect.poll(async () => (await facts(page)).rewardState).toMatch(/^(playing|settled)$/);
    // Close the pop-up: a tap on the row settles it (Back does the same while it plays).
    if ((await facts(page)).rewardState === 'playing') await tapAt(page, 480, 332, touch);
    await expect.poll(async () => (await facts(page)).rewardState).toBe('settled');
    expect((await facts(page)).kind).toBe('campaign');
    expect((await saveOf(page)).unlocks).toContain('trinket.leaf-feather');
    await page.keyboard.press('Escape'); // Map
    await scene(page, 'levelSelect');
    // A knock-out on turn 1 is a 3-acorn clear, which also earns the gold variant (DR-071).
    expect((await saveOf(page)).unlocks).toContain('gold.trinket.leaf-feather');
    // The Wardrobe shows it, worn by ant 1 (the first trinket goes on at once, gold if earned).
    await tapId(page, 'wardrobe', touch);
    await scene(page, 'wardrobe');
    expect((await facts(page)).trinket).toBe('gold.trinket.leaf-feather');
    expect(await ids(page)).toContain('trinket-leaf-feather');
    expect(errors).toEqual([]);
  });

  test('win Level 2: the sticker page is earned and "See in album" opens it', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch, AFTER_L1);
    await playFromTitle(page, false);
    expect((await facts(page)).selected).toBe(2);
    await page.keyboard.press('Enter'); // Play Level 2 (no comic)
    await battleReady(page);
    await page.evaluate(() => window.__battle?.knockOut(1));
    await scene(page, 'results');
    await resultsLive(page);
    expect((await facts(page)).rewards).toEqual(['sticker.page.1']);
    await expect.poll(async () => await ids(page)).toContain('reward-album');
    await tapId(page, 'reward-album', touch);
    await scene(page, 'album');
    const f = await facts(page);
    expect(f.page).toBe(1);
    expect(f.earned).toEqual([true, true, true, true, true, true]);
    expect(f.isNew).toBe(true);
    expect(f.count).toBe(6);
    // Page 0 (the Porch bonus) holds nothing yet; Back goes to the map.
    await page.keyboard.press('ArrowLeft');
    await expect.poll(async () => (await facts(page)).page).toBe(0);
    expect((await facts(page)).earned).toEqual([false, false, false, false, false, false]);
    await page.keyboard.press('Escape');
    await scene(page, 'levelSelect');
    expect((await saveOf(page)).unlocks).toContain('sticker.page.1');
    expect(errors).toEqual([]);
  });

  test('a replay of Level 1 gives nothing new', async ({ page }, info) => {
    const touch = !!info.project.use.hasTouch;
    // Leaf Feather and its gold variant are owned: even a 3-acorn replay adds nothing.
    const errors = await openMenus(page, touch, {
      ...AFTER_L1,
      unlocks: ['trinket.leaf-feather', 'gold.trinket.leaf-feather'],
    });
    await page.keyboard.press('Enter'); // Continue → map on Level 2
    await scene(page, 'levelSelect');
    await tapId(page, 'node1', touch);
    await expect.poll(async () => (await facts(page)).selected).toBe(1);
    await tapId(page, 'play', touch);
    await battleReady(page);
    await page.evaluate(() => window.__battle?.knockOut(1));
    await scene(page, 'results');
    await resultsLive(page);
    expect((await facts(page)).rewards).toEqual([]);
    expect((await facts(page)).rewardState).toBe('none');
    expect(errors).toEqual([]);
  });
});

test.describe('comic', () => {
  test('the Biome 1 comic steps, goes back, and ends in the Battle', async ({ page }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch);
    await playFromTitle(page, true);
    await page.keyboard.press('Enter'); // Play
    await scene(page, 'comic');
    expect(await facts(page)).toMatchObject({ mode: 'first', count: 3, panel: 0 });
    // The first input completes the text, the next advances (250 ms cooldown between advances).
    await page.keyboard.press('Space');
    await expect.poll(async () => (await facts(page)).canAdvance).toBe(true);
    await page.keyboard.press('Space');
    await expect.poll(async () => (await facts(page)).panel).toBe(1);
    // A tap outside the buttons works the same way.
    await expect.poll(async () => (await facts(page)).textDone).toBe(false);
    await tapAt(page, 480, 300, touch);
    await expect.poll(async () => (await facts(page)).canAdvance).toBe(true);
    await tapAt(page, 480, 300, touch);
    await expect.poll(async () => (await facts(page)).panel).toBe(2);
    expect((await facts(page)).last).toBe(true);
    // Left goes back one panel; Right comes forward again.
    await page.keyboard.press('ArrowLeft');
    await expect.poll(async () => (await facts(page)).panel).toBe(1);
    await page.keyboard.press('ArrowRight'); // completes the text
    await expect.poll(async () => (await facts(page)).canAdvance).toBe(true);
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await facts(page)).panel).toBe(2);
    // On the last panel Next ("Let's go!") ends the comic: the biome is seen, the Battle starts.
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await facts(page)).canAdvance).toBe(true);
    await tapId(page, 'next', touch);
    await battleReady(page);
    expect(await page.evaluate(() => window.__battle?.mode())).toBe('campaign:1');
    expect((await saveOf(page)).comicsSeen).toEqual(['1']);
    expect(errors).toEqual([]);
  });

  test('Skip (and Esc) ends the first play at once and marks the comic seen', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch);
    await playFromTitle(page, true);
    await page.keyboard.press('Enter');
    await scene(page, 'comic');
    await tapId(page, 'skip', touch);
    await battleReady(page);
    expect((await saveOf(page)).comicsSeen).toEqual(['1']);
    expect(errors).toEqual([]);
  });

  test('the Story button replays the comic, and Esc closes it back to the map', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch, AFTER_L1);
    await page.keyboard.press('Enter'); // Continue
    await scene(page, 'levelSelect');
    expect((await facts(page)).story).toBe(true);
    await tapId(page, 'story', touch);
    await scene(page, 'comic');
    expect((await facts(page)).mode).toBe('replay');
    await page.keyboard.press('Escape'); // Skip, which is Close in a replay
    await scene(page, 'levelSelect');
    expect((await saveOf(page)).comicsSeen).toEqual(['1']);
    expect(errors).toEqual([]);
  });
});

test.describe('wardrobe', () => {
  test('equip a trinket and a dance, and name an ant', async ({ page }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch, {
      ...AFTER_L1,
      unlocks: ['trinket.leaf-feather', 'dance.wiggle', 'nickname.picker'],
    });
    await page.keyboard.press('Enter'); // Continue
    await scene(page, 'levelSelect');
    await tapId(page, 'wardrobe', touch);
    await scene(page, 'wardrobe');
    await tapId(page, 'trinket-leaf-feather', touch);
    await expect.poll(async () => (await facts(page)).trinket).toBe('trinket.leaf-feather');
    // The same item again takes it off.
    await tapId(page, 'trinket-leaf-feather', touch);
    await expect.poll(async () => (await facts(page)).trinket).toBe(null);
    // A locked trinket says where it comes from instead of equipping.
    await tapId(page, 'trinket-seed-pin', touch);
    await expect.poll(async () => (await facts(page)).toast).toBe('Clear Level 6');
    await tapId(page, 'tab-dance', touch);
    await expect.poll(async () => (await facts(page)).tab).toBe('dance');
    await tapId(page, 'dance-wiggle', touch);
    await expect.poll(async () => (await facts(page)).dance).toBe('dance.wiggle');
    await tapId(page, 'tab-name', touch);
    await tapId(page, 'name-change', touch);
    await expect.poll(async () => await ids(page)).toContain('nick-6');
    await tapId(page, 'nick-6', touch); // Peanut (J43)
    await expect.poll(async () => (await facts(page)).nickname).toBe('nick.06');
    const save = await saveOf(page);
    expect(save.wardrobe['0']).toEqual({
      trinket: null,
      dance: 'dance.wiggle',
      nickname: 'nick.06',
    });
    await page.keyboard.press('Escape');
    await scene(page, 'levelSelect');
    expect(errors).toEqual([]);
  });
});
