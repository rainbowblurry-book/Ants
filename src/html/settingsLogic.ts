/**
 * The state changes of the Settings dialog (DR-170, J34), without any DOM, so
 * node tests drive them.
 */

import { dependencies } from '../../package.json';
import { buildId as sharedBuildId } from '../game/build.ts';
import type { ReducedMotion, SaveV1, Settings, TextSize } from '../save/schema.ts';
import type { SaveService } from '../save/service.ts';
import { setReducedMotion } from '../ui/motion.ts';

/** Text size to CSS scale (J34): Normal 1.0, Large 1.2. */
export const TEXT_SCALE: Readonly<Record<TextSize, number>> = { normal: 1, large: 1.2 };

export function textScale(size: TextSize): number {
  return TEXT_SCALE[size] ?? 1;
}

/** Tip ids in `unlocks` start with this; "Reset tips" removes them (the tips themselves arrive in stage 8). */
export const TIP_PREFIX = 'tip.';

export function clampVolume(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n)));
}

export type SettingsPatch = Partial<
  Pick<
    Settings,
    | 'music'
    | 'sfx'
    | 'assist'
    | 'relaxedTurns'
    | 'showTips'
    | 'leftHanded'
    | 'reducedMotion'
    | 'textSize'
    | 'performanceMode'
  >
>;

const MOTION: readonly ReducedMotion[] = ['auto', 'on', 'off'];
const SIZES: readonly TextSize[] = ['normal', 'large'];

/** Keeps only valid values of a patch: volumes clamp to 0..100, enums must match. */
export function sanitise(patch: SettingsPatch): SettingsPatch {
  const out: SettingsPatch = {};
  if (patch.music !== undefined) out.music = clampVolume(patch.music);
  if (patch.sfx !== undefined) out.sfx = clampVolume(patch.sfx);
  for (const k of [
    'assist',
    'relaxedTurns',
    'showTips',
    'leftHanded',
    'performanceMode',
  ] as const) {
    if (typeof patch[k] === 'boolean') out[k] = patch[k];
  }
  if (patch.reducedMotion && MOTION.includes(patch.reducedMotion)) {
    out.reducedMotion = patch.reducedMotion;
  }
  if (patch.textSize && SIZES.includes(patch.textSize)) out.textSize = patch.textSize;
  return out;
}

/**
 * Applies the display settings to the page: `--text-scale`, the reduced-motion
 * mode and the root `data-reduced-motion` attribute. The one place that does
 * it: main.ts calls it at boot and on every settings change.
 */
export function applyDisplay(
  s: Pick<Settings, 'textSize' | 'reducedMotion'>,
  root?: {
    style: { setProperty(name: string, value: string): void };
    setAttribute?(name: string, value: string): void;
  },
): void {
  const el = root ?? (typeof document === 'undefined' ? null : document.documentElement);
  el?.style.setProperty('--text-scale', String(textScale(s.textSize)));
  // HTML motion (the rotate hint, the splash gate) follows this attribute in index.html.
  el?.setAttribute?.('data-reduced-motion', s.reducedMotion);
  setReducedMotion(s.reducedMotion);
}

/** Writes a settings change through the save service and applies its display effects. */
export function changeSettings(save: SaveService, patch: SettingsPatch): boolean {
  const clean = sanitise(patch);
  const ok = save.update((s) => {
    Object.assign(s.settings, clean);
  });
  // Display effects reach the page through the save's settings listener (main.ts).
  return ok;
}

/** "Reset tips": forget which tips were shown. */
export function resetTips(save: SaveService): boolean {
  return save.update((s: SaveV1) => {
    s.unlocks = s.unlocks.filter((u) => !u.startsWith(TIP_PREFIX));
  });
}

/** The credits rows (DR-174): licence file names are under `licenses/`. */
export interface CreditRow {
  name: string;
  version: string;
  licence: string;
  file: string;
}

export const CREDITS: readonly CreditRow[] = [
  { name: 'Phaser', version: dependencies.phaser, licence: 'MIT', file: 'MIT-Phaser.txt' },
  { name: 'Lilita One', version: '', licence: 'SIL OFL 1.1', file: 'OFL-LilitaOne.txt' },
  { name: 'Nunito', version: '', licence: 'SIL OFL 1.1', file: 'OFL-Nunito.txt' },
];

/** The build id stored with a match save: the commit in CI, else "dev". */
export function buildId(): string {
  return sharedBuildId();
}
