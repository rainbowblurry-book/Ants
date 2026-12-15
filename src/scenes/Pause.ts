/**
 * Pause overlay (DR-171 as amended by J30, J40; UI.md §4.6).
 *
 * Scrim 70% over the frozen battle. Panel 400 wide at x 280; with n = 4
 * buttons h = 88 + n·72 + (n − 1)·12 + 32 = 444 at y 48. Title "Paused" 40
 * at panel y + 30, caption 18 at y + 66. Buttons 320x72 at x 320 from panel
 * y + 88, gap 12: Resume (primary, default focus), Restart (destructive
 * confirm), Settings, Quit to map. Footer "Match saved" or "Saving is off".
 *
 * The Battle and Hud scenes are paused while this runs, which freezes the
 * sim, the turn timer, the camera and ambient animation. Resume fades the
 * scrim for 150 ms, then waits a 600 ms ready delay (300 ms and no fade with
 * reduced motion), clears the input buffers (a logged `cancel`, DR-015) and
 * only then lets play run.
 *
 * Stage 5: Settings (an HTML dialog) and Quit to map (the map) arrive in
 * stage 7, so those two buttons show the disabled state until then.
 */
import * as Phaser from 'phaser';
import { applyScreenCamera, REG_RENDER_SCALE } from '../boot/config';
import type { RenderScale } from '../boot/renderScale';
import { htmlOverlayOpen } from '../html/overlayState';
import type { BattleLink } from '../hud/link';
import { t } from '../i18n';
import { image } from '../ui/assets';
import { ConfirmModal, modalOpen } from '../ui/ConfirmModal';
import { Button, bindFocusKeys, FocusRing, Panel } from '../ui/components';
import { FocusManager } from '../ui/focus';
import { type LayoutService, REG_LAYOUT, screenSize, worldOffset } from '../ui/layout';
import { reducedMotion } from '../ui/motion';
import { type NavHost, REG_NAV } from '../ui/navHost';
import { BitmapLabel, bodyText } from '../ui/text';
import { alpha, color, cssOnColor, tokens } from '../ui/theme';

export const PAUSE_KEY = 'pause';

const PANEL = { x: 280, w: 400 } as const;
const BTN = { x: 320, w: 320, h: 72, gap: 12 } as const;
const READY_MS = 600;
const READY_MS_REDUCED = 300;
const SCRIM_OUT_MS = 150;

export interface PauseHook {
  ready: boolean;
  resuming(): boolean;
  focused(): string | null;
  rect(id: string): { x: number; y: number; w: number; h: number } | null;
  footer: string;
}

declare global {
  interface Window {
    __pause?: PauseHook;
  }
}

export class Pause extends Phaser.Scene {
  private link!: BattleLink;
  private focus = new FocusManager();
  private resumingNow = false;
  private root!: Phaser.GameObjects.Container;
  private scrim!: Phaser.GameObjects.Rectangle;

  constructor() {
    super(PAUSE_KEY);
  }

  init(link: BattleLink): void {
    this.link = link;
    this.resumingNow = false;
  }

  create(): void {
    const s = this.registry.get(REG_RENDER_SCALE) as RenderScale;
    // The panel is laid out in 0..960, centred on a screen that may be wider (OVR-013).
    applyScreenCamera(this.cameras.main, s, 'centred');
    this.focus = new FocusManager();
    this.focus.setBack(() => this.resume());

    this.scrim = this.add
      .rectangle(-worldOffset(), 0, screenSize.w, 540, color.scrim, alpha.scrim)
      .setOrigin(0, 0)
      .setInteractive();
    const layoutService = this.registry.get(REG_LAYOUT) as LayoutService | undefined;
    const offResize = layoutService?.onResize(() => {
      applyScreenCamera(this.cameras.main, s, 'centred');
      this.scrim.setPosition(-worldOffset(), 0).setSize(screenSize.w, 540);
      this.scrim.input?.hitArea.setTo(0, 0, screenSize.w, 540);
    });
    if (offResize) this.events.once(Phaser.Scenes.Events.SHUTDOWN, offResize);
    this.root = this.add.container(0, 0);
    const n = 4;
    const h = 88 + n * BTN.h + (n - 1) * BTN.gap + 32;
    const y = Math.round((540 - h) / 2);
    const panel = new Panel(this, { x: PANEL.x, y, w: PANEL.w, h }, tokens.shadowY.lg);
    // DR-171 gives the lines at panel y + 30 and y + 66: read as line centres.
    const title = new BitmapLabel(this, 480, y + 30, t('pause.title'), 'title', color.ink);
    title.setTextOrigin(0.5, 0.5);
    const m = this.link.match;
    const caption = bodyText(
      this,
      480,
      y + 66,
      // Campaign: "Level N · Round R"; two-player: the arena name (Q-15 B, OVR-009).
      this.link.caption
        ? this.link.caption(m.turns.round)
        : this.link.level !== null
          ? t('pause.caption', { level: this.link.level, round: m.turns.round })
          : t('pause.round', { arena: t('arena.jungleHome'), round: m.turns.round }),
      'caption',
      cssOnColor.panel,
    );
    caption.setOrigin(0.5, 0.5);
    this.root.add([panel, title, caption]);

    const rects: Record<string, { x: number; y: number; w: number; h: number }> = {};
    const add = (
      id: string,
      label: string,
      variant: 'primary' | 'secondary',
      act: () => void,
      enabled = true,
    ) => {
      const i = Object.keys(rects).length;
      const r = { x: BTN.x, y: y + 88 + i * (BTN.h + BTN.gap), w: BTN.w, h: BTN.h };
      rects[id] = r;
      const b = new Button(this, {
        id,
        rect: r,
        label,
        variant,
        focus: this.focus,
        onActivate: act,
      });
      if (!enabled) b.setEnabled(false);
      this.root.add(b);
      return b;
    };
    add('resume', t('pause.resume'), 'primary', () => this.resume());
    if (this.link.oneTry) {
      // DR-153 / J40: the Restart slot becomes a 64 px caption row with Dot; the panel keeps its size.
      const i = Object.keys(rects).length;
      const ry = y + 88 + i * (BTN.h + BTN.gap);
      rects.oneTry = { x: BTN.x, y: ry + 4, w: BTN.w, h: 64 };
      const dot = image(this, BTN.x + 32, ry + 36, 'dot.avatar').setDisplaySize(48, 48);
      const note = bodyText(
        this,
        BTN.x + 64,
        ry + 36,
        t('pause.previewNote'),
        'body',
        cssOnColor.panel,
      );
      note.setOrigin(0, 0.5);
      this.root.add([dot, note]);
    } else add('restart', t('pause.restart'), 'secondary', () => this.confirmRestart());
    add('settings', t('pause.settings'), 'secondary', () => this.openSettings());
    add('quit', t('pause.quit'), 'secondary', () => this.confirmQuit(), this.link.canQuit);
    const footerText = this.link.saving() ? t('pause.saved') : t('pause.savingOff');
    const footer = bodyText(
      this,
      480,
      y + h - 16,
      footerText,
      'caption',
      cssOnColor.panel,
    ).setOrigin(0.5, 0.5);
    this.root.add(footer);

    new FocusRing(this, this.focus);
    bindFocusKeys(this, this.focus);
    this.focus.focus('resume');

    if (!reducedMotion()) {
      this.scrim.setAlpha(0);
      this.tweens.add({ targets: this.scrim, alpha: 1, duration: tokens.motion.scrim.ms });
      this.root.setScale(0.9).setAlpha(0);
      this.root.setPosition(480 * 0.1, 270 * 0.1);
      this.tweens.add({
        targets: this.root,
        scale: 1,
        x: 0,
        y: 0,
        alpha: 1,
        duration: tokens.motion.panelOpen.ms,
        ease: tokens.motion.panelOpen.ease,
      });
    }

    window.__pause = {
      ready: true,
      resuming: () => this.resumingNow,
      focused: () => this.focus.current?.id ?? null,
      rect: (id) => rects[id] ?? null,
      footer: footerText,
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.__pause = undefined;
    });
  }

  private confirmRestart(): void {
    if (this.resumingNow || modalOpen()) return;
    ConfirmModal.open(this, {
      title: t('pause.restartTitle'),
      body: t('pause.restartBody'),
      confirm: t('pause.restart'),
      cancel: t('modal.cancel'),
      style: 'destructive',
      focus: this.focus,
      nav: (this.registry.get(REG_NAV) as NavHost | undefined)?.nav ?? null,
      onConfirm: () => this.link.restart(),
    });
  }

  private openSettings(): void {
    if (this.resumingNow || modalOpen()) return;
    this.focus.enabled = false;
    this.link.settings(() => {
      this.focus.enabled = true;
      this.focus.focus('settings');
    });
  }

  private confirmQuit(): void {
    if (this.resumingNow || modalOpen()) return;
    const host = this.registry.get(REG_NAV) as NavHost | undefined;
    ConfirmModal.open(this, {
      title: t('pause.quitTitle'),
      // DR-153: the Preview's Quit confirm points back to the Level 0 sign.
      body: t(this.link.oneTry ? 'pause.quitPreview' : 'pause.quitBody'),
      confirm: t('pause.quit'),
      cancel: t('modal.cancel'),
      style: 'primary',
      focus: this.focus,
      nav: host?.nav ?? null,
      onConfirm: () => this.link.quit(),
    });
  }

  /** True during the ready delay after Resume. */
  isResuming(): boolean {
    return this.resumingNow;
  }

  /** DR-171 resume: scrim out, then the ready delay; input is ignored meanwhile. */
  resume(): void {
    if (this.resumingNow || modalOpen() || htmlOverlayOpen()) return;
    this.resumingNow = true;
    this.focus.enabled = false;
    const reduced = reducedMotion();
    this.root.setVisible(false);
    if (!reduced) this.tweens.add({ targets: this.scrim, alpha: 0, duration: SCRIM_OUT_MS });
    else this.scrim.setVisible(false);
    const wait = (reduced ? 0 : SCRIM_OUT_MS) + (reduced ? READY_MS_REDUCED : READY_MS);
    // DR-171: the ready delay is real time, not scene time (which slows on slow frames).
    const id = window.setTimeout(() => this.link.resumePlay(), wait);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.clearTimeout(id));
  }
}
