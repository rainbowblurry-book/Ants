/**
 * Stage 10 audio: the game-facing singleton. Nothing sounds until `unlock()`
 * runs inside the first tap (DR-092). `wireAudio` is the one call `main.ts`
 * makes; `audioBattle` and `audioFrame` are the two the Battle scene makes.
 */
import type { Settings } from '../save/schema';
import { AudioEngine, browserContext } from './engine';
import { MENU_TRACK, trackId } from './music';
import { type MatchLike, MatchObserver } from './observer';
import type { SfxName } from './sfx';
import { type IntRng, type VoiceKind, voiceLayers } from './voice';

export { AudioEngine } from './engine';

const timers = {
  set: (fn: () => void, ms: number) => window.setInterval(fn, ms),
  clear: (id: unknown) => window.clearInterval(id as number),
};

export const engine = new AudioEngine(browserContext, timers);

let observer: MatchObserver | null = null;
let battleTrack: string | null = null;

export function playSfx(name: SfxName): void {
  engine.playSfx(name);
}

export function playVoice(kind: VoiceKind, rng: IntRng): void {
  // The draw happens inside voiceLayers, locked or not, so the cosmetic stream is stable.
  const layers = voiceLayers(kind, rng);
  engine.playLayers(layers, engine.voiceBus);
}

/** What tells a gust turn a turn ahead (DR-032): The Trail's bell, Picnic Park's kite, the Porch
 * door's creak. */
const GUST_CUE: Readonly<Record<number, SfxName>> = {
  4: 'gust.bell',
  6: 'gust.kite',
  7: 'gust.creak',
};

/** Battle start: the biome motif, a boss variant, and who counts as "you". */
export function audioBattle(
  m: MatchLike,
  biome: number,
  boss: boolean,
  solo: boolean,
  fresh: boolean,
): void {
  battleTrack = trackId(biome, boss);
  observer = new MatchObserver(
    m,
    { sfx: playSfx, voice: playVoice },
    {
      solo,
      humanTeam: 0,
      fresh,
      ...(GUST_CUE[biome] ? { gustCue: GUST_CUE[biome] } : {}),
    },
  );
}

/** Once per frame from Battle, after the sim ran. */
export function audioFrame(m: MatchLike): void {
  observer?.observe(m);
}

/** Leaving the battle (scene shutdown): menus take the shared theme again. */
export function audioBattleEnd(): void {
  observer = null;
  battleTrack = null;
}

export interface SceneProbe {
  battleActive(): boolean;
  pauseActive(): boolean;
}

/** Called each frame: picks the music and the Pause duck from which scenes run. */
export function audioScenes(p: SceneProbe): void {
  engine.setDucked(p.pauseActive());
  engine.playMusic(p.battleActive() && battleTrack ? battleTrack : MENU_TRACK);
}

export function applySettings(s: Pick<Settings, 'music' | 'sfx' | 'muted'>): void {
  engine.setSettings({ music: s.music, sfx: s.sfx, muted: s.muted });
}
