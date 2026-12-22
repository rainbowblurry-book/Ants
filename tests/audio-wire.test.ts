/**
 * The audio wiring (src/audio/wire.ts) with a fake game and page: which music plays behind Pause
 * (DR-171, J56), silence behind the rotate overlay (DR-094) and on a hidden page, and a stopped
 * context that starts again on the next touch.
 */
import type * as Phaser from 'phaser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audioBattle, audioBattleEnd, engine } from '../src/audio/index.ts';
import type { MatchLike } from '../src/audio/observer.ts';
import { wireAudio } from '../src/audio/wire.ts';
import type { SaveService } from '../src/save/service.ts';

type Fn = (e: unknown) => void;

/** `on(name, fn)` and `fire(name)`, for the game's events and the page's. */
function emitter() {
  const map = new Map<string, Fn[]>();
  return {
    on: (n: string, f: Fn) => void map.set(n, [...(map.get(n) ?? []), f]),
    fire: (n: string, e: unknown = {}) => {
      for (const f of map.get(n) ?? []) f(e);
    },
  };
}

class FakeElement {
  constructor(private readonly button = false) {}
  closest() {
    return this.button ? this : null;
  }
}

function rig() {
  const page = emitter();
  const events = emitter();
  const doc = { visibilityState: 'visible', addEventListener: page.on };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('Element', FakeElement);
  const status: Record<string, 'active' | 'paused' | undefined> = {};
  const canvas = new FakeElement();
  const game = {
    events,
    canvas,
    isPaused: false,
    scene: {
      isActive: (k: string) => status[k] === 'active',
      isPaused: (k: string) => status[k] === 'paused',
    },
  };
  const save = { settings: { music: 70, sfx: 80, muted: false }, onSettings: () => () => {} };
  wireAudio(game as unknown as Phaser.Game, save as unknown as SaveService);
  const calls: string[] = [];
  let made = false;
  let running = false;
  vi.spyOn(engine, 'unlocked', 'get').mockImplementation(() => made);
  vi.spyOn(engine, 'running', 'get').mockImplementation(() => running);
  vi.spyOn(engine, 'unlock').mockImplementation(() => {
    made = true;
    running = true;
  });
  vi.spyOn(engine, 'suspend').mockImplementation(() => {
    running = false;
  });
  vi.spyOn(engine, 'wake').mockImplementation(() => {
    running = true;
  });
  vi.spyOn(engine, 'playSfx').mockImplementation((n) => void calls.push(n));
  const music = vi.spyOn(engine, 'playMusic').mockImplementation(() => {});
  return {
    page,
    events,
    doc,
    status,
    canvas,
    game,
    calls,
    running: () => running,
    interrupt: () => {
      running = false;
    },
    frame: () => {
      events.fire('prestep');
      return { track: music.mock.calls.at(-1)?.[0], ducked: engine.isDucked };
    },
  };
}

const MATCH: MatchLike = {
  events: [],
  shot: null,
  shots: [],
  ants: [],
  streams: { cosmetic: { int: () => 0 } } as unknown as MatchLike['streams'],
  turns: { timerLeft: null },
};

describe('audio wiring', () => {
  let r: ReturnType<typeof rig>;
  beforeEach(() => {
    r = rig();
  });
  afterEach(() => {
    audioBattleEnd();
    engine.setDucked(false);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("Pause ducks the battle's own track and never swaps it for the menu theme", () => {
    expect(r.frame()).toEqual({ track: 'biome-1', ducked: false });
    audioBattle(MATCH, 2, true, true);
    r.status.battle = 'active';
    expect(r.frame()).toEqual({ track: 'boss-2', ducked: false });
    r.status.battle = 'paused';
    r.status.pause = 'active';
    expect(r.frame()).toEqual({ track: 'boss-2', ducked: true });
    r.status.battle = 'active';
    r.status.pause = undefined;
    expect(r.frame()).toEqual({ track: 'boss-2', ducked: false });
  });

  it('stays silent behind the rotate overlay, whatever the page does', () => {
    r.page.fire('pointerup', { type: 'pointerup', target: r.canvas });
    expect(r.running()).toBe(true);
    r.game.isPaused = true;
    r.events.fire('pause');
    expect(r.running()).toBe(false);
    // The phone is locked and unlocked in portrait: Phaser emits `resume`, the page shows again.
    r.doc.visibilityState = 'hidden';
    r.page.fire('visibilitychange');
    r.doc.visibilityState = 'visible';
    r.events.fire('resume');
    r.page.fire('visibilitychange');
    r.page.fire('pointerup', { type: 'pointerup', target: null });
    expect(r.running()).toBe(false);
    r.game.isPaused = false;
    r.events.fire('resume');
    expect(r.running()).toBe(true);
  });

  it('a first tap on the rotate overlay unlocks the sound but leaves it asleep', () => {
    r.game.isPaused = true;
    r.page.fire('pointerup', { type: 'pointerup', target: null });
    expect(engine.unlocked).toBe(true);
    expect(r.running()).toBe(false);
  });

  it('the next touch restarts a context the system stopped', () => {
    r.page.fire('keydown', { type: 'keydown', target: null });
    r.interrupt();
    r.page.fire('pointerup', { type: 'pointerup', target: new FakeElement(true) });
    expect(r.running()).toBe(true);
    expect(r.calls).toEqual(['tap']);
  });

  it('a canvas tap blips in the menus and on Pause, not while the battle is played', () => {
    const tap = () => r.page.fire('pointerup', { type: 'pointerup', target: r.canvas });
    tap(); // unlock
    tap();
    expect(r.calls).toHaveLength(1);
    r.status.battle = 'active';
    tap();
    expect(r.calls).toHaveLength(1);
    r.status.battle = 'paused';
    tap();
    expect(r.calls).toHaveLength(2);
  });
});
