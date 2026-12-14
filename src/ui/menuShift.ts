/**
 * How far the menu stage's edge-anchored items move inward for a device's
 * safe insets (DR-085: "edge-anchored rects move inward by M − 16"). The menu
 * stage is the 960 px middle of a W px screen, so the screen margin is first
 * reduced by the side strip that already lies outside the stage. Pure.
 */
import type { Margins } from './layout.ts';

export function menuShift(m: Margins, strip: number): { left: number; right: number } {
  return {
    left: Math.max(0, m.left - 16 - strip),
    right: Math.max(0, m.right - 16 - strip),
  };
}
