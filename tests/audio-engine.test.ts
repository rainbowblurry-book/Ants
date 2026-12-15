import { describe, expect, it } from 'vitest';
import { AudioEngine, type Ctx, LOOKAHEAD_S, type Param } from '../src/audio/engine.ts';
import { levels } from '../src/audio/mix.ts';
import { buildTrack, loopSeconds } from '../src/audio/music.ts';
import { sfxLayers } from '../src/audio/sfx.ts';

function param(): Param & { ramps: [number, number][]; sets: [number, number][] } {
  const p = {
    value: 0,
    ramps: [] as [number, number][],
    sets: [] as [number, number][],
    setValueAtTime(v: number, t: number) {
      p.sets.push([v, t]);
      p.value = v;
    },
    linearRampToValueAtTime(v: number, t: number) {
      p.ramps.push([v, t]);
    },
    cancelScheduledValues() {},
  };
  return p;
}

function fake() {
  const log = {
    created: [] as string[],
    started: [] as number[],
    gains: [] as ReturnType<typeof mkGain>[],
  };
  let time = 0;
  const node = () => ({ connect() {}, disconnect() {} });
  const mkGain = () => ({ ...node(), gain: param(), disconnected: false });
  const ctx = {
    get currentTime() {
      return time;
    },
    state: 'suspended',
    destination: node(),
    resumes: 0,
    suspends: 0,
    resume() {
      ctx.resumes++;
      return Promise.resolve();
    },
    suspend() {
      ctx.suspends++;
      return Promise.resolve();
    },
    createGain() {
      log.created.push('gain');
      const g = mkGain();
      g.disconnect = () => {
        g.disconnected = true;
      };
      log.gains.push(g);
      return g;
    },
    createOscillator() {
      log.created.push('osc');
      return {
        ...node(),
        type: '',
        frequency: param(),
        start: (t: number) => log.started.push(t),
        stop() {},
      };
    },
    createBiquadFilter() {
      log.created.push('filter');
      return { ...node(), type: '', frequency: param(), Q: param() };
    },
    createBufferSource() {
      log.created.push('buf');
      return {
        ...node(),
        buffer: null,
        loop: false,
        start: (t: number) => log.started.push(t),
        stop() {},
      };
    },
    createBuffer(_c: number, n: number) {
      return { getChannelData: () => new Float32Array(n) };
    },
  };
  return { ctx: ctx as unknown as Ctx & typeof ctx, log, advance: (s: number) => (time += s) };
}

const timers = () => {
  const t = { set: 0, cleared: 0 };
  return {
    t,
    api: {
      set: () => ++t.set,
      clear: () => {
        t.cleared++;
      },
    },
  };
};

describe('audio engine', () => {
  it('makes no context and no sound before the first tap (DR-092)', () => {
    const f = fake();
    let made = 0;
    const { api } = timers();
    const e = new AudioEngine(() => {
      made++;
      return f.ctx;
    }, api);
    e.playSfx('tap');
    e.playMusic('biome-1');
    e.setSettings({ music: 10, sfx: 10, muted: false });
    e.setDucked(true);
    e.pump();
    expect(made).toBe(0);
    expect(f.log.created).toEqual([]);
    expect(e.unlocked).toBe(false);
  });

  it('unlock resumes the context, wakes iOS with a buffer and plays the pop', () => {
    const f = fake();
    let made = 0;
    const e = new AudioEngine(() => {
      made++;
      return f.ctx;
    }, timers().api);
    e.unlock();
    expect(e.unlocked).toBe(true);
    expect(made).toBe(1);
    expect(f.log.started.length).toBe(1 + sfxLayers('pop').length); // iOS wake buffer + the pop
    expect(f.log.started[0]).toBe(0);
    expect(f.ctx.resumes).toBe(1);
    expect(f.log.created.filter((c) => c === 'buf').length).toBeGreaterThanOrEqual(2); // wake + noise of the pop
    expect(f.log.created).toContain('osc');
    e.unlock();
    expect(made).toBe(1);
    expect(f.ctx.resumes).toBe(2);
  });

  it('survives a browser without WebAudio', () => {
    const e = new AudioEngine(() => null, timers().api);
    e.unlock();
    expect(e.unlocked).toBe(false);
  });

  it('applies saved volumes and mute to the buses', () => {
    const f = fake();
    const e = new AudioEngine(() => f.ctx, timers().api);
    e.setSettings({ music: 40, sfx: 90, muted: false });
    e.unlock();
    const [sfx, music] = f.log.gains;
    const want = levels({ music: 40, sfx: 90, muted: false }, false);
    expect(sfx?.gain.ramps.at(-1)?.[0]).toBeCloseTo(want.sfx);
    expect(music?.gain.ramps.at(-1)?.[0]).toBeCloseTo(want.music);
    e.setSettings({ music: 40, sfx: 90, muted: true });
    expect(sfx?.gain.ramps.at(-1)?.[0]).toBe(0);
    expect(music?.gain.ramps.at(-1)?.[0]).toBe(0);
  });

  it('ducks music to 25% over 150 ms on Pause and drops battle SFX but not UI', () => {
    const f = fake();
    const e = new AudioEngine(() => f.ctx, timers().api);
    e.unlock();
    const music = f.log.gains[1];
    const open = music?.gain.ramps.at(-1)?.[0] as number;
    e.setDucked(true);
    const [v, t] = (music?.gain.ramps.at(-1) ?? [0, 0]) as [number, number];
    expect(v / open).toBeCloseTo(0.25);
    expect(t).toBeCloseTo(f.ctx.currentTime + 0.15);
    const before = f.log.created.length;
    e.playSfx('impact');
    expect(f.log.created.length).toBe(before);
    e.playSfx('tap');
    expect(f.log.created.length).toBeGreaterThan(before);
    e.setDucked(false);
    expect(music?.gain.ramps.at(-1)?.[0]).toBeCloseTo(open);
  });

  it('plays music a loop at a time, ahead of the clock, once', () => {
    const f = fake();
    const tm = timers();
    const e = new AudioEngine(() => f.ctx, tm.api);
    e.unlock();
    e.playMusic('biome-2');
    const first = f.log.started.length;
    expect(first).toBeGreaterThan(buildTrack(2, false).notes.length);
    expect(tm.t.set).toBe(1);
    e.playMusic('biome-2');
    expect(tm.t.set).toBe(1); // idempotent
    const loop = loopSeconds(buildTrack(2, false));
    e.pump();
    expect(f.log.started.length).toBe(first); // nothing new until the clock moves
    f.advance(loop - LOOKAHEAD_S + 0.2);
    e.pump();
    expect(f.log.started.length).toBeGreaterThan(first);
  });

  it('keeps a track requested before unlock and starts it on the tap', () => {
    const f = fake();
    const tm = timers();
    const e = new AudioEngine(() => f.ctx, tm.api);
    e.playMusic('boss-4');
    expect(tm.t.set).toBe(0);
    e.unlock();
    expect(tm.t.set).toBe(1);
  });

  it('switching tracks stops the old one and stopMusic clears the timer', () => {
    const f = fake();
    const tm = timers();
    const e = new AudioEngine(() => f.ctx, tm.api);
    e.unlock();
    e.playMusic('biome-1');
    e.playMusic('boss-1');
    expect(tm.t.cleared).toBe(1);
    expect(tm.t.set).toBe(2);
    expect(f.log.gains.filter((g) => g.disconnected)).toHaveLength(1);
    e.stopMusic();
    expect(tm.t.cleared).toBe(2);
  });

  it('suspends and wakes the context', () => {
    const f = fake();
    const e = new AudioEngine(() => f.ctx, timers().api);
    e.suspend();
    expect(f.ctx.suspends).toBe(0);
    e.unlock();
    e.suspend();
    e.wake();
    expect(f.ctx.suspends).toBe(1);
    expect(f.ctx.resumes).toBe(2);
  });
});
