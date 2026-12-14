/**
 * The HTML splash (DR-091) and the audio gate (DR-092).
 *
 * `#splash` is in index.html, so it paints before the bundle exists. Here it
 * gets its words from the locale file, its progress from Preload, and the
 * "Tap to play" button when loading is done. The bar never goes backward and
 * stays up at least 600 ms. A failed load shows the "Couldn't load the ants."
 * panel with Try again (the page reloads: OVR-030).
 */
import { t } from '../i18n';

export const MIN_SPLASH_MS = 600;
/** Game registry key of the Splash. */
export const REG_SPLASH = 'splash';

function el<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

export class Splash {
  private shown = 0;
  private target = 0;
  private readonly t0 = performance.now();
  private raf = 0;

  /** Fills in the words from the locale file (the HTML holds English for the no-bundle case). */
  start(): void {
    const set = (id: string, key: Parameters<typeof t>[0]) => {
      const e = el(id);
      if (e) e.textContent = t(key);
    };
    set('gate', 'splash.tapToPlay');
    set('splash-error-title', 'splash.errorTitle');
    set('splash-error-body', 'splash.errorBody');
    set('splash-retry', 'splash.retry');
    const label = document.querySelector('#splash .label');
    if (label) label.textContent = t('splash.loading');
    const bar = document.querySelector('#splash .track');
    bar?.setAttribute('aria-label', t('splash.loadingAria'));
    this.loop();
  }

  /** 0..1 of the bytes loaded. The shown value follows it and never goes down. */
  setProgress(p: number): void {
    this.target = Math.max(this.target, Math.min(1, p));
  }

  private loop = (): void => {
    this.shown = Math.max(this.shown, this.shown + (this.target - this.shown) * 0.25);
    if (this.target - this.shown < 0.002) this.shown = this.target;
    const splash = el('splash');
    splash?.style.setProperty('--progress', String(this.shown));
    document
      .querySelector('#splash .track')
      ?.setAttribute('aria-valuenow', String(Math.round(this.shown * 100)));
    this.raf = requestAnimationFrame(this.loop);
  };

  /** The shown fraction (tests). */
  get progress(): number {
    return this.shown;
  }

  /** Waits out the minimum display time, then resolves. */
  async minTime(): Promise<void> {
    const left = MIN_SPLASH_MS - (performance.now() - this.t0);
    if (left > 0) await new Promise((r) => window.setTimeout(r, left));
  }

  /** The bar becomes the "Tap to play" button (DR-092). `onTap` runs inside the user gesture. */
  showGate(onTap: () => void): void {
    this.target = 1;
    const splash = el('splash');
    splash?.classList.add('is-ready');
    const gate = el<HTMLButtonElement>('gate');
    if (!gate) {
      onTap();
      return;
    }
    gate.hidden = false;
    gate.focus({ preventScroll: true });
    let done = false;
    const go = (e: Event) => {
      if (done) return;
      if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
      done = true;
      e.preventDefault?.();
      gate.removeEventListener('pointerup', go);
      window.removeEventListener('keydown', go, true);
      onTap();
    };
    gate.addEventListener('pointerup', go);
    window.addEventListener('keydown', go, true);
  }

  showError(retry: () => void): void {
    el('splash')?.classList.remove('is-ready');
    const track = document.querySelector<HTMLElement>('#splash .track');
    if (track) track.hidden = true;
    const label = document.querySelector<HTMLElement>('#splash .label');
    if (label) label.hidden = true;
    const panel = el('splash-error');
    if (!panel) return;
    panel.hidden = false;
    const btn = el<HTMLButtonElement>('splash-retry');
    btn?.focus({ preventScroll: true });
    btn?.addEventListener('click', retry, { once: true });
  }

  /** Fades the splash out over 250 ms (DR-092) and removes it from the layout. */
  hide(): void {
    cancelAnimationFrame(this.raf);
    const splash = el('splash');
    if (!splash) return;
    splash.setAttribute('aria-busy', 'false');
    splash.classList.add('is-leaving');
    window.setTimeout(() => {
      splash.hidden = true;
    }, 250);
  }
}
