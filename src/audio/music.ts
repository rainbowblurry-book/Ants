/**
 * Music (CREATIVE §5): a short looping chiptune-meets-marimba theme per biome,
 * every one built on the shared main theme. The boss variant is faster and
 * adds percussion. Tracks are plain data; `scheduleLoop` turns one loop into
 * timed layers, so tests need no AudioContext.
 */
import { type Layer, midiToHz, noise, osc, type Wave } from './layers';

export type Voice = 'lead' | 'bass' | 'kick' | 'snare' | 'hat';

export interface TrackNote {
  step: number;
  /** Length in steps. */
  len: number;
  voice: Voice;
  /** MIDI note; percussion ignores it. */
  midi: number;
  gain: number;
}

export interface Track {
  id: string;
  bpm: number;
  lead: Wave;
  /** Eighth-note steps in one loop (two bars of 4/4). */
  steps: number;
  notes: TrackNote[];
}

export interface TimedCue {
  /** Seconds from the loop start. */
  at: number;
  layers: Layer[];
}

export const BIOME_COUNT = 10;
export const LOOP_STEPS = 16;

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  pentatonic: [0, 2, 4, 7, 9],
  minor: [0, 2, 3, 5, 7, 8, 10],
} as const;
type ScaleName = keyof typeof SCALES;

/** The shared main theme: scale degrees per 8th-note step, -1 is a rest. */
export const MAIN_THEME: readonly number[] = [
  0, -1, 2, -1, 4, -1, 2, -1, 5, -1, 4, -1, 2, -1, 0, -1,
];
/** Bass degrees on steps 0, 4, 8, 12 (an octave below the lead). */
export const MAIN_BASS: readonly number[] = [0, 4, 3, 4];

interface BiomeVoice {
  root: number;
  scale: ScaleName;
  bpm: number;
  lead: Wave;
}

/** One entry per biome, 1-based in `BIOME_VOICES[biome - 1]`. */
export const BIOME_VOICES: readonly BiomeVoice[] = [
  { root: 60, scale: 'major', bpm: 112, lead: 'triangle' },
  { root: 62, scale: 'mixolydian', bpm: 116, lead: 'square' },
  { root: 65, scale: 'pentatonic', bpm: 108, lead: 'triangle' },
  { root: 57, scale: 'dorian', bpm: 120, lead: 'square' },
  { root: 67, scale: 'lydian', bpm: 112, lead: 'triangle' },
  { root: 59, scale: 'mixolydian', bpm: 124, lead: 'square' },
  { root: 64, scale: 'pentatonic', bpm: 116, lead: 'triangle' },
  { root: 55, scale: 'dorian', bpm: 108, lead: 'square' },
  { root: 69, scale: 'lydian', bpm: 120, lead: 'triangle' },
  { root: 58, scale: 'major', bpm: 128, lead: 'square' },
];

export const BOSS_TEMPO = 1.3;

/** A scale degree (may be negative or above one octave) to a MIDI note. */
export function degreeToMidi(root: number, scale: readonly number[], degree: number): number {
  const n = scale.length;
  const oct = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return root + 12 * oct + (scale[idx] as number);
}

export function trackId(biome: number, boss: boolean): string {
  return `${boss ? 'boss' : 'biome'}-${biome}`;
}

/** Menus play the shared theme in its plain form (biome 1). */
export const MENU_TRACK = trackId(1, false);

export function buildTrack(biome: number, boss: boolean): Track {
  const b = Math.min(BIOME_COUNT, Math.max(1, Math.round(biome)));
  const v = BIOME_VOICES[b - 1] as BiomeVoice;
  const scale = SCALES[boss ? 'minor' : v.scale];
  const notes: TrackNote[] = [];
  MAIN_THEME.forEach((deg, step) => {
    if (deg < 0) return;
    notes.push({
      step,
      len: 2,
      voice: 'lead',
      midi: degreeToMidi(v.root + 12, scale, deg),
      gain: 0.5,
    });
  });
  MAIN_BASS.forEach((deg, i) => {
    notes.push({
      step: i * 4,
      len: 4,
      voice: 'bass',
      midi: degreeToMidi(v.root - 12, scale, deg),
      gain: 0.55,
    });
  });
  for (let s = 1; s < LOOP_STEPS; s += 2) {
    notes.push({ step: s, len: 1, voice: 'hat', midi: 0, gain: boss ? 0.2 : 0.1 });
  }
  if (boss) {
    for (let s = 0; s < LOOP_STEPS; s += 4)
      notes.push({ step: s, len: 1, voice: 'kick', midi: 0, gain: 0.7 });
    for (const s of [4, 12]) notes.push({ step: s, len: 1, voice: 'snare', midi: 0, gain: 0.45 });
    for (let s = 0; s < LOOP_STEPS; s += 2)
      notes.push({ step: s, len: 1, voice: 'hat', midi: 0, gain: 0.15 });
  }
  return {
    id: trackId(b, boss),
    bpm: boss ? Math.round(v.bpm * BOSS_TEMPO) : v.bpm,
    lead: v.lead,
    steps: LOOP_STEPS,
    notes,
  };
}

/** Seconds per 8th-note step. */
export function stepSeconds(bpm: number): number {
  return 60 / bpm / 2;
}

export function loopSeconds(t: Track): number {
  return t.steps * stepSeconds(t.bpm);
}

function noteLayers(n: TrackNote, lead: Wave, stepSec: number): Layer[] {
  const dur = n.len * stepSec;
  switch (n.voice) {
    case 'lead': {
      const hz = midiToHz(n.midi);
      // Marimba pluck: a fast attack and a decay that ends before the next note.
      return [
        osc(lead, 0, dur * 0.9, hz, hz, n.gain * (lead === 'square' ? 0.4 : 0.8), 0.004, dur * 0.7),
      ];
    }
    case 'bass': {
      const hz = midiToHz(n.midi);
      return [osc('triangle', 0, dur * 0.9, hz, hz, n.gain, 0.01, dur * 0.4)];
    }
    case 'kick':
      return [osc('sine', 0, 0.14, 150, 45, n.gain, 0.002, 0.08)];
    case 'snare':
      return [
        noise(0, 0.12, n.gain, { type: 'bandpass', hz0: 1800, hz1: 1200, q: 0.8 }, 0.002, 0.08),
      ];
    case 'hat':
      return [
        noise(0, 0.04, n.gain, { type: 'highpass', hz0: 6000, hz1: 6000, q: 0.7 }, 0.002, 0.03),
      ];
  }
}

/** One loop of a track as timed cues, offsets from the loop start. */
export function scheduleLoop(t: Track): TimedCue[] {
  const lead = t.lead;
  const sec = stepSeconds(t.bpm);
  return t.notes.map((n) => ({ at: n.step * sec, layers: noteLayers(n, lead, sec) }));
}
