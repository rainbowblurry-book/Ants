/**
 * Ant voices (CREATIVE §5): chipmunk gibberish, square wave, random pitch.
 * The pitch comes from the cosmetic RNG stream, never a sim stream, so the
 * replay hash cannot change (DR-011).
 */
import { type Layer, midiToHz, osc } from './layers';

export type VoiceKind = 'chatter' | 'hah' | 'eep';

/** The only RNG surface the voice needs (a cosmetic `Rng` fits). */
export interface IntRng {
  int(lo: number, hi: number): number;
}

/** Pentatonic offsets above the base note keep the gibberish friendly. */
const PENT = [0, 2, 4, 7, 9, 12];
const BASE_MIDI = 76; // E5: high and chipmunk-like

export function voiceLayers(kind: VoiceKind, rng: IntRng): Layer[] {
  const out: Layer[] = [];
  if (kind === 'chatter') {
    const n = rng.int(3, 5);
    for (let i = 0; i < n; i++) {
      const hz = midiToHz(BASE_MIDI + (PENT[rng.int(0, PENT.length - 1)] as number));
      out.push(osc('square', i * 0.075, 0.06, hz, hz * 1.04, 0.14, 0.004, 0.025));
    }
  } else if (kind === 'hah') {
    // Cocky "hah!": two short rising blips with a hop up.
    const m = BASE_MIDI + rng.int(0, 3);
    out.push(osc('square', 0, 0.07, midiToHz(m), midiToHz(m + 2), 0.16, 0.004, 0.03));
    out.push(osc('square', 0.09, 0.14, midiToHz(m + 7), midiToHz(m + 9), 0.16, 0.004, 0.07));
  } else {
    // Oops "eep!": one blip sliding up fast, then down.
    const m = BASE_MIDI + 4 + rng.int(0, 3);
    out.push(osc('square', 0, 0.06, midiToHz(m), midiToHz(m + 5), 0.16, 0.004, 0.02));
    out.push(osc('square', 0.06, 0.12, midiToHz(m + 5), midiToHz(m - 3), 0.16, 0.004, 0.07));
  }
  return out;
}
