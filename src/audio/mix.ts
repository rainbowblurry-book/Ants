/**
 * Volume maths. Settings hold sliders 0..100 (defaults 70/80) and a Title mute
 * (DR-093, OVR-029). Pause ducks music to 25% in 150 ms (DR-171, J56).
 */
export const DUCK_LEVEL = 0.25;
export const DUCK_RAMP_S = 0.15;
/** Headroom for a few cues at once; the limiter catches the pile-ups. */
export const MASTER_GAIN = 0.6;
/** Music sits under the effects. */
export const MUSIC_TRIM = 0.5;

/** The limiter both buses run through (dB and seconds). */
export const LIMITER = { threshold: -6, knee: 0, ratio: 20, attack: 0.001, release: 0.12 };

export interface MixSettings {
  music: number;
  sfx: number;
  muted: boolean;
}

export interface Levels {
  music: number;
  sfx: number;
}

/** A slider position to a gain: a squared taper sounds even to the ear. */
export function taper(v: number): number {
  const x = Math.min(100, Math.max(0, Number.isFinite(v) ? v : 0)) / 100;
  return x * x;
}

export function levels(s: MixSettings, ducked: boolean): Levels {
  if (s.muted) return { music: 0, sfx: 0 };
  return {
    music: taper(s.music) * MUSIC_TRIM * (ducked ? DUCK_LEVEL : 1) * MASTER_GAIN,
    sfx: taper(s.sfx) * MASTER_GAIN,
  };
}
