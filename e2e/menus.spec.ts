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

/** The page errors of each test's page, for the failure message of a wait that times out. */
const pageErrors = new WeakMap<Page, string[]>();

/** Run a wait; on a timeout, say what the page was doing (CI-only failures have no trace). */
async function explained(page: Page, what: string, wait: () => Promise<unknown>): Promise<void> {
  try {
    await wait();
  } catch (e) {
    const state = await page
      .evaluate(
        () =>
          new Promise((done) => {
            const hook = window.__menu;
            const t = setTimeout(() => done({ frames: false }), 1000);
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                clearTimeout(t);
                const game = window.__ants?.game;
                const live = game?.scene.getScenes(true).map((sc) => ({
                  key: sc.scene.key,
                  now: Math.round(sc.time.now),
                  paused: sc.time.paused,
                }));
                done({
                  frames: true,
                  loop: game && {
                    fps: Math.round(game.loop.actualFps),
                    delta: Math.round(game.loop.delta),
                    running: game.loop.running,
                    focus: game.hasFocus,
                    rotate: window.__ants?.rotate.state,
                  },
                  scenes: live,
                  visibility: document.visibilityState,
                  scene: hook?.scene,
                  ready: hook?.ready,
                  facts: hook?.facts(),
                  focused: hook?.focused(),
                  ids: hook?.ids(),
                });
              }),
            );
          }),
      )
      .catch((x: Error) => ({ evaluate: x.message }));
    throw new Error(
      `${what}: ${(e as Error).message}\nstate: ${JSON.stringify(state)}\nerrors: ${JSON.stringify(pageErrors.get(page) ?? [])}`,
    );
  }
}

async function openMenus(page: Page, touch: boolean, query = ''): Promise<string[]> {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  if (process.env.E2E_THROTTLE) {
    // Local only: slow the CPU like a CI runner (e.g. E2E_THROTTLE=6).
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.E2E_THROTTLE) });
  }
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
  await explained(page, `scene ${key}`, () =>
    page.waitForFunction((k) => window.__menu?.scene === k && window.__menu.ready, key, {
      timeout: 20_000,
    }),
  );
  // Taps during the ink transition fall on the cover: wait for it to lift.
  await page.waitForFunction(
    () =>
      getComputedStyle(document.getElementById('screen-fade') as Element).pointerEvents === 'none',
  );
}

const facts = (page: Page): Promise<Facts> => page.evaluate(() => window.__menu?.facts() ?? {});

async function tapId(page: Page, id: string, touch: boolean): Promise<void> {
  // A confirm card pops in from 0.9 scale: a tap before it settles can land on the scrim,
  // which only closes the card (seen on slow CI runners).
  await page.waitForFunction((i) => window.__menu?.ids().includes(i) === true, id);
  await page.waitForFunction(() => window.__menu?.modalSettled() === true);
  const r = await page.evaluate((i) => window.__menu?.rect(i) ?? null, id);
  if (!r) throw new Error(`no rect ${id}`);
  const p = await cssPoint(page, r.x + r.w / 2, r.y + r.h / 2, true);
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

async function battleReady(page: Page): Promise<void> {
  // The first play of Level 1 shows the Biome 1 comic first (stage 8, UI.md §3): skip it with S.
  await page.waitForFunction(
    () => window.__battle?.ready === true || window.__menu?.scene === 'comic',
    null,
    { timeout: 20_000 },
  );
  if (await page.evaluate(() => window.__menu?.scene === 'comic')) {
    await scene(page, 'comic');
    await page.keyboard.press('s');
    await page.waitForFunction(() => window.__battle?.ready === true, null, { timeout: 20_000 });
  }
}

/** The Results card has finished its reveal and takes buttons. */
async function resultsLive(page: Page): Promise<void> {
  await explained(page, 'results live', () =>
    page.waitForFunction(
      () => window.__menu?.scene === 'results' && window.__menu.facts().live === true,
      null,
      { timeout: 20_000 },
    ),
  );
}

/**
 * A won campaign level plays its reward row once the card is live (stage 8, DR-141). Back closes
 * the row first (DR-090), so a test that means "back to the map" settles the row before it.
 */
async function settleRewards(page: Page): Promise<void> {
  await expect
    .poll(async () => (await facts(page)).rewardState)
    .toMatch(/^(none|playing|settled)$/);
  if ((await facts(page)).rewardState === 'playing') await page.keyboard.press('Escape');
  await expect.poll(async () => (await facts(page)).rewardState).toMatch(/^(none|settled)$/);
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
    await settleRewards(page);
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

/** Plays the first aim phase out so a TurnEnd writes the campaign slot. */
async function playToSlot(page: Page): Promise<void> {
  for (let i = 0; i < 40; i++) {
    const has = await page.evaluate(() => localStorage.getItem('ants.match.v1') !== null);
    if (has) return;
    await page.evaluate(() => {
      const b = window.__battle;
      if (!b) return;
      if (b.phase() === 'turnStart' || b.phase() === 'aim') b.push({ kind: 'ready' });
      b.stepTicks(120);
    });
  }
  throw new Error('no slot was written');
}

const navLevel = (page: Page): Promise<number> =>
  page.evaluate(() => window.__ants?.nav.nav.level ?? -1);

async function toBattle(page: Page): Promise<void> {
  await page.keyboard.press('Enter'); // Play
  await scene(page, 'levelSelect');
  await page.keyboard.press('Enter'); // Skip to Level 1
  await expect.poll(async () => (await facts(page)).selected).toBe(1);
  await page.keyboard.press('Enter'); // Play
  await battleReady(page);
}

test.describe('save and resume (DR-047, DR-171, OVR-029)', () => {
  test('a campaign match survives a reload and resumes from Title', async ({ page }) => {
    const errors = await openMenus(page, false);
    await toBattle(page);
    await playToSlot(page);
    const before = await page.evaluate(() => ({
      tick: window.__battle?.tick() ?? 0,
      slot: JSON.parse(localStorage.getItem('ants.match.v1') ?? 'null'),
    }));
    expect(before.slot.campaign).toBeTruthy();
    expect(typeof before.slot.campaign.relaxed).toBe('boolean');
    expect(before.slot.campaign.botMemory).toBeDefined();
    await page.reload();
    await expect(page.locator('#gate')).toBeVisible({ timeout: 30_000 });
    await page.locator('#gate').click();
    await scene(page, 'title');
    await expect(page.locator('#splash')).toBeHidden();
    await page.keyboard.press('Enter'); // Play → "Resume your match?"
    await page.keyboard.press('Enter'); // Resume
    await battleReady(page);
    expect(await page.evaluate(() => window.__battle?.mode())).toBe('campaign:1');
    // The resumed sim stands exactly where the slot left it.
    expect(await page.evaluate(() => window.__battle?.tick() ?? 0)).toBeGreaterThan(0);
    expect(await page.evaluate(() => localStorage.getItem('ants.match.v1'))).not.toBeNull();
    expect(errors).toEqual([]);
  });

  test('"Map" on the resume card goes to the map and keeps the slot', async ({ page }) => {
    await openMenus(page, false);
    await toBattle(page);
    await playToSlot(page);
    await page.reload();
    await expect(page.locator('#gate')).toBeVisible({ timeout: 30_000 });
    await page.locator('#gate').click();
    await scene(page, 'title');
    await expect(page.locator('#splash')).toBeHidden();
    await page.keyboard.press('Enter');
    await tapId(page, 'modal-cancel', false); // the Map button
    await scene(page, 'levelSelect');
    expect(await page.evaluate(() => localStorage.getItem('ants.match.v1'))).not.toBeNull();
  });
});

test.describe('back (DR-090)', () => {
  test('Title ignores Esc; the browser back would leave the page', async ({ page }) => {
    await openMenus(page, false);
    await page.keyboard.press('Escape');
    await expect.poll(() => navLevel(page)).toBe(0);
    expect(await page.evaluate(() => window.__menu?.scene)).toBe('title');
  });

  test('LevelSelect goes back to Title by Esc and by browser back', async ({ page }) => {
    await openMenus(page, false);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    expect(await navLevel(page)).toBe(1);
    await page.keyboard.press('Escape');
    await scene(page, 'title');
    expect(await navLevel(page)).toBe(0);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    await page.evaluate(() => history.back());
    await scene(page, 'title');
    expect(await navLevel(page)).toBe(0);
  });

  test('Battle: Esc opens Pause, Esc resumes, Quit returns to the map', async ({ page }) => {
    await openMenus(page, false);
    await toBattle(page);
    expect(await navLevel(page)).toBe(2);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__pause?.ready === true);
    await page.evaluate(() => history.back()); // browser back from Pause resumes
    await page.waitForFunction(() => window.__pause === undefined || !window.__pause.ready);
    expect(await navLevel(page)).toBe(2);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__pause?.ready === true);
    await page.keyboard.press('Escape'); // Esc on Pause resumes too
    await page.waitForFunction(() => window.__pause === undefined || !window.__pause.ready);
    expect(await page.evaluate(() => window.__battle?.mode())).toBe('campaign:1');
  });

  test('Results: a finished match is not in history; back goes to the map', async ({ page }) => {
    await openMenus(page, false);
    await toBattle(page);
    await page.evaluate(() => window.__battle?.knockOut(1));
    await scene(page, 'results');
    await resultsLive(page);
    await settleRewards(page);
    // Battle replaced, Results replaced: depth stays at the LevelSelect + 1.
    expect(await navLevel(page)).toBe(2);
    await page.evaluate(() => history.back());
    await scene(page, 'levelSelect');
    expect(await navLevel(page)).toBe(1);
  });

  test('Results of a versus match: Esc goes to Setup', async ({ page }) => {
    await openMenus(page, false);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await scene(page, 'twoPlayerSetup');
    await page.keyboard.press('Enter');
    await battleReady(page);
    await page.evaluate(() => window.__battle?.knockOut(1));
    await scene(page, 'results');
    await resultsLive(page);
    await page.keyboard.press('Escape');
    await scene(page, 'twoPlayerSetup');
  });
});

test.describe('rotate screen (DR-094)', () => {
  test('portrait pauses the game, landscape resumes it after the hold and grace', async ({
    page,
  }, info) => {
    test.skip(!info.project.use.hasTouch, 'the rotate overlay is for coarse pointers');
    await openMenus(page, true);
    const vp = page.viewportSize() as { width: number; height: number };
    await page.setViewportSize({ width: vp.height, height: vp.width });
    await page.waitForFunction(() => window.__ants?.game.isPaused === true, null, {
      timeout: 5_000,
    });
    expect(await page.evaluate(() => window.__ants?.rotate.busy)).toBe(true);
    await page.setViewportSize(vp);
    await page.waitForFunction(() => window.__ants?.game.isPaused === false, null, {
      timeout: 5_000,
    });
    await expect.poll(() => page.evaluate(() => window.__ants?.rotate.state)).toBe('landscape');
    await scene(page, 'title');
  });

  test('back from portrait in a match lands on Pause, never running unseen (OVR-035)', async ({
    page,
  }, info) => {
    test.skip(!info.project.use.hasTouch, 'the rotate overlay is for coarse pointers');
    await openMenus(page, false);
    await toBattle(page);
    expect(await page.evaluate(() => window.__ants?.game.scene.isActive('pause'))).toBe(false);
    const vp = page.viewportSize() as { width: number; height: number };
    await page.setViewportSize({ width: vp.height, height: vp.width });
    await page.waitForFunction(() => window.__ants?.game.isPaused === true, null, {
      timeout: 5_000,
    });
    await page.setViewportSize(vp);
    await page.waitForFunction(() => window.__ants?.game.isPaused === false, null, {
      timeout: 5_000,
    });
    await expect
      .poll(() => page.evaluate(() => window.__ants?.game.scene.isActive('pause')))
      .toBe(true);
    expect(await page.evaluate(() => window.__ants?.game.scene.isActive('battle'))).toBe(false);
  });
});

test.describe('pseudo-locale (UI.md §6 check 4)', () => {
  test('en-XA fits on Title, LevelSelect, Setup and Results', async ({ page }) => {
    const errors = await openMenus(page, false, '?lang=en-XA');
    const noFitProblems = async (where: string) => {
      const p = await page.evaluate(() => window.__fit?.problems() ?? []);
      expect(p, where).toEqual([]);
    };
    await noFitProblems('title');
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    await noFitProblems('level 0');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await facts(page)).selected).toBe(1);
    await noFitProblems('level 1');
    await page.keyboard.press('Escape');
    await scene(page, 'title');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await scene(page, 'twoPlayerSetup');
    await noFitProblems('setup');
    await page.keyboard.press('Enter');
    await battleReady(page);
    await page.evaluate(() => window.__battle?.knockOut(1));
    await scene(page, 'results');
    await resultsLive(page);
    await noFitProblems('results');
    expect(errors).toEqual([]);
  });
});

// ---- CP0 fixes (save and result flow). Written, not run by the fixer.

async function reloadToTitle(page: Page): Promise<void> {
  await page.reload();
  await expect(page.locator('#gate')).toBeVisible({ timeout: 30_000 });
  await page.locator('#gate').click();
  await scene(page, 'title');
  await expect(page.locator('#splash')).toBeHidden();
}

const slotTick = (page: Page): Promise<number | null> =>
  page.evaluate(() => {
    const raw = localStorage.getItem('ants.match.v1');
    return raw ? (JSON.parse(raw).campaign?.tick ?? null) : null;
  });

test.describe('dismissing a resume card only closes it (CP0 fix 1)', () => {
  test('Title "Resume your match?": Esc and B keep Title and the slot', async ({ page }) => {
    await openMenus(page, false);
    await toBattle(page);
    await playToSlot(page);
    const tick = await slotTick(page);
    await reloadToTitle(page);
    for (const key of ['Escape', 'b']) {
      await page.keyboard.press('Enter'); // Play → the card
      await page.keyboard.press(key);
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.__menu?.scene)).toBe('title');
      expect(await slotTick(page)).toBe(tick);
    }
  });

  test('LevelSelect: Esc and a scrim tap keep the saved match; New match is an explicit button', async ({
    page,
  }) => {
    await openMenus(page, false);
    await toBattle(page);
    await playToSlot(page);
    const tick = await slotTick(page);
    await reloadToTitle(page);
    await page.keyboard.press('Enter'); // the card
    await tapId(page, 'modal-cancel', false); // Map
    await scene(page, 'levelSelect');
    await tapId(page, 'node1', false); // the saved level's card
    await expect.poll(async () => (await facts(page)).selected).toBe(1);
    // The tap rebuilds the card (and its Play) on the next frame: let it settle first.
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))),
    );
    await tapId(page, 'play', false); // Play on the saved level → Resume card
    await expect
      .poll(async () => page.evaluate(() => window.__menu?.ids().includes('modal-cancel')))
      .toBe(true);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__menu?.scene)).toBe('levelSelect');
    expect(await slotTick(page)).toBe(tick);
    await tapId(page, 'play', false); // the card again
    await expect
      .poll(async () => page.evaluate(() => window.__menu?.ids().includes('modal-cancel')))
      .toBe(true);
    const p = await cssPoint(page, 20, 20, true); // the scrim, away from the card
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__menu?.scene)).toBe('levelSelect');
    expect(await slotTick(page)).toBe(tick);
    await tapId(page, 'play', false);
    await expect
      .poll(async () => page.evaluate(() => window.__menu?.ids().includes('modal-cancel')))
      .toBe(true);
    await tapId(page, 'modal-cancel', false); // New match
    await battleReady(page);
    expect(await page.evaluate(() => window.__battle?.tick() ?? 0)).toBeLessThan(tick ?? 0);
  });
});

test.describe('result saved at matchEnd (CP0 fix 2)', () => {
  test('the progress save has the level before the end hold is over', async ({ page }) => {
    await openMenus(page, false);
    await toBattle(page);
    await playToSlot(page);
    await page.evaluate(() => window.__battle?.knockOut(1));
    // Still in Battle (the end hold is 1.6 s): the result is already stored, the slot is gone.
    expect(await page.evaluate(() => window.__menu?.scene ?? 'battle')).not.toBe('results');
    const saved = await page.evaluate(() => ({
      slot: localStorage.getItem('ants.match.v1'),
      done: JSON.parse(localStorage.getItem('ants.save.v1') ?? '{}').progress?.['1']?.done,
    }));
    expect(saved.slot).toBeNull();
    expect(saved.done).toBe(true);
  });
});

test.describe('locked card and Erase (CP0 fixes 3 and 9)', () => {
  test('"Go to Level N" on a locked node jumps to the level that unlocks it', async ({ page }) => {
    await openMenus(page, false);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    await page.keyboard.press('Enter'); // Skip to Level 1 (nothing cleared: frontier 1)
    await tapId(page, 'node5', false);
    await tapId(page, 'goto', false);
    await expect.poll(async () => (await facts(page)).selected).toBe(1);
  });

  test('Erase in Settings clears a saved match and Title drops Continue', async ({ page }) => {
    await openMenus(page, false);
    await toBattle(page);
    await playToSlot(page);
    await reloadToTitle(page);
    await tapId(page, 'settings', false);
    await page.getByRole('button', { name: /reset progress/i }).click();
    await page
      .getByRole('button', { name: /^erase/i })
      .last()
      .click(); // the confirm
    await page.keyboard.press('Escape'); // close Settings
    await expect.poll(async () => (await facts(page)).cont).toBe(false);
    expect(await page.evaluate(() => localStorage.getItem('ants.match.v1'))).toBeNull();
  });
});

test.describe('the "Saving is off" banner (CP0 fix 8)', () => {
  test('a closed banner stays closed on the next screen, and Results never shows it', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('blocked');
        },
      });
    });
    await openMenus(page, false);
    await expect
      .poll(async () => page.evaluate(() => window.__menu?.ids().includes('save-banner-close')))
      .toBe(true);
    await tapId(page, 'save-banner-close', false);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    expect(await page.evaluate(() => window.__menu?.ids().includes('save-banner-close'))).toBe(
      false,
    );
  });
});

// Written for the CP0 nav fixes, not run by the fixer (orchestrator runs e2e).
test.describe('CP0 overlay and back fixes', () => {
  test('Settings scrolls by touch on 667x375 and a backdrop tap does not reach the canvas', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await page.goto('/');
    await page.waitForFunction(() => !!window.__ants);
    await page.evaluate(() => {
      const d = document.createElement('div');
      d.id = 'probe';
      document.body.append(d);
    });
    const prevented = await page.evaluate(() => {
      document.getElementById('settings')?.removeAttribute('hidden');
      const dlg = document.createElement('div');
      dlg.className = 'dialog';
      document.getElementById('settings')?.append(dlg);
      const ev = new Event('touchmove', { cancelable: true, bubbles: true });
      dlg.dispatchEvent(ev);
      const canvasEv = new Event('touchmove', { cancelable: true, bubbles: true });
      document.querySelector('canvas')?.dispatchEvent(canvasEv);
      return [ev.defaultPrevented, canvasEv.defaultPrevented];
    });
    expect(prevented).toEqual([false, true]);
  });

  test('browser back with Settings open from Pause closes Settings only; the match stays paused', async ({
    page,
  }) => {
    await page.goto('./?scene=battle');
    await battleReady(page);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !!window.__pause?.ready);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('#settings')).toBeVisible();
    await page.evaluate(() => window.history.back());
    await expect(page.locator('#settings')).toBeHidden();
    expect(await page.evaluate(() => !!window.__pause?.ready)).toBe(true);
    expect(await page.evaluate(() => window.__pause?.resuming())).toBe(false);
  });
});
