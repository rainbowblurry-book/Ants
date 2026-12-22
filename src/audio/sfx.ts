/**
 * Sound effects as pure layer lists (CREATIVE §5: cartoon foley from simple
 * oscillators plus noise). No randomness here: variety comes from `voice.ts`.
 */
import { type Layer, noise, osc } from './layers';

export const SFX_NAMES = [
  'fire.seed',
  'fire.dewdrop',
  'fire.pollen',
  'fire.grub',
  'fire.roller',
  'fire.plop',
  'impact',
  'splash',
  'hop',
  'walk',
  'ko',
  'pickup',
  'tap',
  'confirm',
  'deny',
  'win',
  'lose',
  'pop',
  'tick',
  'cue.leafGust',
  'cue.sawdustStorm',
  'cue.smokeThickens',
  'boss.load',
  'boss.roar',
] as const;
export type SfxName = (typeof SFX_NAMES)[number];

/** UI sounds still play while Pause freezes the battle (DR-171: "SFX stop" means the battle's). */
export const UI_SFX: readonly SfxName[] = ['tap', 'confirm', 'deny', 'pop'];

const lp = (hz0: number, hz1: number, q = 1) => ({ type: 'lowpass' as const, hz0, hz1, q });
const bp = (hz0: number, hz1: number, q = 2) => ({ type: 'bandpass' as const, hz0, hz1, q });

const PLANS: Record<SfxName, readonly Layer[]> = {
  // Seed: "ptoo", a short pitched-down pop.
  'fire.seed': [
    osc('sine', 0, 0.16, 520, 140, 0.7, 0.003, 0.08),
    noise(0, 0.04, 0.25, bp(1800, 900)),
  ],
  // Dewdrop: "boing", a sine pitch bend.
  'fire.dewdrop': [
    osc('sine', 0, 0.34, 220, 520, 0.6, 0.005, 0.12),
    osc('sine', 0.14, 0.2, 520, 300, 0.4, 0.005, 0.1),
  ],
  // Pollen: a "puff" of noise, then a tiny formant "achoo".
  'fire.pollen': [
    noise(0, 0.18, 0.35, lp(2400, 500)),
    osc('triangle', 0.1, 0.1, 700, 1100, 0.3, 0.01, 0.05),
    osc('triangle', 0.2, 0.14, 1100, 380, 0.35, 0.005, 0.08),
  ],
  // Grub: "munch-munch-crunch".
  'fire.grub': [
    noise(0, 0.07, 0.5, bp(900, 600, 3)),
    noise(0.1, 0.07, 0.5, bp(900, 600, 3)),
    noise(0.22, 0.12, 0.6, bp(1600, 400, 1.5)),
    osc('square', 0.22, 0.08, 160, 80, 0.2, 0.002, 0.05),
  ],
  // Roller: a rising "brrrr" rattle, then a dizzy unroll and a "boing".
  'fire.roller': [
    osc('sawtooth', 0, 0.4, 90, 260, 0.3, 0.02, 0.05),
    noise(0, 0.4, 0.3, bp(500, 1500, 4)),
    osc('sine', 0.4, 0.28, 260, 620, 0.5, 0.005, 0.1),
  ],
  // Plop: a wet "splorp".
  'fire.plop': [
    osc('sine', 0, 0.3, 300, 70, 0.7, 0.004, 0.12),
    noise(0.02, 0.22, 0.3, bp(700, 300, 2.5)),
  ],
  impact: [osc('sine', 0, 0.22, 180, 45, 0.9, 0.002, 0.12), noise(0, 0.16, 0.55, lp(3000, 400))],
  // Splash: filtered noise ("splosh") plus a bubble.
  splash: [
    noise(0, 0.45, 0.55, lp(3500, 600), 0.01, 0.25),
    osc('sine', 0.12, 0.12, 400, 900, 0.25),
  ],
  hop: [osc('sine', 0, 0.16, 300, 640, 0.45, 0.003, 0.07)],
  walk: [osc('triangle', 0, 0.05, 190, 120, 0.3, 0.002, 0.03)],
  ko: [
    osc('square', 0, 0.5, 520, 90, 0.25, 0.005, 0.2),
    osc('sine', 0.1, 0.45, 260, 60, 0.4, 0.005, 0.2),
  ],
  pickup: [
    osc('triangle', 0, 0.09, 660, 660, 0.45),
    osc('triangle', 0.08, 0.09, 880, 880, 0.45),
    osc('triangle', 0.16, 0.18, 1320, 1320, 0.45, 0.005, 0.1),
  ],
  tap: [osc('sine', 0, 0.06, 760, 560, 0.4, 0.002, 0.03)],
  confirm: [
    osc('triangle', 0, 0.08, 520, 520, 0.4),
    osc('triangle', 0.07, 0.14, 780, 780, 0.4, 0.005, 0.08),
  ],
  deny: [
    osc('square', 0, 0.09, 200, 200, 0.2),
    osc('square', 0.09, 0.14, 150, 150, 0.2, 0.005, 0.08),
  ],
  win: [
    osc('triangle', 0, 0.14, 523, 523, 0.45),
    osc('triangle', 0.14, 0.14, 659, 659, 0.45),
    osc('triangle', 0.28, 0.14, 784, 784, 0.45),
    osc('triangle', 0.42, 0.5, 1047, 1047, 0.5, 0.005, 0.25),
  ],
  lose: [
    osc('triangle', 0, 0.2, 392, 392, 0.4),
    osc('triangle', 0.2, 0.2, 349, 349, 0.4),
    osc('triangle', 0.4, 0.2, 311, 311, 0.4),
    osc('triangle', 0.6, 0.55, 262, 220, 0.45, 0.005, 0.3),
  ],
  // The first tap: a short pitched-down pop confirming audio is on (DR-092).
  pop: [osc('sine', 0, 0.12, 640, 240, 0.6, 0.003, 0.06), noise(0, 0.03, 0.2, bp(2000, 1000))],
  // The last 5 seconds of a turn (DR-127): a dry wooden tick.
  tick: [osc('square', 0, 0.04, 1250, 1050, 0.25, 0.001, 0.025)],
  // Boss telegraphs, one a player can name (DR-053). Leafy: "rustle-whoosh".
  'cue.leafGust': [
    noise(0, 0.09, 0.4, bp(3200, 2600, 3)),
    noise(0.12, 0.09, 0.4, bp(2600, 3400, 3)),
    noise(0.24, 0.6, 0.6, bp(400, 2200, 1.5), 0.25, 0.25),
  ],
  // Foreman Chip: a "hammering clatter".
  'cue.sawdustStorm': [0, 0.13, 0.26, 0.45, 0.58].flatMap((at, i) => [
    osc('square', at, 0.07, i % 2 === 0 ? 420 : 340, 180, 0.3, 0.001, 0.04),
    noise(at, 0.05, 0.45, bp(1900, 1100, 3)),
  ]),
  // Captain S'more: a "crackle swell".
  'cue.smokeThickens': [
    noise(0, 0.85, 0.5, lp(300, 1400), 0.6, 0.2),
    ...[0.08, 0.2, 0.29, 0.43, 0.5, 0.61, 0.7].map((at, i) =>
      noise(at, 0.03, 0.25 + i * 0.05, bp(3800, 2400, 4)),
    ),
  ],
  // "Cluster loading" (DR-053 R3): three rising clunks.
  'boss.load': [
    osc('triangle', 0, 0.12, 180, 210, 0.5, 0.003, 0.05),
    osc('triangle', 0.16, 0.12, 230, 270, 0.5, 0.003, 0.05),
    osc('triangle', 0.32, 0.2, 300, 380, 0.55, 0.003, 0.09),
  ],
  // A new phase (DR-053): the roar.
  'boss.roar': [
    osc('sawtooth', 0, 0.8, 130, 62, 0.45, 0.06, 0.35),
    osc('square', 0.04, 0.7, 98, 50, 0.25, 0.06, 0.3),
    noise(0, 0.8, 0.45, lp(1400, 300), 0.06, 0.35),
  ],
};

export function sfxLayers(name: SfxName): readonly Layer[] {
  return PLANS[name];
}

/** The fire cue for a weapon id (`seed`, `dewdrop`, ...). */
export function fireSfx(weapon: string): SfxName {
  const n = `fire.${weapon}` as SfxName;
  return (SFX_NAMES as readonly string[]).includes(n) ? n : 'fire.seed';
}

/** The telegraph cue of a boss trick (DR-053); one with no sound of its own yet gets the whoosh. */
export function cueSfx(trick: string): SfxName {
  const n = `cue.${trick}` as SfxName;
  return (SFX_NAMES as readonly string[]).includes(n) ? n : 'cue.leafGust';
}
