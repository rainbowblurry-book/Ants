/**
 * The one `Nav` of the running game (DR-090).
 *
 * Every back source ends in `goBack()`: the UI back button (through
 * `history.back()`), the browser or Android back (popstate), and Esc. The
 * current scene hands in a handler for what its back rule does; the host
 * keeps the history entries in step with the screens:
 *   - a screen that is a step forward from the last one pushes an entry,
 *   - Battle and Results replace theirs (a finished match is never in history),
 *   - the game going back by itself drops the entries it leaves (`exit`).
 */
import { type BackSource, Nav, type NavAction, type SceneKey } from './nav';

/** Game registry key of the NavHost. */
export const REG_NAV = 'nav';

export type NavHandler = (action: NavAction, source: BackSource) => void;

export class NavHost {
  readonly nav: Nav;
  private handler: NavHandler | null = null;
  private detach: (() => void) | null = null;

  constructor(history: History = window.history) {
    this.nav = new Nav(history, (a, src) => this.handler?.(a, src));
  }

  attach(win: Window = window): void {
    this.detach?.();
    this.detach = this.nav.attach(win);
  }

  /** The scene that is up takes over the back rule. */
  setHandler(h: NavHandler | null): void {
    this.handler = h;
  }

  /** The screen the player is on, after a step forward, a replace, or a plain switch. */
  arrive(scene: SceneKey, how: 'forward' | 'replace' | 'set'): void {
    if (how === 'forward') this.nav.forward(scene);
    else if (how === 'replace') this.nav.replace(scene);
    else this.nav.scene = scene;
  }

  /** Esc, Android back's twin on the keyboard, and the UI back button. */
  esc(): void {
    this.nav.goBack('esc');
  }

  backButton(): void {
    this.nav.backButton();
  }
}
