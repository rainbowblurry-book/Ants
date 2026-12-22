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
import { cssPoint, explained, pageErrors, settledTarget } from './helpers';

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
  pageErrors.set(page, errors);
  page.on('pageerror', (e) => {
    errors.push(e.message);
    // CI-only failures have no trace: put the error and its stack in the job log.
    if (process.env.CI) console.log(`PAGEERROR ${e.stack ?? e.message}`);
  });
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

const facts = (page: Page): Promise<Facts> => page.evaluate(() => window.__menu?.facts() ?? {});
const ids = (page: Page): Promise<string[]> => page.evaluate(() => window.__menu?.ids() ?? []);
const saveOf = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('ants.save.v1') ?? 'null'));

async function tapId(page: Page, id: string, touch: boolean): Promise<void> {
  await settledTarget(page, id);
  const r = await page.evaluate((i) => window.__menu?.rect(i) ?? null, id);
  if (!r) throw new Error(`no rect ${id}`);
  const p = await cssPoint(page, r.x + r.w / 2, r.y + r.h / 2, true);
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

async function battleReady(page: Page): Promise<void> {
  await explained(page, 'battle ready', () =>
    page.waitForFunction(() => window.__battle?.ready === true, null, { timeout: 20_000 }),
  );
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
    // Level 70 is in Biome 7: its music plays, not Biome 1's.
    await expect.poll(() => page.evaluate(() => window.__ants?.audio.playing)).toBe('biome-7');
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

    // Again, and lost this time: the losing tune plays, not the winning one (OVR-046).
    await tapId(page, 'again', touch);
    await battleReady(page);
    await page.evaluate(() => {
      const w = window as unknown as { heard: string[] };
      w.heard = [];
      const engine = window.__ants?.audio;
      if (!engine) return;
      const play = engine.playSfx.bind(engine);
      engine.playSfx = (name) => {
        w.heard.push(name);
        play(name);
      };
    });
    await page.evaluate(() => window.__battle?.knockOut(0));
    await scene(page, 'results');
    const heard = await page.evaluate(() => (window as unknown as { heard: string[] }).heard);
    expect(heard).toContain('lose');
    expect(heard).not.toContain('win');
    await page.waitForFunction(() => window.__menu?.facts().live === true);
    await page.keyboard.press('Enter'); // Back to map
    await scene(page, 'levelSelect');
    expect(errors).toEqual([]);
  });
});

/** A save with Levels 1–3 cleared and the Biome 1 comic seen: Level 4 is next. */
const AFTER_L3 = {
  v: 1,
  progress: {
    '1': { done: true, goals: 1, skipped: false, losses: 0, bestTurns: 6 },
    '2': { done: true, goals: 1, skipped: false, losses: 0, bestTurns: 6 },
    '3': { done: true, goals: 1, skipped: false, losses: 0, bestTurns: 8 },
  },
  level0: { p1Done: true, trialsUsed: [], previewResult: '' },
  comicsSeen: ['1'],
  unlocks: [],
  wardrobe: {},
};

/** Samples a rect-returning probe on every frame for `ms`, in the page. */
async function sampleFrames(
  page: Page,
  probe: 'next' | 'sign',
  ms: number,
): Promise<{ x: number; y: number; w: number; h: number; angle?: number }[]> {
  return page.evaluate(
    ({ probe, ms }) =>
      new Promise<{ x: number; y: number; w: number; h: number; angle?: number }[]>((done) => {
        const out: { x: number; y: number; w: number; h: number; angle?: number }[] = [];
        const t0 = performance.now();
        const step = () => {
          const b =
            probe === 'next'
              ? (window.__hud?.faceBounds('level0Next') ?? null)
              : ((window.__menu?.facts().signFace as
                  | { x: number; y: number; w: number; h: number; angle: number }
                  | null
                  | undefined) ?? null);
          if (b) out.push(b);
          if (performance.now() - t0 < ms) requestAnimationFrame(step);
          else done(out);
        };
        requestAnimationFrame(step);
      }),
    { probe, ms },
  );
}

const centre = (r: { x: number; y: number; w: number; h: number }) => ({
  x: r.x + r.w / 2,
  y: r.y + r.h / 2,
});

test.describe('CP1 fixes (HUD, Level 0, Dot cards)', () => {
  test('C1 + B8: the sign wiggles about its middle; its plate reads "Training" on 88x24', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    expect((await facts(page)).signPlate).toEqual({ w: 88, h: 24, text: 'Training' });
    const hit = await page.evaluate(() => window.__menu?.rect('level0') ?? null);
    if (!hit) throw new Error('no sign');
    const samples = await sampleFrames(page, 'sign', 1500);
    // CI runners draw about 7 frames a second; a few frames are enough to see the centre hold.
    expect(samples.length).toBeGreaterThan(3);
    const c = centre(hit);
    for (const b of samples) {
      const m = centre(b);
      expect(Math.abs(m.x - c.x)).toBeLessThan(1);
      expect(Math.abs(m.y - c.y)).toBeLessThan(1);
    }
    // It does wiggle (reduced motion is off in the test browsers).
    const angles = samples.map((b) => b.angle ?? 0);
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(0.5);
    expect(errors).toEqual([]);
  });

  test('A3 + C1 + B12 + B5: a Practice replay: kit tray, the Next pulse stays put, N and H keys, Esc goes to the map', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch, NEW_SAVE_DONE_P1);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    await tapId(page, 'level0', touch);
    await expect.poll(async () => (await facts(page)).card).toBe('level0');
    await tapId(page, 'practice', touch);
    await battleReady(page);
    const s = await page.evaluate(() => (window.__hud as HudHook).state());
    // A3: the Practice kit (3 slots) before the Sneak Shot offer.
    expect(s.tray).toEqual(['seed', 'dewdrop', 'pollen']);
    expect(await page.evaluate(() => Object.keys(window.__hud?.rects() ?? {}))).not.toContain(
      'slot3',
    );
    // B12: H closes the open Dot card (as a tap on it does).
    await expect
      .poll(async () => (await page.evaluate(() => window.__hud?.state().level0?.dot)) ?? null)
      .toMatchObject({ mode: 'open' });
    const before = (await page.evaluate(() => window.__hud?.state().level0?.dot)) ?? null;
    await page.keyboard.press('h');
    const after = (await page.evaluate(() => window.__hud?.state().level0?.dot)) ?? null;
    expect(after).not.toEqual(before);
    await passToNext(page);
    // C1: the Next pill pops and pulses about its own middle.
    const r = await page.evaluate(() => window.__hud?.rects().level0Next ?? null);
    if (!r) throw new Error('no Next');
    const samples = await sampleFrames(page, 'next', 1400);
    // CI runners draw about 7 frames a second; a few frames are enough to see the centre hold.
    expect(samples.length).toBeGreaterThan(3);
    for (const b of samples) {
      expect(Math.abs(centre(b).x - centre(r).x)).toBeLessThan(1);
      expect(Math.abs(centre(b).y - centre(r).y)).toBeLessThan(1);
    }
    expect(
      Math.max(...samples.map((b) => b.w)) - Math.min(...samples.map((b) => b.w)),
    ).toBeGreaterThan(2);
    // A3: the chips join the tray once offered (DR-152: 3, then 6).
    await toPlayerAim(page);
    await expect
      .poll(async () => (await page.evaluate(() => window.__hud?.state().tray)) ?? [])
      .toEqual(['seed', 'dewdrop', 'pollen', 'grub', 'roller', 'plop']);
    expect(await page.evaluate(() => Object.keys(window.__hud?.rects() ?? {}))).toContain('slot5');
    // B12: N is Next.
    await page.keyboard.press('n');
    await scene(page, 'results');
    expect((await facts(page)).card).toBe('ready');
    // B5: a replay is not pushed into Level 1: Esc (or Skip, or back) goes to the map.
    await page.keyboard.press('Escape');
    await scene(page, 'levelSelect');
    expect(errors).toEqual([]);
  });

  test('B5: Skip on a replayed Practice Ready card goes to the map', async ({ page }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch, NEW_SAVE_DONE_P1);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    await tapId(page, 'level0', touch);
    await expect.poll(async () => (await facts(page)).card).toBe('level0');
    await tapId(page, 'practice', touch);
    await battleReady(page);
    await passToNext(page);
    await page.keyboard.press('n');
    await scene(page, 'results');
    await tapId(page, 'ready-skip', touch);
    await scene(page, 'levelSelect');
    expect(errors).toEqual([]);
  });

  test('A1 + A3: Level 1 has one Seed slot, the tutorial Dot card and the gauge highlight', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const seed = { ...NEW_SAVE_DONE_P1, comicsSeen: ['1'] };
    const errors = await openMenus(page, touch, seed);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    await tapId(page, 'node1', touch);
    await expect.poll(async () => (await facts(page)).selected).toBe(1);
    await tapId(page, 'play', touch);
    await battleReady(page);
    const s = await page.evaluate(() => (window.__hud as HudHook).state());
    expect(s.tray).toEqual(['seed']);
    const keys = await page.evaluate(() => Object.keys(window.__hud?.rects() ?? {}));
    expect(keys).toContain('slot0');
    expect(keys).not.toContain('slot1');
    expect(s.campaign?.cards).toEqual(['teach']);
    await toPlayerAim(page);
    await expect
      .poll(async () => (await page.evaluate(() => window.__hud?.state().campaign)) ?? null)
      .toMatchObject({ dot: { id: 'teach' }, gaugeRing: true });
    // On a slow phone the card may already have collapsed to the bubble after its 8 s (DR-151);
    // H reopens it (DR-121, OVR-042).
    const mode = await page.evaluate(() => window.__hud?.state().campaign?.dot?.mode);
    if (mode === 'bubble') await page.keyboard.press('h');
    await expect
      .poll(async () => (await page.evaluate(() => window.__hud?.state().campaign)) ?? null)
      .toMatchObject({ dot: { id: 'teach', mode: 'open' }, gaugeRing: true });
    // Seen once (a `tip.` unlock, OVR-036).
    expect((await saveOf(page)).unlocks).toContain('tip.teach.1');
    expect(errors).toEqual([]);
  });

  test('A1 + C3: Level 4 opens with the Dewdrop card; Try it picks Dewdrop; New! tag', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch, AFTER_L3);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    await tapId(page, 'node4', touch);
    await expect.poll(async () => (await facts(page)).selected).toBe(4);
    await tapId(page, 'play', touch);
    // The card closes itself after 2200 ms (DR-142): on a slow CI runner that passes before the
    // test can tap. Hold the HUD's clock from its first frame so the tap reaches an open card.
    await page.waitForFunction(
      () => {
        const hud = window.__ants?.game.scene.getScene('hud');
        if (!hud?.sys.isActive()) return false;
        hud.time.paused = true;
        return true;
      },
      null,
      { polling: 'raf', timeout: 20_000 },
    );
    await battleReady(page);
    let s = await page.evaluate(() => (window.__hud as HudHook).state());
    expect(s.tray).toEqual(['seed', 'dewdrop']);
    expect(s.campaign).toMatchObject({ weaponCard: 'dewdrop', newTag: 'dewdrop' });
    expect(s.weapon).toBe('seed');
    const r = await page.evaluate(() => window.__hud?.rects().wcardTry ?? null);
    if (!r) throw new Error('no Try it');
    // Enter is Try it (OVR-042). It acts at once, while a button tap waits for the HUD clock the
    // test holds.
    await page.keyboard.press('Enter');
    await expect
      .poll(
        async () => (await page.evaluate(() => window.__hud?.state().campaign?.weaponCard)) ?? null,
      )
      .toBeNull();
    await page.evaluate(() => {
      const hud = window.__ants?.game.scene.getScene('hud');
      if (hud) hud.time.paused = false;
    });
    s = await page.evaluate(() => (window.__hud as HudHook).state());
    // C3: the "Try it" start weapon (DR-142) is the one picked; picking it clears New!.
    expect(s.weapon).toBe('dewdrop');
    expect(s.campaign?.newTag).toBeNull();
    const save = await saveOf(page);
    expect(save.unlocks).toEqual(expect.arrayContaining(['tip.wcard.dewdrop', 'tip.new.dewdrop']));
    await toPlayerAim(page);
    await expect
      .poll(async () => (await page.evaluate(() => window.__hud?.state().campaign?.dot)) ?? null)
      .toMatchObject({ id: 'dewdrop' });
    expect(errors).toEqual([]);
  });

  test('A1: "Retry with a hint" shows the hint card and pulses the suggested weapon', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const seed = {
      ...AFTER_L3,
      progress: {
        ...AFTER_L3.progress,
        '4': { done: false, goals: 0, skipped: false, losses: 2 },
      },
      unlocks: ['tip.wcard.dewdrop'],
    };
    const errors = await openMenus(page, touch, seed);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    await tapId(page, 'node4', touch);
    await expect.poll(async () => (await facts(page)).selected).toBe(4);
    await tapId(page, 'play', touch);
    await battleReady(page);
    await page.evaluate(() => window.__battle?.knockOut(0));
    await scene(page, 'results');
    await page.waitForFunction(() => window.__menu?.facts().live === true);
    await tapId(page, 'hint', touch);
    await battleReady(page);
    const s = await page.evaluate(() => (window.__hud as HudHook).state());
    expect(s.campaign).toMatchObject({ cards: ['hint'], pulse: 'dewdrop', weaponCard: null });
    await toPlayerAim(page);
    await expect
      .poll(async () => (await page.evaluate(() => window.__hud?.state().campaign)) ?? null)
      .toMatchObject({ dot: { id: 'hint', mode: 'open' }, pulsing: true });
    expect(errors).toEqual([]);
  });

  test('C3: the Preview team bars are full at 300 (player) and 120 (2 × 60 rivals)', async ({
    page,
  }, info) => {
    const touch = !!info.project.use.hasTouch;
    const errors = await openMenus(page, touch, NEW_SAVE_DONE_P1);
    await page.keyboard.press('Enter');
    await scene(page, 'levelSelect');
    await tapId(page, 'level0', touch);
    await expect.poll(async () => (await facts(page)).card).toBe('level0');
    await tapId(page, 'preview', touch);
    await expect.poll(async () => await ids(page)).toContain('intro-go');
    await page.keyboard.press('Enter');
    await battleReady(page);
    const s = await page.evaluate(() => (window.__hud as HudHook).state());
    expect(s.teamMax).toEqual([300, 120]);
    expect(s.tray).toHaveLength(6);
    expect(errors).toEqual([]);
  });
});
