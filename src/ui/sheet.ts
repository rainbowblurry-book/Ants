/**
 * A modal sheet over a menu scene (the nickname picker, the weapon card): a 70% scrim, a trapped
 * focus scope, and a back layer, so Esc, the UI back button, browser back and B close it before
 * the scene's own back rule runs (DR-090). At most one sheet is open.
 *
 * Pieces are added with `put`, which stacks them above the scrim and destroys them on close.
 * A sheet never outlives its scene: on the scene's `shutdown` it closes itself (no `onDismiss`),
 * so its back layer, its B key listener and the module's open state go with the scene (a
 * leftover layer would eat the next screen's back, e.g. Battle's Pause).
 */
import type * as Phaser from 'phaser';
import { htmlOverlayOpen } from '../html/overlayState';
import { MODAL_DEPTH } from './ConfirmModal';
import { FocusRing } from './components';
import type { FocusManager } from './focus';
import { screenSize, worldOffset } from './layout';
import type { Nav } from './nav';
import { alpha, color, logical } from './theme';

let open: Sheet | null = null;

export function sheetOpen(): boolean {
  return open !== null;
}

export interface SheetOptions {
  focus: FocusManager;
  nav: Nav | null;
  /** Esc, B, back, or a scrim tap. Return false to keep the sheet open. */
  onDismiss: () => void;
  /** A scrim tap dismisses (default true). */
  scrimDismiss?: boolean;
  /** Esc, B and back call `onDismiss` but leave the sheet open (DR-153: Esc focuses Skip). */
  keepOpen?: boolean;
}

export class Sheet {
  private parts: Phaser.GameObjects.GameObject[] = [];
  private closed = false;
  private keyB: (e: KeyboardEvent) => void;
  private ring: FocusRing;
  private readonly onShutdown = (): void => this.close();

  static current(): Sheet | null {
    return open;
  }

  constructor(
    readonly scene: Phaser.Scene,
    private readonly o: SheetOptions,
  ) {
    open = this;
    const scrim = scene.add
      .rectangle(-worldOffset(), 0, screenSize.w, logical.height, color.scrim, alpha.scrim)
      .setOrigin(0, 0)
      .setInteractive()
      .setDepth(MODAL_DEPTH);
    if (o.scrimDismiss !== false) scrim.on('pointerup', () => this.dismiss());
    this.parts.push(scrim);
    o.focus.pushScope(() => this.dismiss());
    this.ring = new FocusRing(scene, o.focus);
    this.ring.setDepth(MODAL_DEPTH + 50);
    this.keyB = (e: KeyboardEvent) => {
      if (htmlOverlayOpen()) return;
      if (e.key === 'b' || e.key === 'B') this.dismiss();
    };
    window.addEventListener('keydown', this.keyB);
    o.nav?.pushLayer('sheet', () => this.dismiss());
    scene.events.once('shutdown', this.onShutdown);
  }

  /** Stacks a piece above the scrim; `z` orders pieces (0 to 40). */
  put<T extends Phaser.GameObjects.GameObject & { setDepth(v: number): unknown }>(
    obj: T,
    z = 1,
  ): T {
    obj.setDepth(MODAL_DEPTH + z);
    this.parts.push(obj);
    return obj;
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  /** Esc, B, back or a scrim tap. */
  dismiss(): void {
    if (this.closed) return;
    if (this.o.keepOpen) {
      // The back layer may have been used up by this back: keep one while the sheet is open.
      this.o.nav?.removeLayer('sheet');
      this.o.nav?.pushLayer('sheet', () => this.dismiss());
      this.o.onDismiss();
      return;
    }
    this.close();
    this.o.onDismiss();
  }

  /** Closes without calling `onDismiss` (a button already did its work). */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (open === this) open = null;
    this.scene.events.off('shutdown', this.onShutdown);
    window.removeEventListener('keydown', this.keyB);
    this.o.nav?.removeLayer('sheet');
    this.o.focus.popScope();
    this.ring.destroy();
    for (const p of this.parts) p.destroy();
    this.parts = [];
  }
}
