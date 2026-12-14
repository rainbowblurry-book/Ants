/**
 * The rotate screen's game side (DR-094, UI.md §4.1).
 *
 * The overlay itself is HTML (`#rotate`, shown by CSS on portrait + coarse
 * pointer). This watches the same media query: on portrait the game freezes
 * at once (`pause`: sim, timer, audio), landscape must hold 250 ms before it
 * runs again (`resume`), and input is ignored for 400 ms after that. There is
 * no Pause scene and no history entry.
 *
 * `RotateGate` is the pure state machine with an injected clock, so node
 * tests drive it; `watchRotate` wires it to `matchMedia` and the game.
 */

export const HOLD_MS = 250;
export const GRACE_MS = 400;

export type RotateState = 'landscape' | 'portrait' | 'holding' | 'grace';

export interface RotateEffects {
  pause(): void;
  resume(): void;
  /** Input is ignored while true (portrait, the hold, and the grace). */
  blockInput(on: boolean): void;
}

export interface Scheduler {
  after(ms: number, fn: () => void): () => void;
}

export class RotateGate {
  state: RotateState = 'landscape';
  private cancel: (() => void) | null = null;

  constructor(
    private readonly fx: RotateEffects,
    private readonly timers: Scheduler,
  ) {}

  /** The media query changed (or was read at start). */
  portrait(on: boolean): void {
    if (on) {
      this.cancel?.();
      this.cancel = null;
      if (this.state === 'portrait') return;
      // Portrait during the hold only restarts it (the game is still paused); during the grace
      // input is still blocked, so only the pause is new.
      const was = this.state;
      this.state = 'portrait';
      if (was === 'landscape') this.fx.blockInput(true);
      if (was === 'landscape' || was === 'grace') this.fx.pause();
      return;
    }
    if (this.state !== 'portrait') return;
    this.state = 'holding';
    this.cancel = this.timers.after(HOLD_MS, () => {
      this.state = 'grace';
      this.fx.resume();
      this.cancel = this.timers.after(GRACE_MS, () => {
        this.state = 'landscape';
        this.cancel = null;
        this.fx.blockInput(false);
      });
    });
  }

  /** True while the overlay is up or the game is still frozen or deaf. */
  get busy(): boolean {
    return this.state !== 'landscape';
  }
}

export const PORTRAIT_QUERY = '(orientation: portrait) and (pointer: coarse)';

/** Wires the gate to the page and the game. Returns the gate (tests read its state). */
export function watchRotate(
  fx: RotateEffects,
  win: Window = window,
): { gate: RotateGate; stop(): void } {
  const timers: Scheduler = {
    after: (ms, fn) => {
      const id = win.setTimeout(fn, ms);
      return () => win.clearTimeout(id);
    },
  };
  const gate = new RotateGate(fx, timers);
  const mq = win.matchMedia(PORTRAIT_QUERY);
  const on = (e: MediaQueryListEvent) => gate.portrait(e.matches);
  mq.addEventListener('change', on);
  if (mq.matches) gate.portrait(true);
  return { gate, stop: () => mq.removeEventListener('change', on) };
}
