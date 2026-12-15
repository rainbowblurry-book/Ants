/**
 * Shared behaviour of the HTML overlays (Settings, the install sheet), DR-170:
 *
 * - opening takes the shared input lock (overlayState): Phaser's pointer and
 *   keyboard capture goes off and the menus' own key handlers stand down. It is
 *   released one frame after a backdrop tap has finished, so the tap never
 *   reaches the canvas;
 * - it is a DR-090 back layer: browser and Android back close it;
 * - focus is trapped inside the dialog; Esc and a tap on the backdrop close;
 * - closing restores the input, hides the overlay and puts focus back.
 *
 * Overlays can stack (the install sheet opens over Settings): only the top one
 * reacts to keys.
 */
import { acquireInputLock, pushOverlayLayer } from './overlayState';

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
  initialFocus?: HTMLElement | null;
  /** Esc and backdrop taps ask this first; return true if it handled the key (e.g. closed a sub view). */
  onEscape?: () => boolean;
}

export interface OverlayHandle {
  close(): void;
}

const stack: symbol[] = [];

/** Lets go of the input lock once the current gesture is over (next frame). */
function afterGesture(release: () => void): void {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => release());
  else release();
}

export function openOverlay(o: OverlayOptions): OverlayHandle {
  const id = Symbol('overlay');
  stack.push(id);
  const opener = document.activeElement as HTMLElement | null;
  const release = acquireInputLock('overlay');
  o.root.replaceChildren(o.dialog);
  o.root.hidden = false;
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    o.root.removeEventListener('pointerdown', onDown);
    o.root.removeEventListener('click', onClick);
    removeLayer();
    const at = stack.indexOf(id);
    if (at >= 0) stack.splice(at, 1);
    o.root.hidden = true;
    o.root.replaceChildren();
    afterGesture(release);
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
  // A tap closes on its click, and only if it also started on the backdrop (a
  // drag out of the dialog does not). The click comes after the touch and mouse
  // events of the same gesture, so none of them is left for the canvas.
  let downOnBackdrop = false;
  const onDown = (e: Event) => {
    downOnBackdrop = e.target === o.root;
  };
  const onClick = (e: Event) => {
    const hit = downOnBackdrop && e.target === o.root;
    downOnBackdrop = false;
    if (hit) onEsc();
  };
  document.addEventListener('keydown', onKey, true);
  o.root.addEventListener('pointerdown', onDown);
  o.root.addEventListener('click', onClick);
  const removeLayer = pushOverlayLayer(() => {
    if (closed) return false;
    if (o.onEscape?.()) return true;
    close();
    return false;
  });

  (o.initialFocus ?? focusables(o.dialog)[0])?.focus({ preventScroll: true });
  return { close };
}
