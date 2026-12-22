import { describe, expect, it } from 'vitest';
import { envelope, lengthOf, midiToHz, osc } from '../src/audio/layers.ts';
import { DUCK_LEVEL, DUCK_RAMP_S, levels, taper } from '../src/audio/mix.ts';
import {
  BIOME_COUNT,
  BIOME_VOICES,
  BOSS_TEMPO,
  buildTrack,
  degreeToMidi,
  LOOP_STEPS,
  loopSeconds,
  scheduleLoop,
  stepSeconds,
} from '../src/audio/music.ts';
import { fireSfx, SFX_NAMES, sfxLayers } from '../src/audio/sfx.ts';
import { voiceLayers } from '../src/audio/voice.ts';
import { Rng } from '../src/sim/rng.ts';

describe('layers', () => {
  it('shapes a trapezoid envelope and clamps long attacks', () => {
    const l = osc('sine', 0.1, 1, 440, 440, 0.5, 0.2, 0.3);
    const e = envelope(l);
    expect(e.map((p) => p.v)).toEqual([0, 0.5, 0.5, 0]);
    expect(e.map((p) => p.t)).toEqual([0.1, 0.1 + 0.2, 0.1 + 1 - 0.3, 0.1 + 1]);
    const short = envelope(osc('sine', 0, 0.1, 1, 1, 1, 0.5, 0.5));
    expect(short[1]?.t).toBeCloseTo(0.05);
    expect(short[3]?.t).toBeCloseTo(0.1);
  });
  it('knows pitch and length', () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(81)).toBeCloseTo(880);
    expect(lengthOf([osc('sine', 0, 1, 1, 1, 1), osc('sine', 0.5, 1, 1, 1, 1)])).toBe(1.5);
  });
});

describe('sfx', () => {
  it('has a non-empty, finite plan for every cue', () => {
    for (const n of SFX_NAMES) {
      const ls = sfxLayers(n);
      expect(ls.length, n).toBeGreaterThan(0);
      for (const l of ls) {
        expect(l.dur).toBeGreaterThan(0);
        expect(l.gain).toBeGreaterThan(0);
        expect(l.gain).toBeLessThanOrEqual(1);
        if (l.src === 'osc') expect(l.hz0).toBeGreaterThan(0);
      }
    }
  });
  it('gives each weapon its own fire cue, and falls back to the seed', () => {
    const ids = ['seed', 'dewdrop', 'pollen', 'grub', 'roller', 'plop'];
    expect(new Set(ids.map((w) => JSON.stringify(sfxLayers(fireSfx(w))))).size).toBe(6);
    expect(fireSfx('plop')).toBe('fire.plop');
    expect(fireSfx('nope')).toBe('fire.seed');
  });
  it('makes the win sting rise and the lose sting fall', () => {
    const pitches = (n: 'win' | 'lose') => sfxLayers(n).map((l) => l.hz0);
    const w = pitches('win');
    const l = pitches('lose');
    expect(w[w.length - 1]).toBeGreaterThan(w[0] as number);
    expect(l[l.length - 1]).toBeLessThan(l[0] as number);
  });
});

describe('voice', () => {
  it('is deterministic for one cosmetic seed and varies between seeds', () => {
    const a = voiceLayers('chatter', Rng.fromString('1:L1:cosmetic'));
    const b = voiceLayers('chatter', Rng.fromString('1:L1:cosmetic'));
    const c = voiceLayers('chatter', Rng.fromString('2:L1:cosmetic'));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });
  it('draws only from the stream it is given', () => {
    const sim = Rng.fromString('9:L1:spread');
    const before = sim.getState();
    voiceLayers('hah', Rng.fromString('9:L1:cosmetic'));
    expect(sim.getState()).toEqual(before);
  });
  it('makes chatter of 3 to 5 square blips and the shouts of two', () => {
    for (let i = 0; i < 20; i++) {
      const n = voiceLayers('chatter', Rng.fromString(`s${i}`)).length;
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(5);
    }
    expect(voiceLayers('chatter', Rng.fromString('c')).every((l) => l.wave === 'square')).toBe(
      true,
    );
    const r = Rng.fromString('x');
    expect(voiceLayers('hah', r)).toHaveLength(2);
    expect(voiceLayers('eep', r)).toHaveLength(2);
    expect(voiceLayers('eep', r).every((l) => l.wave === 'square')).toBe(true);
  });
});

describe('mix', () => {
  it('uses the squared taper', () => {
    expect(taper(0)).toBe(0);
    expect(taper(100)).toBe(1);
    expect(taper(50)).toBe(0.25);
    expect(taper(Number.NaN)).toBe(0);
    expect(taper(500)).toBe(1);
  });
  it('mutes both buses without touching the sliders', () => {
    expect(levels({ music: 70, sfx: 80, muted: true }, false)).toEqual({ music: 0, sfx: 0 });
    expect(levels({ music: 70, sfx: 80, muted: false }, false).sfx).toBeGreaterThan(0);
  });
  it('ducks music to 25% over 150 ms and leaves effects alone (J56)', () => {
    const s = { music: 70, sfx: 80, muted: false };
    const open = levels(s, false);
    const duck = levels(s, true);
    expect(DUCK_LEVEL).toBe(0.25);
    expect(DUCK_RAMP_S).toBe(0.15);
    expect(duck.music / open.music).toBeCloseTo(0.25);
    expect(duck.sfx).toBe(open.sfx);
  });
  it('scales with each slider independently', () => {
    const a = levels({ music: 100, sfx: 0, muted: false }, false);
    expect(a.sfx).toBe(0);
    expect(a.music).toBeGreaterThan(0);
  });
});

describe('music', () => {
  it('maps scale degrees across octaves', () => {
    const major = [0, 2, 4, 5, 7, 9, 11];
    expect(degreeToMidi(60, major, 0)).toBe(60);
    expect(degreeToMidi(60, major, 4)).toBe(67);
    expect(degreeToMidi(60, major, 7)).toBe(72);
    expect(degreeToMidi(60, major, -1)).toBe(59);
    expect(degreeToMidi(60, [0, 2, 4, 7, 9], 5)).toBe(72);
  });
  it('has ten distinct biome motifs on one shared rhythm', () => {
    const sigs = new Set<string>();
    const rhythm = (b: number) =>
      buildTrack(b, false)
        .notes.filter((n) => n.voice === 'lead')
        .map((n) => n.step)
        .join();
    for (let b = 1; b <= BIOME_COUNT; b++) {
      const t = buildTrack(b, false);
      sigs.add(JSON.stringify([t.bpm, t.notes.map((n) => n.midi)]));
      expect(rhythm(b)).toBe(rhythm(1));
      expect(t.id).toBe(`biome-${b}`);
    }
    expect(sigs.size).toBe(BIOME_COUNT);
    expect(BIOME_VOICES).toHaveLength(BIOME_COUNT);
  });
  it('makes the boss faster with extra percussion', () => {
    for (let b = 1; b <= BIOME_COUNT; b++) {
      const n = buildTrack(b, false);
      const boss = buildTrack(b, true);
      expect(boss.bpm).toBe(Math.round(n.bpm * BOSS_TEMPO));
      expect(loopSeconds(boss)).toBeLessThan(loopSeconds(n));
      const count = (t: typeof n, v: string) => t.notes.filter((x) => x.voice === v).length;
      expect(count(n, 'kick') + count(n, 'snare')).toBe(0);
      expect(count(boss, 'kick')).toBe(4);
      expect(count(boss, 'snare')).toBe(2);
      expect(count(boss, 'hat')).toBeGreaterThan(count(n, 'hat'));
    }
  });
  it('schedules every note inside one loop', () => {
    const t = buildTrack(3, true);
    const cues = scheduleLoop(t);
    expect(cues).toHaveLength(t.notes.length);
    for (const c of cues) {
      expect(c.at).toBeGreaterThanOrEqual(0);
      expect(c.at).toBeLessThan(loopSeconds(t));
    }
    expect(loopSeconds(t)).toBeCloseTo(LOOP_STEPS * stepSeconds(t.bpm));
  });
  it('clamps an out-of-range biome', () => {
    expect(buildTrack(0, false).id).toBe('biome-1');
    expect(buildTrack(99, true).id).toBe('boss-10');
  });
});
