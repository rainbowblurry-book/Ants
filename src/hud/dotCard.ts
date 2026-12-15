/**
 * The Level 0 Dot card in the Battle HUD (DR-151, DR-152, J38): a non-modal 392x112 butter
 * card with Dot's 64 disc, a title and at most 2 body lines, or the 64x64 Dot bubble it
 * collapses to, in the same corner. A tap anywhere on it calls `onTap` (close, or reopen).
 * Input outside the card is never blocked.
 *
 * STAND-IN: Dot's disc is the aim face on a `sky-400`-like `info` disc; the entrance is a
 * 220 ms slide (a 100 ms fade with reduced motion).
 */
import * as Phaser from 'phaser';
import { image } from '../ui/assets';
import { JellyBox, Panel } from '../ui/components';
import type { Rect } from '../ui/layout';
import { motionMs, reducedMotion } from '../ui/motion';
import { BitmapLabel, bodyFit } from '../ui/text';
import { color, cssColor, tokens } from '../ui/theme';
import type { CardMode } from './dotTipQueue';

const BUBBLE = 64;

export class DotCard extends Phaser.GameObjects.Container {
  private key = '';
  private zone: Phaser.GameObjects.Zone;
  private tween: Phaser.Tweens.Tween | null = null;
  /** The rect drawn now (card or bubble), for the test hook. */
  shownRect: Rect | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly onTap: () => void,
  ) {
    super(scene, 0, 0);
    this.zone = scene.add.zone(0, 0, 1, 1).setOrigin(0, 0);
    this.zone.on('pointerdown', () => {
      if (this.visible) this.onTap();
    });
    this.setVisible(false);
    scene.add.existing(this);
  }

  /** Draws the card (or bubble) in `slot`, or hides it with `mode` null. */
  show(slot: Rect, mode: CardMode | null, title: string, text: string): void {
    const key = mode === null ? '' : `${mode}:${slot.x}:${title}:${text}`;
    if (key === this.key) return;
    const wasOpen = this.key.startsWith('open');
    this.key = key;
    this.tween?.stop();
    this.tween = null;
    this.removeAll(true);
    this.setAlpha(1).setPosition(0, 0);
    if (mode === null) {
      this.setVisible(false);
      this.shownRect = null;
      this.zone.disableInteractive();
      return;
    }
    this.setVisible(true);
    const right = slot.x > 480;
    const r: Rect =
      mode === 'open'
        ? slot
        : { x: right ? slot.x + slot.w - BUBBLE : slot.x, y: slot.y, w: BUBBLE, h: BUBBLE };
    this.shownRect = r;
    if (mode === 'open') {
      const panel = new Panel(this.scene, r, tokens.shadowY.md);
      this.add(panel);
      this.add(this.disc(r.x + 8 + 32, r.y + r.h / 2));
      if (title !== '') {
        const head = new BitmapLabel(this.scene, r.x + 84, r.y + 30, title, 'label', color.ink);
        head.setTextOrigin(0, 0.5);
        head.fitTo(title, r.w - 100, true);
        this.add(head);
      }
      const body = bodyFit(
        this.scene,
        r.x + 84,
        r.y + 48,
        text,
        'body',
        cssColor.ink,
        r.w - 100,
        2,
      );
      // A card with no title (a Dot line from the docs, CP1 A1) centres its body.
      if (title === '') body.setY(Math.round(r.y + (r.h - body.height) / 2));
      this.add(body);
      if (!wasOpen) this.enter(right);
    } else {
      const box = new JellyBox(this.scene, r, {
        fill: 'panel',
        shade: null,
        radius: BUBBLE / 2,
        shadowY: tokens.shadowY.sm,
      });
      this.add(box);
      this.add(this.disc(r.x + BUBBLE / 2, r.y + BUBBLE / 2, 48));
    }
    this.zone.setPosition(r.x, r.y).setSize(r.w, r.h);
    if (this.zone.input) this.zone.input.hitArea.setTo(0, 0, r.w, r.h);
    else this.zone.setInteractive();
    this.zone.setDepth(this.depth + 1);
  }

  private disc(x: number, y: number, d = 64): Phaser.GameObjects.Container {
    const c = this.scene.add.container(x, y);
    c.add(this.scene.add.circle(0, 0, d / 2, color.info).setStrokeStyle(4, color.ink));
    c.add(image(this.scene, 0, 0, 'dot.avatar').setDisplaySize(d * 0.75, d * 0.75));
    return c;
  }

  /** DR-151: enter 220 ms (slide 24 and back-out); reduced motion: a 100 ms fade. */
  private enter(right: boolean): void {
    if (reducedMotion()) {
      this.setAlpha(0);
      this.tween = this.scene.tweens.add({ targets: this, alpha: 1, duration: 100 });
      return;
    }
    this.setX(right ? 24 : -24);
    this.tween = this.scene.tweens.add({
      targets: this,
      x: 0,
      duration: motionMs(220),
      ease: 'Back.Out',
      onComplete: () => {
        if (!this.scene) return;
        this.tween = null;
      },
    });
  }

  override setDepth(v: number): this {
    super.setDepth(v);
    this.zone?.setDepth(v + 1);
    return this;
  }

  override destroy(fromScene?: boolean): void {
    this.tween?.stop();
    this.tween = null;
    this.zone.destroy();
    super.destroy(fromScene);
  }
}
