/**
 * Base class of the menu screens (Title, LevelSelect, TwoPlayerSetup,
 * Results): a centred 960 x 540 stage on a screen that may be wider, a
 * FocusManager with its ring and keys, the back rule through `NavHost`, the
 * test hook `window.__menu`, and the helpers every menu uses.
 *
 * Phaser scenes are reused, so `init()` resets every field; subclasses put
 * their own state in `build()`.
 */
import * as Phaser from 'phaser';
import { asset } from '../assets/manifest';
import { applyScreenCamera, REG_RENDER_SCALE } from '../boot/config';
import type { RenderScale } from '../boot/renderScale';
import { REG_SAVE, type SaveService } from '../save/service';
import { modalSettled } from './ConfirmModal';
import {
  Button,
  type ButtonVariant,
  bindFocusKeys,
  FocusRing,
  IconButton,
  type Rect,
} from './components';
import { FocusManager } from './focus';
import { type LayoutService, REG_LAYOUT, worldOffset } from './layout';
import { menuShift } from './menuShift';
import type { BackSource, NavAction, SceneKey } from './nav';
import { type NavHost, REG_NAV } from './navHost';
import { type ColorToken, color, cssColor } from './theme';
import { transition, transitioning } from './transition';

export interface MenuHook {
  scene: string;
  ready: boolean;
  rect(id: string): Rect | null;
  ids(): string[];
  focused(): string | null;
  /** No confirm card is open, or the open one has finished popping in (taps land where drawn). */
  modalSettled(): boolean;
  /** Scene facts for tests: texts, states, counts. */
  facts(): Record<string, unknown>;
  /** For test diagnostics: the scene has asked to leave, and a screen transition is running. */
  leaving(): { left: boolean; fading: boolean };
}

declare global {
  interface Window {
    __menu?: MenuHook;
  }
}

export abstract class MenuScene extends Phaser.Scene {
  protected focus = new FocusManager();
  protected s: RenderScale = 1;
  protected hit: Record<string, Rect> = {};
  protected svc!: SaveService;
  protected host!: NavHost;
  protected facts: Record<string, unknown> = {};
  /** Extra margin past 16 on the left and right of the stage (safe insets, DR-085). */
  protected shift = { left: 0, right: 0 };
  private seed: unknown;
  private left = false;

  /** The scene's Phaser key, and the key the history knows it by. */
  protected abstract readonly navKey: SceneKey;
  /** The camera background: a theme colour name. */
  protected abstract readonly bg: ColorToken;
  protected abstract build(data: unknown): void;

  init(data?: unknown): void {
    this.focus = new FocusManager();
    this.hit = {};
    this.facts = {};
    this.shift = { left: 0, right: 0 };
    this.seed = data;
    this.left = false;
  }

  create(): void {
    this.s = this.registry.get(REG_RENDER_SCALE) as RenderScale;
    this.svc = this.registry.get(REG_SAVE) as SaveService;
    this.host = this.registry.get(REG_NAV) as NavHost;
    const cam = this.cameras.main;
    cam.setBackgroundColor(cssColor[this.bg]);
    applyScreenCamera(cam, this.s, 'centred');
    const layout = this.registry.get(REG_LAYOUT) as LayoutService | undefined;
    if (layout) {
      this.shift = menuShift(layout.margins, worldOffset());
      const off = layout.onResize(() => applyScreenCamera(cam, this.s, 'centred'));
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    }
    this.focus.setBack(() => this.host.esc());
    this.host.setHandler((a, src) => this.onBack(a, src));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.host.setHandler(null));
    this.build(this.seed);
    new FocusRing(this, this.focus);
    bindFocusKeys(this, this.focus);
    this.installHook();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (window.__menu?.scene === this.scene.key) window.__menu = undefined;
    });
    this.game.events.emit('menu-ready', this.scene.key);
  }

  /** The scene's back rule (DR-090): a `goto` goes back one history entry; scenes override the rest. */
  protected onBack(action: NavAction, source: BackSource): void {
    if (action.kind === 'goto') this.goBackTo(action.scene, 1, source);
  }

  /** Left and right edges of the stage with the safe insets applied. */
  protected get edgeL(): number {
    return 16 + this.shift.left;
  }

  protected get edgeR(): number {
    return 960 - 16 - this.shift.right;
  }

  private installHook(): void {
    window.__menu = {
      scene: this.scene.key,
      ready: true,
      rect: (id) => this.hit[id] ?? this.focus.rectOf(id),
      ids: () => [...new Set([...Object.keys(this.hit), ...this.focus.allIds()])],
      focused: () => this.focus.current?.id ?? null,
      modalSettled,
      facts: () => ({ ...this.facts }),
      leaving: () => ({ left: this.left, fading: transitioning() }),
    };
  }

  /** A jelly button; its rect goes in the hook. */
  protected button(
    id: string,
    rect: Rect,
    label: string,
    variant: ButtonVariant,
    onActivate: () => void,
    ellipsis = false,
  ): Button {
    this.hit[id] = rect;
    return new Button(this, { id, rect, label, variant, focus: this.focus, onActivate, ellipsis });
  }

  protected iconButton(id: string, hit: Rect, icon: string, onActivate: () => void): IconButton {
    this.hit[id] = hit;
    return new IconButton(this, { id, hit, icon, focus: this.focus, onActivate });
  }

  /** The back button (DR-090, J36): 64 hit at (M, M); it takes the browser's own back path. */
  protected backButton(): IconButton {
    return this.iconButton('back', { x: this.edgeL, y: 16, w: 64, h: 64 }, 'ui.icon.back', () =>
      this.host.backButton(),
    );
  }

  /** Puts a 28 px icon left of a button's label, keeping the pair centred. */
  protected iconBeside(btn: Button, key: string): Phaser.GameObjects.Image {
    const e = asset(key);
    const textW = btn.label.fill.width;
    const gap = 8;
    const total = 28 + gap + textW;
    const img = this.add
      .image(-total / 2 + 14, btn.label.y, e.atlas, e.frame)
      .setDisplaySize(28, 28)
      .setTint(color.ink);
    btn.label.setX(-total / 2 + 28 + gap + textW / 2);
    btn.face.add(img);
    return img;
  }

  /**
   * Starts another screen through the ink transition. `how` is the history step
   * the arrival is: a step forward, a replace (Battle and Results, DR-090), or
   * a plain switch after the game already went back.
   */
  protected goTo(
    key: SceneKey,
    data: object | undefined,
    how: 'forward' | 'replace' | 'set' = 'forward',
  ): void {
    if (this.left) return;
    this.left = true;
    this.host.arrive(key, how);
    transition(() => this.scene.start(key, data));
  }

  /** The game goes back `n` history entries to `key` (Esc, a button, or the browser's own back). */
  protected goBackTo(
    key: SceneKey,
    n: number,
    source: 'ui' | 'browser' | 'esc',
    data?: object,
  ): void {
    if (this.left) return;
    this.left = true;
    this.host.nav.exit(key, n, source);
    transition(() => this.scene.start(key, data));
  }
}
