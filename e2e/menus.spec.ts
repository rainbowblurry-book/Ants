/**
 * Stage 7 menus in the browser (UI.md §3, §4; DR-090, DR-094, DR-173): the keyboard and touch walks
 * Title → LevelSelect → Battle → Results → Map and Title → Two Players → Battle → Results →
 * Rematch, save and resume, the rotate screen, back (Esc, the button, browser back), and the
 * en-XA pseudo-locale at the three viewports. The sim is never waited on: `__battle.knockOut`
 * ends a match.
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

async function openMenus(page: Page, touch: boolean, query = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(`./${query}`);
  await expect(page.locator('#gate')).toBeVisible({ timeout: 30_000 });
  if (touch) await page.locator('#gate').tap();
  else await page.locator('#gate').click();
  await scene(page, 'title');
  // The splash fades out over the canvas; input reaches the game after it.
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

async function tapId(page: Page, id: string, touch: boolean): Promise<void> {
  const r = await page.evaluate((i) => window.__menu?.rect(i) ?? null, id);
  if (!r) throw new Error(`no rect ${id}`);
  const p = await cssPoint(page, r.x + r.w / 2, r.y + r.h / 2, true);
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

async function battleReady(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__battle?.ready === true, null, { timeout: 20_000 });
}

/** The Results card has finished its reveal and takes buttons. */
async function resultsLive(page: Page): Promise<void> {
  await page.waitForFunction(
    () => window.__menu?.scene === 'results' && window.__menu.facts().live === true,
    null,
    {
      timeout: 20_000,
    },
  );
}

const saveOf = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('ants.save.v1') ?? 'null'));

test.describe('walks', () => {
  test('keyboard: Title → LevelSelect → Battle → Results → Map', async ({ page }) => {
    const errors = await openMenus(page, false);
    expect((await facts(page)).cont).toBe(false);
    await page.keyboard.press('Enter'); // Play
    await scene(page, 'levelSelect');
    expect((await facts(page)).card).toBe('level0');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await facts(page)).selected).toBe(1);
    await page.keyboard.press('Enter'); // Play
    await battleReady(page);
    expect(await page.evaluate(() => window.__battle?.mode())).toBe('campaign:1');
    await page.evaluate(() => window.__battle?.knockOut(1));
    await scene(page, 'results');
    await resultsLive(page);
    expect((await facts(page)).won).toBe(true);
    await page.keyboard.press('Escape'); // Map
    await scene(page, 'levelSelect');
    const save = await saveOf(page);
    expect(save.progress['1'].done).toBe(true);
    expect(errors).toEqual([]);
  });

  test('touch: Title → LevelSelect → Battle → Results → Map', async ({ page }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch);
    await tapId(page, 'play', touch);
    await scene(page, 'levelSelect');
    await tapId(page, 'skip1', touch);
    await expect.poll(async () => (await facts(page)).selected).toBe(1);
    await tapId(page, 'play', touch);
    await battleReady(page);
    await page.evaluate(() => window.__battle?.knockOut(1));
    await scene(page, 'results');
    await resultsLive(page);
    await tapId(page, 'map', touch);
    await scene(page, 'levelSelect');
    expect((await saveOf(page)).progress['1'].done).toBe(true);
    expect(errors).toEqual([]);
  });

  test('keyboard: Title → 2 Players → Battle → Results → Rematch', async ({ page }) => {
    const errors = await openMenus(page, false);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter'); // 2 Players
    await scene(page, 'twoPlayerSetup');
    await page.keyboard.press('Enter'); // START has the focus
    await battleReady(page);
    expect(await page.evaluate(() => window.__battle?.mode())).toBe('versus');
    await page.evaluate(() => window.__battle?.knockOut(1));
    await scene(page, 'results');
    await resultsLive(page);
    expect((await facts(page)).kind).toBe('versus');
    await page.keyboard.press('Enter'); // focus is on Rematch
    await battleReady(page);
    expect(await page.evaluate(() => window.__battle?.mode())).toBe('versus');
    expect(errors).toEqual([]);
  });

  test('touch: Title → 2 Players → Battle → Results → Rematch', async ({ page }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch);
    await tapId(page, 'two', touch);
    await scene(page, 'twoPlayerSetup');
    await tapId(page, 'start', touch);
    await battleReady(page);
    await page.evaluate(() => window.__battle?.knockOut(0));
    await scene(page, 'results');
    await resultsLive(page);
    await tapId(page, 'rematch', touch);
    await battleReady(page);
    expect(errors).toEqual([]);
  });
});
