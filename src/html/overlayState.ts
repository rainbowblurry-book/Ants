/**
 * Is an HTML overlay (Settings, the iPhone install sheet) open? (DR-170)
 *
 * While one is, the canvas must not react to the keyboard or the pointer:
 * the window key handlers of the menus and the Battle ask here first, and the
 * game's own input plugin is switched off by the overlay itself.
 */
let open = 0;

export function overlayOpened(): void {
  open++;
}

export function overlayClosed(): void {
  open = Math.max(0, open - 1);
}

export function htmlOverlayOpen(): boolean {
  return open > 0;
}
