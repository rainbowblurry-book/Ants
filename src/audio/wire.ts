/**
 * The one place the game starts audio (main.ts calls `wireAudio` once).
 * It reads the save's music, sfx and muted settings (OVR-036, DR-093), ducks
 * the music while the Pause scene runs (DR-171, J56), and keeps the context
 * asleep behind the rotate overlay or a hidden page.
 */
import type * as Phaser from 'phaser';
import type { SaveService } from '../save/service';
import { applySettings, audioScenes, engine, playSfx } from './index';

const BATTLE = 'battle';
const PAUSE = 'pause';

export function wireAudio(game: Phaser.Game, save: SaveService): void {
  applySettings(save.settings);
  let sfx = save.settings.sfx;
  save.onSettings((s) => {
    applySettings(s);
    // DR-170: a live preview blip when the effects slider is released.
    if (s.sfx !== sfx) playSfx('tap');
    sfx = s.sfx;
  });

  // No audio before the first tap (DR-092): the first gesture creates the context.
  const onGesture = (e: Event) => {
    if (!engine.unlocked) {
      engine.unlock();
      return;
    }
    const t = e.target;
    if (e.type !== 'pointerup' || !(t instanceof Element)) return;
    if (t.closest('button')) playSfx('tap');
    else if (t === game.canvas && !game.scene.isActive(BATTLE)) playSfx('tap');
  };
  document.addEventListener('pointerup', onGesture, true);
  document.addEventListener('keydown', onGesture, true);

  game.events.on('prestep', () =>
    audioScenes({
      battleActive: () => game.scene.isActive(BATTLE),
      pauseActive: () => game.scene.isActive(PAUSE),
    }),
  );
  game.events.on('pause', () => engine.suspend());
  game.events.on('resume', () => engine.wake());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') engine.suspend();
    else engine.wake();
  });
}
