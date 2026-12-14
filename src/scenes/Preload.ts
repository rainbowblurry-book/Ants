/**
 * Preload (DR-012, DR-091): loads the shared atlas and the bitmap fonts and feeds
 * the HTML splash's bar (Boot owns the gate). A failed file (after Phaser's own
 * two retries), or no progress for 20 s, shows "Couldn't load the ants." with
 * Try again, which reloads the page (OVR-030).
 */
import { REG_SPLASH, type Splash } from '../html/splash';
import { loadSharedAssets } from '../ui/assets';
import { MenuScene } from '../ui/menu';
import type { SceneKey } from '../ui/nav';
import type { ColorToken } from '../ui/theme';
import { PRELOAD_DONE } from './Boot';

export const PRELOAD_KEY = 'preload';
/** No progress for this long counts as a failed load (DR-091). */
export const STALL_MS = 20_000;

export class Preload extends MenuScene {
  protected readonly navKey: SceneKey = 'preload';
  protected readonly bg: ColorToken = 'ink';
  private stall = 0;
  private failed = false;

  constructor() {
    super(PRELOAD_KEY);
  }

  preload(): void {
    const splash = this.registry.get(REG_SPLASH) as Splash | undefined;
    this.failed = false;
    const fail = () => {
      if (this.failed) return;
      this.failed = true;
      window.clearTimeout(this.stall);
      splash?.showError(() => window.location.reload());
    };
    const kick = () => {
      window.clearTimeout(this.stall);
      this.stall = window.setTimeout(fail, STALL_MS);
    };
    kick();
    this.load.on('progress', (p: number) => splash?.setProgress(p * 0.95));
    this.load.on('fileprogress', kick);
    this.load.once('complete', () => window.clearTimeout(this.stall));
    loadSharedAssets(this, fail);
  }

  protected build(): void {
    if (this.failed) return;
    const splash = this.registry.get(REG_SPLASH) as Splash | undefined;
    splash?.setProgress(1);
    this.game.events.emit(PRELOAD_DONE);
  }
}
