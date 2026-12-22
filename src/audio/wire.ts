/**
 * The one place the game starts audio (main.ts calls `wireAudio` once).
 * It reads the save's music, sfx and muted settings (OVR-036, DR-093), ducks
 * the music while the Pause scene runs (DR-171, J56), and keeps the context
 * asleep behind the rotate overlay (DR-094) or a hidden page.
 */
import type * as Phaser from 'phaser';
import type { SaveService } from '../save/service';
import { applySettings, audioScenes, engine, playSfx } from './index';

const BATTLE = 'battle';
const PAUSE = 'pause';

/** `onInterrupted`: the system stopped the sound while the game was in view (DR-171: Pause). */
export function wireAudio(
  game: Phaser.Game,
  save: SaveService,
  onInterrupted: () => void = () => {},
): void {
  engine.onInterrupted = onInterrupted;
  applySettings(save.settings);
  let sfx = save.settings.sfx;
  save.onSettings((s) => {
    applySettings(s);
    // DR-170: a live preview blip when the effects slider is released.
    if (s.sfx !== sfx) playSfx('tap');
    sfx = s.sfx;
  });

  // Read from the state, not from the event: when the page comes back Phaser emits `resume` even
  // while the rotate overlay still holds the game (`isPaused`), and the overlay must stay silent.
  const sync = () => {
    if (game.isPaused || document.visibilityState === 'hidden') engine.suspend();
    else engine.wake();
  };

  // No audio before the first tap (DR-092): the first gesture creates the context.
  const onGesture = (e: Event) => {
    if (!engine.unlocked) {
      engine.unlock();
      sync();
      return;
    }
    // A call or another app can stop the context (iOS "interrupted"): the next touch restarts it.
    if (!engine.running) sync();
    const t = e.target;
    if (e.type !== 'pointerup' || !(t instanceof Element)) return;
    if (t.closest('button')) playSfx('tap');
    else if (t === game.canvas && !game.scene.isActive(BATTLE)) playSfx('tap');
  };
  document.addEventListener('pointerup', onGesture, true);
  document.addEventListener('keydown', onGesture, true);

  game.events.on('prestep', () =>
    audioScenes({
      // Behind Pause the battle is paused, not active: its track goes on, ducked (DR-171).
      battleActive: () => game.scene.isActive(BATTLE) || game.scene.isPaused(BATTLE),
      pauseActive: () => game.scene.isActive(PAUSE),
    }),
  );
  game.events.on('pause', sync);
  game.events.on('resume', sync);
  document.addEventListener('visibilitychange', sync);
}
