/**
 * Focus for the page viewers, the Comic and the Sticker Album (UI.md §4.4, DR-160). There the
 * arrow keys turn the page, so they must never also move the focus: an Arrow Right that both
 * advanced and put the focus on Skip made the next Enter leave the comic. Tab and Shift+Tab still
 * move it, Enter and Space act on what Tab reached, Esc goes back. A pointer-down clears the focus
 * (`clearOnPointer`), so a hidden ring never takes the next Enter.
 *
 * Pure (no Phaser), like `FocusManager`.
 */
import { FocusManager } from './focus.ts';

const ARROW_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

export class PagerFocus extends FocusManager {
  /** Arrows are the scene's own page keys: not used here, so the focus stays where Tab put it. */
  override keyDown(key: string, shift = false): boolean {
    if (ARROW_KEYS.has(key)) return false;
    return super.keyDown(key, shift);
  }

  /** Pointer-down: the ring hides and the focus is let go, so Enter and Space page again. */
  override pointerDown(): void {
    super.pointerDown();
    if (this.current) this.focus(null);
  }
}
