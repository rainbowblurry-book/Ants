/**
 * HTML overlays in node: the one counted input lock (DR-094, DR-170) and the
 * overlay back layers (DR-090, DR-171).
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  acquireInputLock,
  bindInputSink,
  bindOverlayNav,
  htmlOverlayOpen,
  inputLockReasons,
  pushOverlayLayer,
} from '../src/html/overlayState.ts';
import { type HistoryLike, Nav, type NavAction } from '../src/ui/nav.ts';

afterEach(() => {
  bindInputSink(null);
  bindOverlayNav(null);
});

describe('the shared input lock', () => {
  it('Phaser input is on only at count 0: a rotate release never re-enables under an open overlay', () => {
    const calls: boolean[] = [];
    bindInputSink((on) => calls.push(on));
    calls.length = 0;
    const overlay = acquireInputLock('overlay');
    const rotate = acquireInputLock('rotate');
    expect(calls).toEqual([false]);
    expect(inputLockReasons()).toEqual(['overlay', 'rotate']);
    rotate();
    expect(calls).toEqual([false]);
    expect(htmlOverlayOpen()).toBe(true);
    overlay();
    expect(calls).toEqual([false, true]);
    expect(htmlOverlayOpen()).toBe(false);
  });

  it('a release is idempotent and cannot free another holder', () => {
    const calls: boolean[] = [];
    bindInputSink((on) => calls.push(on));
    calls.length = 0;
    const a = acquireInputLock('a');
    const b = acquireInputLock('b');
    a();
    a();
    expect(htmlOverlayOpen()).toBe(true);
    expect(calls).toEqual([false]);
    b();
    expect(calls).toEqual([false, true]);
  });
});

class FakeHistory implements HistoryLike {
  stack: unknown[] = [null];
  pushState(s: unknown): void {
    this.stack.push(s);
  }
  replaceState(s: unknown): void {
    this.stack[this.stack.length - 1] = s;
  }
  back(): void {
    this.stack.pop();
  }
}

describe('overlay back layers (DR-090, DR-171)', () => {
  function setup() {
    const h = new FakeHistory();
    const acts: NavAction[] = [];
    const nav = new Nav(h, (a) => acts.push(a));
    nav.scene = 'battle';
    bindOverlayNav(nav);
    return { h, nav, acts };
  }

  it('browser back closes Settings first and leaves Pause (and the match) alone', () => {
    const { nav } = setup();
    let paused = 1;
    nav.pushLayer('pause', () => {
      paused = 0;
    });
    let open = true;
    pushOverlayLayer(() => {
      open = false;
      return false;
    });
    expect(nav.goBack('browser')).toMatchObject({ kind: 'closeLayer' });
    expect(open).toBe(false);
    expect(paused).toBe(1);
    expect(nav.topLayer).toBe('pause');
  });

  it('Esc order: the install sheet, then Settings, then Pause', () => {
    const { nav } = setup();
    const order: string[] = [];
    nav.pushLayer('pause', () => order.push('pause'));
    pushOverlayLayer(() => {
      order.push('settings');
      return false;
    });
    pushOverlayLayer(() => {
      order.push('sheet');
      return false;
    });
    nav.goBack('esc');
    nav.goBack('esc');
    nav.goBack('esc');
    expect(order).toEqual(['sheet', 'settings', 'pause']);
  });

  it('a sub view that stays open (Credits) keeps the layer on top', () => {
    const { nav } = setup();
    let credits = true;
    pushOverlayLayer(() => {
      if (credits) {
        credits = false;
        return true;
      }
      return false;
    });
    nav.goBack('esc');
    expect(nav.topLayer).not.toBeNull();
    nav.goBack('esc');
    expect(nav.topLayer).toBeNull();
  });

  it('closing by other means removes the layer, so back does not hit a stale one', () => {
    const { nav, acts } = setup();
    const remove = pushOverlayLayer(() => false);
    remove();
    expect(nav.topLayer).toBeNull();
    nav.goBack('esc');
    expect(acts).toEqual([{ kind: 'openPause' }]);
  });
});
