import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, type TestInfo } from '@playwright/test';

/** Opens the game with a query and collects page errors. */
export async function openGame(
  page: Page,
  query: string,
  hook: '__battle' | '__uilab',
): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  // The game starts at Boot now; the Battle tests use the direct-entry path (`?scene=battle`).
  const q =
    hook === '__battle' && !/[?&]scene=/.test(query)
      ? `${query.includes('?') ? query : '?'}${query.includes('?') && query.length > 1 ? '&' : ''}scene=battle`
      : query;
  await page.goto(`./${q}`);
  await page.waitForFunction(
    (h) => (window as unknown as Record<string, { ready?: boolean }>)[h]?.ready === true,
    hook,
    {
      timeout: 30_000,
    },
  );
  // The splash fades out over the canvas; input reaches the game after it.
  await expect(page.locator('#splash')).toBeHidden();
  return errors;
}

/**
 * CSS position of a logical point on the FIT canvas (W x 540, OVR-013). With
 * `centred`, x is in a scene whose 0..960 sits in the middle (Pause, UiLab).
 */
export async function cssPoint(
  page: Page,
  x: number,
  y: number,
  centred = false,
): Promise<{ x: number; y: number }> {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  const per = box.height / 540;
  const off = centred ? (box.width / per - 960) / 2 : 0;
  return { x: box.x + (x + off) * per, y: box.y + y * per };
}

/** The screen width W in logical px (OVR-013). */
export async function screenW(page: Page): Promise<number> {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  return Math.round((box.width / box.height) * 540);
}

/** Saves a screenshot into test-results, and into SHOTS_OUT (or STAGE4_OUT) when set. */
export async function saveShot(page: Page, info: TestInfo, name: string): Promise<void> {
  const file = `${name}-${info.project.name}.png`;
  const buf = await page.screenshot({ path: info.outputPath(file) });
  const out = process.env.SHOTS_OUT ?? process.env.STAGE4_OUT;
  if (out) {
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, file), buf);
  }
}

/**
 * Waits until the menu button `id` exists and nothing that covers its centre is still mid-tween
 * (a card popping in, a row revealing, a confirm card scaling up). On CI's slowest runners a tap
 * aimed at a button's final rect during its pop-in misses it. Looping tweens (pulses, idles) are
 * ignored. A wait that runs out is not a failure: the tap goes ahead and the test's own check
 * reports what happened.
 */
export async function settledTarget(page: Page, id: string): Promise<void> {
  await page.waitForFunction((i) => window.__menu?.ids().includes(i) === true, id, {
    timeout: 10_000,
  });
  await page
    .waitForFunction(
      (i) => {
        const menu = window.__menu;
        const game = window.__ants?.game;
        const r = menu?.rect(i);
        if (!menu || !game || !r) return true;
        if (!menu.modalSettled()) return false;
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        for (const sc of game.scene.getScenes(true)) {
          for (const tw of sc.tweens.getTweens()) {
            if (
              tw.isInfinite ||
              (tw.data ?? []).some((d) => (d as { repeat?: number }).repeat === -1)
            )
              continue;
            for (const t of (tw.targets ?? []) as { getBounds?: () => Phaser.Geom.Rectangle }[]) {
              const b = t?.getBounds?.();
              if (b?.contains(cx, cy)) return false;
            }
          }
        }
        return true;
      },
      id,
      { timeout: 10_000, polling: 'raf' },
    )
    .catch(async () => {
      if (!process.env.CI) return;
      // Say what still moved over the button, for the job log.
      const busy = await page
        .evaluate((i) => {
          const r = window.__menu?.rect(i);
          const game = window.__ants?.game;
          if (!r || !game) return 'no rect or game';
          const out: string[] = [];
          for (const sc of game.scene.getScenes(true))
            for (const tw of sc.tweens.getTweens())
              out.push(
                `${sc.scene.key}:${tw.duration}ms:${tw.isInfinite}:${tw.targets?.length ?? 0}`,
              );
          return `${i} ${JSON.stringify(r)} tweens ${out.join(' ')}`;
        }, id)
        .catch((e: unknown) => `diagnostics failed: ${String(e)}`);
      console.log(`SETTLE-TIMEOUT ${busy}`);
    });
  // Phaser adds a new interactive object to its hit list on the next game step (InputPlugin
  // preUpdate), so a click in the same frame the button appeared hits nothing. A person can't tap
  // that fast; on slow CI the test could. Wait two game steps.
  const f0 = await page.evaluate(() => window.__ants?.game.loop.frame ?? 0);
  await page.waitForFunction((f) => (window.__ants?.game.loop.frame ?? f + 2) >= f + 2, f0, {
    timeout: 10_000,
    polling: 'raf',
  });
}

/** The page errors of each test's page, for the failure message of a wait that times out. */
export const pageErrors = new WeakMap<Page, string[]>();

/** Run a wait; on a timeout, say what the page was doing (CI-only failures have no trace). */
export async function explained(
  page: Page,
  what: string,
  wait: () => Promise<unknown>,
): Promise<void> {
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
                  leaving: hook?.leaving?.(),
                  presses: (window as unknown as { __pressTrace?: string[] }).__pressTrace,
                  ids: hook?.ids(),
                  // What the last pointer press would hit, top first: finds a cover over a button.
                  hits: game?.scene.getScenes(true).map((sc) => {
                    const p = sc.input.activePointer;
                    const list = (sc.input as unknown as { _list: Phaser.GameObjects.GameObject[] })
                      ._list;
                    const hit = sc.input.manager.hitTest(p, list, sc.cameras.main);
                    // The DOM element at that point: anything above the canvas takes the press.
                    const cv = game.canvas.getBoundingClientRect();
                    const ex = cv.left + (p.x * cv.width) / game.scale.width;
                    const ey = cv.top + (p.y * cv.height) / game.scale.height;
                    const el = document.elementFromPoint(ex, ey);
                    const fade = document.getElementById('screen-fade');
                    return {
                      key: sc.scene.key,
                      dom: el ? `${el.tagName}#${el.id}.${el.className}` : null,
                      fade: fade ? getComputedStyle(fade).pointerEvents : null,
                      at: [Math.round(p.x), Math.round(p.y)],
                      down: p.isDown,
                      hit: hit.map((o) => {
                        const g = o as Phaser.GameObjects.Zone;
                        return `${g.type}:${g.name}:d${g.depth}:${Math.round(g.width)}x${Math.round(g.height)}`;
                      }),
                    };
                  }),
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
