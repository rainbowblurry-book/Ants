/**
 * CP1 fixes on the stage 8 screens (Results, Comic, Album, Wardrobe): the sheet never outlives its
 * scene, the page viewers' arrows never move the focus, the Wardrobe tab widths, and the text
 * pairs these screens draw (DR-080, J29). Pure: Phaser is mocked away.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tabWidths } from '../src/game/rewards.ts';
import { FocusManager } from '../src/ui/focus.ts';
import { PagerFocus } from '../src/ui/pagerFocus.ts';
import { contrast } from '../tools/contrast.ts';
import { loadTheme, resolveSemanticColors } from '../tools/gen-theme.ts';

// The sheet's Phaser-backed imports: a ring that does nothing, and the modal depth.
vi.mock('../src/ui/components', () => ({
  FocusRing: class {
    setDepth() {
      return this;
    }
    destroy() {}
  },
}));
vi.mock('../src/ui/ConfirmModal', () => ({ MODAL_DEPTH: 20_000 }));

/** Just enough of a Phaser scene for `Sheet`: `add.rectangle` and an event emitter. */
function fakeScene() {
  const handlers = new Map<string, Set<() => void>>();
  const events = {
    once(name: string, fn: () => void) {
      const set = handlers.get(name) ?? new Set();
      set.add(fn);
      handlers.set(name, set);
    },
    off(name: string, fn: () => void) {
      handlers.get(name)?.delete(fn);
    },
    emit(name: string) {
      const set = handlers.get(name);
      if (!set) return;
      handlers.delete(name);
      for (const fn of set) fn();
    },
    count(name: string) {
      return handlers.get(name)?.size ?? 0;
    },
  };
  const destroyed: string[] = [];
  const obj = {
    setOrigin: () => obj,
    setInteractive: () => obj,
    setDepth: () => obj,
    on: () => obj,
    destroy: () => destroyed.push('rect'),
  };
  return { events, add: { rectangle: () => obj }, destroyed };
}

function fakeNav() {
  const layers: string[] = [];
  return {
    layers,
    pushLayer: (id: string) => layers.push(id),
    removeLayer: (id: string) => {
      for (let i = layers.length - 1; i >= 0; i--) if (layers[i] === id) layers.splice(i, 1);
    },
  };
}

describe('a sheet never outlives its scene (B1, DR-090)', () => {
  beforeEach(() => {
    vi.stubGlobal('window', new EventTarget());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function openSheet() {
    const { Sheet, sheetOpen } = await import('../src/ui/sheet.ts');
    const scene = fakeScene();
    const nav = fakeNav();
    const focus = new FocusManager();
    let dismissed = 0;
    const sheet = new Sheet(scene as never, {
      focus,
      nav: nav as never,
      onDismiss: () => {
        dismissed++;
      },
    });
    return { sheet, scene, nav, focus, sheetOpen, dismissed: () => dismissed };
  }

  it('the scene shutting down closes it: no back layer, no B listener, no open state', async () => {
    const o = await openSheet();
    expect(o.sheetOpen()).toBe(true);
    expect(o.nav.layers).toEqual(['sheet']);
    expect(o.focus.depth).toBe(2);
    o.scene.events.emit('shutdown');
    expect(o.sheetOpen()).toBe(false);
    expect(o.sheet.isOpen).toBe(false);
    // The next screen's back is its own again (Battle: Pause).
    expect(o.nav.layers).toEqual([]);
    expect(o.focus.depth).toBe(1);
    expect(o.scene.destroyed).toEqual(['rect']);
    // B no longer reaches the old sheet, and the shutdown closed it without a dismiss.
    window.dispatchEvent(Object.assign(new Event('keydown'), { key: 'b' }));
    expect(o.dismissed()).toBe(0);
  });

  it('B dismisses an open sheet; closing it drops the shutdown hook', async () => {
    const o = await openSheet();
    expect(o.scene.events.count('shutdown')).toBe(1);
    window.dispatchEvent(Object.assign(new Event('keydown'), { key: 'B' }));
    expect(o.dismissed()).toBe(1);
    expect(o.sheetOpen()).toBe(false);
    expect(o.nav.layers).toEqual([]);
    expect(o.scene.events.count('shutdown')).toBe(0);
  });
});

describe('the page viewers keep the arrows for paging (B2, UI.md §4.4)', () => {
  const item = (id: string, x: number) => ({
    id,
    radius: 16,
    rect: () => ({ x, y: 460, w: 128, h: 64 }),
    enabled: () => true,
    activate: vi.fn(),
  });

  it('arrows never move the focus (the next Enter pages instead of pressing Skip)', () => {
    const f = new PagerFocus();
    const skip = item('skip', 40);
    const next = item('next', 744);
    f.register(skip);
    f.register(next);
    for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']) {
      expect(f.keyDown(k)).toBe(false);
      expect(f.current).toBeNull();
    }
    f.keyDown('Enter');
    f.keyUp('Enter');
    expect(skip.activate).not.toHaveBeenCalled();
    // A plain FocusManager would have moved to a button.
    const plain = new FocusManager();
    plain.register(item('skip', 40));
    plain.keyDown('ArrowRight');
    expect(plain.current?.id).toBe('skip');
  });

  it('Tab still reaches the buttons, and Enter then presses the one Tab chose', () => {
    const f = new PagerFocus();
    const skip = item('skip', 40);
    f.register(skip);
    f.register(item('next', 744));
    f.keyDown('Tab');
    expect(f.current?.id).toBe('skip');
    f.keyDown('ArrowRight');
    expect(f.current?.id).toBe('skip');
    f.keyDown('Enter');
    f.keyUp('Enter');
    expect(skip.activate).toHaveBeenCalledTimes(1);
  });

  it('a pointer-down lets go of the focus, so Enter pages again', () => {
    const f = new PagerFocus();
    f.register(item('skip', 40));
    f.keyDown('Tab');
    f.pointerDown();
    expect(f.current).toBeNull();
    expect(f.ringVisible).toBe(false);
  });
});

describe('Wardrobe option tabs share the panel by their labels (B8, DR-087)', () => {
  it('full-size labels fit: each gets its label + padding, the spare is shared, total kept', () => {
    const w = tabWidths([90, 75, 70], [70, 59, 55], 328, 8, 8);
    expect(w.reduce((a, b) => a + b, 0)).toBe(328 - 16);
    expect(w.every((x, i) => x >= ([90, 75, 70][i] as number) + 16)).toBe(true);
  });

  it('a longer locale falls back to the floor size, which still fits every label', () => {
    // en-XA: "Ttriinkeet", "Daancee", "Naamee" at 28 and at the 22 floor.
    const full = [124, 105, 100];
    const floor = [97, 82, 78];
    const w = tabWidths(full, floor, 328, 8, 8);
    expect(w.reduce((a, b) => a + b, 0)).toBe(312);
    w.forEach((x, i) => {
      expect(x - 16).toBeGreaterThanOrEqual(floor[i] as number);
    });
  });

  it('with no room even at the floor, the widths still add up to the room', () => {
    const w = tabWidths([300, 300, 300], [200, 200, 200], 328, 8, 8);
    expect(w.reduce((a, b) => a + b, 0)).toBe(312);
  });
});

describe('text pairs on the stage 8 screens (B4, DR-080, J29)', () => {
  const colors = resolveSemanticColors(loadTheme());
  const hex = (n: string) => {
    const c = colors[n];
    if (!c) throw new Error(`no colour ${n}`);
    return c.hex;
  };

  it.each([
    ['NEW and Gold! pills, weapon-card ribbon', 'ink', 'action'],
    ['"In battle" tag', 'panel', 'ink'],
    ['slot captions, reward row', 'ink', 'secondary'],
  ])('%s: %s on %s reaches 4.5', (_where, text, fill) => {
    expect(contrast(hex(text), hex(fill))).toBeGreaterThanOrEqual(4.5);
  });

  it('white on action fails, and no text works on the move-fill strip (why the ink tag)', () => {
    expect(contrast(hex('meaning-white'), hex('action'))).toBeLessThan(4.5);
    for (const text of ['ink', 'panel', 'meaning-white'])
      expect(contrast(hex(text), hex('move-fill'))).toBeLessThan(4.5);
  });

  it('the screens never draw white or panel text on an action fill', () => {
    for (const f of ['src/ui/RewardRow.ts', 'src/scenes/Album.ts', 'src/ui/WeaponCard.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/color\['meaning-white'\]/);
    }
    const card = readFileSync('src/ui/WeaponCard.ts', 'utf8');
    expect(card).not.toMatch(/'title',\s*color\.action/);
  });
});
