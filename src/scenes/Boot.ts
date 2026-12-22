/**
 * Boot (DR-012, DR-092, J55): owns the HTML splash and the "Tap to play" gate.
 * It starts Preload, which only feeds the bar; when loading is done and the
 * minimum time has passed, the bar becomes the gate. The tap resumes the audio
 * context (and plays a silent buffer for iOS), fades the splash and opens Title.
 */
import type * as Phaser from 'phaser';
import { REG_SPLASH, Splash } from '../html/splash';
import { MenuScene } from '../ui/menu';
import type { SceneKey } from '../ui/nav';
import type { ColorToken } from '../ui/theme';

export const BOOT_KEY = 'boot';
export const PRELOAD_DONE = 'preload-done';

export class Boot extends MenuScene {
  protected readonly navKey: SceneKey = 'boot';
  protected readonly bg: ColorToken = 'ink';

  constructor() {
    super(BOOT_KEY);
  }

  protected build(): void {
    const splash = new Splash();
    splash.start();
    this.registry.set(REG_SPLASH, splash);
    this.host.arrive('boot', 'set');
    this.facts.gate = false;
    this.game.events.once(PRELOAD_DONE, async () => {
      await splash.minTime();
      splash.showGate(() => {
        this.unlockAudio();
        splash.hide();
        this.scene.stop('preload');
        this.host.arrive('title', 'set');
        this.scene.start('title');
      });
      this.facts.gate = true;
    });
    this.scene.launch('preload');
  }

  /** DR-092: resume the context inside the tap; a silent buffer wakes iOS. */
  private unlockAudio(): void {
    const sound = this.sound as Phaser.Sound.WebAudioSoundManager;
    const ctx = sound.context;
    if (!ctx) return;
    const wasRunning = ctx.state === 'running';
    // A refused start only costs the sound; unhandled, it would raise the fatal screen.
    ctx.resume().catch(() => {});
    if (wasRunning) return;
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, 22050);
    src.connect(ctx.destination);
    src.start(0);
  }
}
