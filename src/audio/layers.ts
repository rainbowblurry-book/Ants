/**
 * The synth's data model (stage 10, CREATIVE §5). Everything here is pure:
 * a sound is a list of `Layer`s, and the thin adapter in `engine.ts` turns
 * layers into WebAudio nodes. Tests build and inspect layers without a browser.
 */

export type Wave = 'sine' | 'square' | 'triangle' | 'sawtooth';

export interface LayerFilter {
  type: 'lowpass' | 'bandpass' | 'highpass';
  hz0: number;
  hz1: number;
  q: number;
}

/** One oscillator or noise burst with a pitch slide and a trapezoid envelope. */
export interface Layer {
  src: 'osc' | 'noise';
  /** Oscillator wave; ignored for noise. */
  wave: Wave;
  /** Start offset in seconds from the cue time. */
  t0: number;
  dur: number;
  /** Pitch at the start and at the end (Hz); ignored for noise. */
  hz0: number;
  hz1: number;
  /** Peak gain 0..1 before the bus. */
  gain: number;
  attack: number;
  release: number;
  filter?: LayerFilter;
}

export interface EnvPoint {
  t: number;
  v: number;
}

/** The gain envelope of a layer, relative to the cue time. */
export function envelope(l: Layer): EnvPoint[] {
  const a = Math.min(l.attack, l.dur / 2);
  const r = Math.min(l.release, l.dur - a);
  return [
    { t: l.t0, v: 0 },
    { t: l.t0 + a, v: l.gain },
    { t: l.t0 + l.dur - r, v: l.gain },
    { t: l.t0 + l.dur, v: 0 },
  ];
}

/** When the last layer ends. */
export function lengthOf(layers: readonly Layer[]): number {
  let end = 0;
  for (const l of layers) end = Math.max(end, l.t0 + l.dur);
  return end;
}

export function osc(
  wave: Wave,
  t0: number,
  dur: number,
  hz0: number,
  hz1: number,
  gain: number,
  attack = 0.005,
  release = 0.05,
): Layer {
  return { src: 'osc', wave, t0, dur, hz0, hz1, gain, attack, release };
}

export function noise(
  t0: number,
  dur: number,
  gain: number,
  filter: LayerFilter,
  attack = 0.005,
  release = 0.05,
): Layer {
  return { src: 'noise', wave: 'sine', t0, dur, hz0: 0, hz1: 0, gain, attack, release, filter };
}

/** Equal-tempered pitch: MIDI 69 is 440 Hz. */
export function midiToHz(m: number): number {
  return 440 * 2 ** ((m - 69) / 12);
}
