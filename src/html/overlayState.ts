/**
 * Is an HTML overlay (Settings, the iPhone install sheet, the rotate gate) in
 * the way of the canvas? (DR-170, DR-094)
 *
 * One counted input lock is shared by every reason: Phaser's pointer and
 * keyboard capture is on only while the count is 0, so one source letting go
 * never re-enables input under another one that still holds it. The menus'
 * window key handlers ask `htmlOverlayOpen()` too.
 *
 * Overlays are also DR-090 back layers: `pushOverlayLayer` registers one on the
 * game's Nav (bound once from main.ts), so browser and Android back close the
 * overlay before anything behind it (Pause, the scene rule).
 */
import type { Nav } from '../ui/nav';

type Sink = (enabled: boolean) => void;

const held: { id: number; reason: string }[] = [];
let nextId = 1;
let sink: Sink | null = null;
let navRef: Nav | null = null;

/** The game's input switch; called on the 0 to 1 and 1 to 0 changes only. */
export function bindInputSink(fn: Sink | null): void {
  sink = fn;
  fn?.(held.length === 0);
}

/** Takes the lock. The returned release is idempotent. */
export function acquireInputLock(reason: string): () => void {
  const id = nextId++;
  held.push({ id, reason });
  if (held.length === 1) sink?.(false);
  return () => {
    const at = held.findIndex((h) => h.id === id);
    if (at < 0) return;
    held.splice(at, 1);
    if (held.length === 0) sink?.(true);
  };
}

export function htmlOverlayOpen(): boolean {
  return held.length > 0;
}

/** For tests and debugging. */
export function inputLockReasons(): string[] {
  return held.map((h) => h.reason);
}

export function bindOverlayNav(nav: Nav | null): void {
  navRef = nav;
}

let layerSeq = 0;

/**
 * Registers an overlay as the top back layer. `close` runs on a back press and
 * returns true when the overlay stays open (a Credits view stepped back, a
 * confirm dismissed): the layer then goes back on top. Returns the removal
 * for when the overlay closes by other means.
 */
export function pushOverlayLayer(close: () => boolean): () => void {
  const nav = navRef;
  if (!nav) return () => {};
  const id = `html-overlay-${++layerSeq}`;
  const layer = () => {
    if (close()) nav.pushLayer(id, layer);
  };
  nav.pushLayer(id, layer);
  return () => nav.removeLayer(id);
}
