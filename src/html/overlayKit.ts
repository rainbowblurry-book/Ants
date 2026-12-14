/**
 * Shared behaviour of the HTML overlays (Settings, the install sheet), DR-170:
 *
 * - opening turns off Phaser's pointer and keyboard capture and tells
 *   overlayState, so the menus' own key handlers stand down;
 * - focus is trapped inside the dialog; Esc and a tap on the backdrop close;
 * - closing restores the input, hides the overlay and puts focus back.
 *
 * Overlays can stack (the install sheet opens over Settings): only the top one
 * reacts to keys.
 */
import type * as Phaser from 'phaser';
import { overlayClosed, overlayOpened } from './overlayState';

/** Index of the next focusable in a trap of `count` items; wraps both ways. Pure. */
export function trapIndex(count: number, current: number, backwards: boolean): number {
  if (count <= 0) return -1;
  if (current < 0) return backwards ? count - 1 : 0;
  return (current + (backwards ? -1 : 1) + count) % count;
}

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

function focusables(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => !e.closest('[hidden]'));
}

export interface OverlayOptions {
  root: HTMLElement;
  dialog: HTMLElement;
  onClose: () => void;
  game?: Phaser.Game;
  initialFocus?: HTMLElement | null;
  /** Esc and backdrop taps ask this first; return true if it handled the key (e.g. closed a sub view). */
  onEscape?: () => boolean;
}

export interface OverlayHandle {
  close(): void;
}

const stack: symbol[] = [];

export function openOverlay(o: OverlayOptions): OverlayHandle {
  const id = Symbol('overlay');
  stack.push(id);
  const opener = document.activeElement as HTMLElement | null;
  const input = o.game?.input;
  const was = { pointer: input?.enabled ?? true, keys: input?.keyboard?.enabled ?? true };
  if (input) {
    input.enabled = false;
    if (input.keyboard) input.keyboard.enabled = false;
  }
  overlayOpened();
  o.root.replaceChildren(o.dialog);
  o.root.hidden = false;
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    o.root.removeEventListener('pointerdown', onBackdrop);
    const at = stack.indexOf(id);
    if (at >= 0) stack.splice(at, 1);
    o.root.hidden = true;
    o.root.replaceChildren();
    if (input) {
      input.enabled = was.pointer;
      if (input.keyboard) input.keyboard.enabled = was.keys;
    }
    overlayClosed();
    opener?.focus?.({ preventScroll: true });
    o.onClose();
  };

  const onEsc = () => {
    if (o.onEscape?.()) return;
    close();
  };

  const onKey = (e: KeyboardEvent) => {
    if (stack[stack.length - 1] !== id) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onEsc();
      return;
    }
    if (e.key === 'Tab') {
      const items = focusables(o.dialog);
      if (items.length === 0) return;
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = trapIndex(items.length, at, e.shiftKey);
      e.preventDefault();
      items[next]?.focus();
      return;
    }
    // Keys belong to the dialog, not to the game behind it.
    e.stopPropagation();
  };
  const onBackdrop = (e: Event) => {
    if (e.target === o.root) onEsc();
  };
  document.addEventListener('keydown', onKey, true);
  o.root.addEventListener('pointerdown', onBackdrop);

  (o.initialFocus ?? focusables(o.dialog)[0])?.focus({ preventScroll: true });
  return { close };
}
