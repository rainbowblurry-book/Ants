/**
 * Level 0 in the browser (DR-070, DR-150 to DR-154): the sign and panel on a new save, Part 1
 * (no timer, Next after turn 3, the Sneak Shot chips, the Ready card), the Level 70 Preview
 * (intro card, One try pill, Pause without Restart, the win card and its reward, the replay card
 * that saves nothing). Like rewards.spec.ts: the screens are driven through the `__menu` hook,
 * turns are passed with `__battle.push` and `stepTicks`, and a Preview is ended with
 * `__battle.knockOut`.
 */
import { expect, type Page, test } from '@playwright/test';
import type { BattleHook } from '../src/scenes/Battle';
import type { HudHook } from '../src/scenes/Hud';
import type { PauseHook } from '../src/scenes/Pause';
import type { MenuHook } from '../src/ui/menu';
import { cssPoint } from './helpers';

declare global {
  interface Window {
    __battle?: BattleHook;
    __hud?: HudHook;
    __menu?: MenuHook;
    __pause?: PauseHook;
  }
}

type Facts = Record<string, unknown>;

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
  await page.waitForFunction(
    () =>
      getComputedStyle(document.getElementById('screen-fade') as Element).pointerEvents === 'none',
  );
}

const facts = (page: Page): Promise<Facts> => page.evaluate(() => window.__menu?.facts() ?? {});
const ids = (page: Page): Promise<string[]> => page.evaluate(() => window.__menu?.ids() ?? []);
const saveOf = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('ants.save.v1') ?? 'null'));

async function tapId(page: Page, id: string, touch: boolean): Promise<void> {
  const r = await page.evaluate((i) => window.__menu?.rect(i) ?? null, id);
  if (!r) throw new Error(`no rect ${id}`);
  const p = await cssPoint(page, r.x + r.w / 2, r.y + r.h / 2, true);
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

async function battleReady(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__battle?.ready === true, null, { timeout: 20_000 });
  await page.waitForFunction(() => window.__hud?.ready === true, null, { timeout: 20_000 });
}

/** Plays turns (a short Seed Spitter lob each, the bot plays its own) until Next shows (turn 3). */
async function passToNext(page: Page): Promise<void> {
  for (let guard = 0; guard < 600; guard++) {
    const done = await page.evaluate(() => {
      const b = window.__battle as BattleHook;
      const h = (window.__hud as HudHook).state();
      if (h.level0?.next) return true;
      if (h.phase === 'turnStart') b.push({ kind: 'ready' });
      if (h.phase === 'aim' && h.team === 0) {
        b.push({ kind: 'fire', weapon: 'seed', angleDeci: 600, powerMille: 250 });
      }
      b.stepTicks(60);
      return false;
    });
    if (done) return;
  }
  throw new Error('Next did not show');
}

/** Steps the match (no real-time waits) until the player's ant aims: the chips show on its turn only. */
async function toPlayerAim(page: Page): Promise<void> {
  for (let guard = 0; guard < 600; guard++) {
    const done = await page.evaluate(() => {
      const b = window.__battle as BattleHook;
      const h = (window.__hud as HudHook).state();
      if (h.phase === 'aim' && h.team === 0) return true;
      if (h.phase === 'turnStart') b.push({ kind: 'ready' });
      b.stepTicks(30);
      return false;
    });
    if (done) return;
  }
  throw new Error("the player's turn did not come");
}

const NEW_SAVE_DONE_P1 = {
  v: 1,
  progress: {},
  level0: { p1Done: true, trialsUsed: [], previewResult: '' },
  comicsSeen: [],
  unlocks: [],
  wardrobe: {},
};

test.describe('Level 0', () => {
  test('a new save opens the Level 0 panel; Practice has no timer and no One try pill', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch);
    await page.keyboard.press('Enter'); // Play
    await scene(page, 'levelSelect');
    const f = await facts(page);
    expect(f.card).toBe('level0');
    expect(f.level0).toEqual({ practice: 'play', preview: 'play', skip: true });
    expect(f.sign).toMatchObject({ isNew: true, p1Done: false, preview: '', saved: false });
    // Nothing is disabled: both parts and Skip are live.
    expect(await ids(page)).toEqual(expect.arrayContaining(['practice', 'preview', 'skip1']));
    await tapId(page, 'practice', touch);
    await battleReady(page);
    expect(await page.evaluate(() => window.__battle?.mode())).toBe('level0:practice');
    const s = await page.evaluate(() => (window.__hud as HudHook).state());
    expect(s.timer).toBeNull();
    expect(s.level0).toMatchObject({ next: false, oneTry: false });
    expect(s.level0?.chips).toEqual({ grub: 'hidden', roller: 'hidden', plop: 'hidden' });
    // The first tip card is up (T1: move).
    expect(s.level0?.dot).not.toBeNull();
    // Part 1 keeps Restart in Pause (DR-171).
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__pause?.ready === true);
    expect(await page.evaluate(() => window.__pause?.rect('restart') ?? null)).not.toBeNull();
    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);
  });

  test('after turn 3: Next and the Sneak Shot chips; Next opens the Ready card, Skip goes to Level 1', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    await tapId(page, 'practice', touch);
    await battleReady(page);
    await passToNext(page);
    await toPlayerAim(page);
    await expect
      .poll(async () => (await page.evaluate(() => window.__hud?.state().level0)) ?? null)
      .toMatchObject({ next: true, chips: { grub: 'idle', roller: 'idle', plop: 'idle' } });
    // Next (800,16) ends Part 1: p1Done is saved, the Ready card follows (DR-153).
    const r = await page.evaluate(() => window.__hud?.rects().level0Next ?? null);
    if (!r) throw new Error('no Next');
    // HUD rects span the whole screen width W (OVR-013), not the centred 960 world.
    const p = await cssPoint(page, r.x + r.w / 2, r.y + r.h / 2);
    if (touch) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
    await scene(page, 'results');
    expect((await facts(page)).card).toBe('ready');
    expect((await saveOf(page)).level0.p1Done).toBe(true);
    expect(await page.evaluate(() => window.__menu?.focused())).toBe('ready-go');
    // Esc only moves the focus to Skip.
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => window.__menu?.focused())).toBe('ready-skip');
    expect((await facts(page)).card).toBe('ready');
    await page.keyboard.press('Enter'); // Skip → the Level 1 flow (its comic is unseen)
    await scene(page, 'comic');
    expect(errors).toEqual([]);
  });

  test('the Preview: intro card, One try, no Restart, a win earns the Brass Doorknob Pin', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch, NEW_SAVE_DONE_P1);
    await page.keyboard.press('Enter'); // Continue
    await scene(page, 'levelSelect');
    await tapId(page, 'level0', touch);
    await expect.poll(async () => (await facts(page)).card).toBe('level0');
    expect((await facts(page)).level0).toMatchObject({ practice: 'replay', preview: 'play' });
    await tapId(page, 'preview', touch);
    await expect.poll(async () => await ids(page)).toContain('intro-go');
    expect(await page.evaluate(() => window.__menu?.focused())).toBe('intro-go');
    await page.keyboard.press('Enter'); // Let's go!
    await battleReady(page);
    expect(await page.evaluate(() => window.__battle?.mode())).toBe('level0:preview');
    const s = await page.evaluate(() => (window.__hud as HudHook).state());
    expect(s.level0?.oneTry).toBe(true);
    expect(s.timer).not.toBeNull();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__pause?.ready === true);
    expect(await page.evaluate(() => window.__pause?.rect('restart') ?? null)).toBeNull();
    expect(await page.evaluate(() => window.__pause?.rect('oneTry') ?? null)).not.toBeNull();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__pause === undefined || !window.__pause.ready);
    await page.evaluate(() => window.__battle?.knockOut(1));
    await scene(page, 'results');
    await page.waitForFunction(() => window.__menu?.facts().live === true);
    expect(await facts(page)).toMatchObject({
      kind: 'preview',
      card: 'preview',
      won: true,
      replay: false,
      rewards: ['trinket.brass-doorknob-pin'],
    });
    const save = await saveOf(page);
    expect(save.level0.previewResult).toBe('win');
    expect(save.unlocks).toContain('trinket.brass-doorknob-pin');
    expect(await page.evaluate(() => window.__menu?.focused())).toBe('go');
    await page.keyboard.press('Enter'); // Let's go! → the Level 1 flow
    await scene(page, 'comic');
    expect(errors).toEqual([]);
  });

  test('a Preview replay: "(replay)" intro, the replay card, nothing saved', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const seed = {
      ...NEW_SAVE_DONE_P1,
      level0: { p1Done: true, trialsUsed: [], previewResult: 'lose' },
      unlocks: ['sticker.brave-scout'],
    };
    const errors = await openMenus(page, touch, seed);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    await tapId(page, 'level0', touch);
    await expect.poll(async () => (await facts(page)).card).toBe('level0');
    expect((await facts(page)).level0).toMatchObject({ preview: 'replay' });
    expect((await facts(page)).sign).toMatchObject({ preview: 'lose' });
    await tapId(page, 'preview', touch);
    await expect.poll(async () => await ids(page)).toContain('intro-go');
    await page.keyboard.press('Enter');
    await battleReady(page);
    await page.evaluate(() => window.__battle?.knockOut(1));
    await scene(page, 'results');
    await page.waitForFunction(() => window.__menu?.facts().live === true);
    expect(await facts(page)).toMatchObject({
      kind: 'preview',
      won: true,
      replay: true,
      rewards: [],
    });
    expect(await ids(page)).toEqual(expect.arrayContaining(['map', 'again']));
    const save = await saveOf(page);
    expect(save.level0.previewResult).toBe('lose');
    expect(save.unlocks).toEqual(['sticker.brave-scout']);
    await page.keyboard.press('Enter'); // Back to map
    await scene(page, 'levelSelect');
    expect(errors).toEqual([]);
  });
});
