/**
 * Screen transition (DR-084): 220 ms out and 260 ms in through `ink`
 * (120 ms each under reduced motion). The cover is the `#screen-fade` element over
 * the canvas, so it works for every scene, and it takes the pointer while it
 * is up, so a double tap cannot start two screens. Input is never kept
 * waiting for the animation: a caller that cannot wait calls `run` directly.
 */
import { motionMs, reducedMotion } from './motion';
import { tokens } from './theme';

let busy = false;
/** A screen change asked for while another one is still fading: it runs when that one ends. */
let queued: (() => void) | null = null;

export function transitioning(): boolean {
  return busy;
}

/** Fades out, calls `swap` (start the next scene), then fades back in. */
export function transition(swap: () => void): void {
  const cover = document.getElementById('screen-fade');
  if (busy) {
    queued = swap;
    return;
  }
  if (!cover) {
    swap();
    return;
  }
  busy = true;
  const reduced = reducedMotion();
  const outMs = reduced ? tokens.motion.reduced.transitionMs : tokens.motion.screenOut.ms;
  const inMs = reduced ? tokens.motion.reduced.transitionMs : tokens.motion.screenIn.ms;
  cover.style.pointerEvents = 'auto';
  const out = cover.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: motionMs(outMs, reduced),
    fill: 'forwards',
  });
  out.onfinish = () => {
    swap();
    // Let the new scene draw its first frame before the cover lifts.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const back = cover.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: motionMs(inMs, reduced),
          fill: 'forwards',
        });
        back.onfinish = () => {
          cover.style.pointerEvents = 'none';
          out.cancel();
          back.cancel();
          busy = false;
          const next = queued;
          queued = null;
          if (next) transition(next);
        };
      }),
    );
  };
}
