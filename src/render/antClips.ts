/**
 * Which picture an ant shows (OVR-061). Pure: no Phaser, reads the ant and never changes it.
 */
import { AIM_CLIP_DEG, ANT_CLIPS, type AntClip } from '../assets/manifest.ts';
import type { Ant } from '../sim/movement.ts';

/** Px walked in one walk cycle: the feet move just as far back, so they never slide (OVR-061). */
export const WALK_CYCLE = 23.4;
const IDLE_MS = 180;
const AIM_MS = 320;
/** A blink of 130 ms about every 4 s, not all ants at once. */
const BLINK_EVERY = 4100;
const BLINK_MS = 130;

export interface AntView {
  /** Scene time in ms. */
  time: number;
  /** The aiming ant's angle in tenths of a degree; null for the others. */
  aimDeci: number | null;
  /** Reduced motion, or a still for a screenshot: no breathing, no blink, no spin. */
  still: boolean;
}

/**
 * The picture for an ant's state (exported for tests). `x` is where it is drawn, `prevX` the last
 * sim position, `launch` its velocity when it left the ground.
 */
export function antFrame(
  a: Pick<Ant, 'state' | 'vx' | 'vy' | 'facing' | 'x'>,
  index: number,
  x: number,
  prevX: number | undefined,
  launch: { vx: number; vy: number },
  v: AntView,
): { clip: AntClip; k: number } {
  if (a.state === 'ko') return { clip: 'ko', k: 0 };
  if (a.state === 'air') {
    // A back-flip travels away from the way the ant faces (DR-036): one full turn from take-off to
    // the same height.
    // The take-off decides: a wall or the edge of the world stops vx, not the spin.
    if (launch.vx * a.facing < 0 && launch.vy < 0) {
      if (v.still) return { clip: 'flip', k: 3 };
      const p = Math.min(1, Math.max(0, (a.vy - launch.vy) / (-2 * launch.vy)));
      return { clip: 'flip', k: Math.round(p * ANT_CLIPS.flip) % ANT_CLIPS.flip };
    }
    return { clip: 'hop', k: a.vy < 0 ? 0 : 1 };
  }
  if (prevX !== undefined && Math.abs(a.x - prevX) > 0.01) {
    const p = (x * a.facing) / WALK_CYCLE;
    return { clip: 'walk', k: Math.floor((p - Math.floor(p)) * ANT_CLIPS.walk) % ANT_CLIPS.walk };
  }
  const beat = (ms: number, n: number) =>
    v.still ? 0 : Math.floor((v.time + index * 437) / ms) % n;
  if (v.aimDeci !== null) {
    const deg = v.aimDeci / 10;
    let best = 0;
    AIM_CLIP_DEG.forEach((d, i) => {
      if (Math.abs(d - deg) < Math.abs((AIM_CLIP_DEG[best] as number) - deg)) best = i;
    });
    return { clip: `aim${best}` as AntClip, k: beat(AIM_MS, 4) };
  }
  if (!v.still && (v.time + index * 1370) % BLINK_EVERY < BLINK_MS) return { clip: 'blink', k: 0 };
  return { clip: 'idle', k: beat(IDLE_MS, ANT_CLIPS.idle) };
}
