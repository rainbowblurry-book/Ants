/**
 * The weapon unlock card at a weapon's first level (DR-142, DR-072; CP1 A1), drawn in the Battle
 * HUD. It is the WeaponCard sheet's layout (src/ui/WeaponCard.ts): sheet 200,36,560x468 over the
 * 70% scrim, ribbon "NEW WEAPON!", a 160 art plate, the name, the one-line description, and
 * Later / Try it; after 2200 ms it closes as if Later was pressed.
 *
 * The HUD spans the whole W-wide screen (OVR-013) and has no FocusManager (DR-086), so the card
 * is placed in screen coordinates (the centred 960 stage starts at `worldOffset()`), and the
 * HUD's key handler maps Enter / Space to Try it and Esc / B to Later (the WeaponCard's default
 * focus is Try it).
 *
 * Not built (as in WeaponCard): the 12 flat crumbs and the weapon sound gag (stage 10).
 */
import type * as Phaser from 'phaser';
import { type StringKey, t } from '../i18n';
import type { WeaponId } from '../sim/weapons/types';
import { image } from '../ui/assets';
import { Button, Panel } from '../ui/components';
import { screenSize, worldOffset } from '../ui/layout';
import { motionMs, reducedMotion } from '../ui/motion';
import { BitmapLabel, bodyFit } from '../ui/text';
import { alpha, color, cssColor, logical } from '../ui/theme';

export type WeaponIntroResult = 'later' | 'try';

/** DR-142: the card collapses after 2200 ms. */
export const WEAPON_INTRO_MS = 2200;

const SHEET = { x: 200, y: 36, w: 560, h: 468 };

export class WeaponIntro {
  private parts: Phaser.GameObjects.GameObject[] = [];
  private closed = false;
  private timer: Phaser.Time.TimerEvent;
  private art: Phaser.GameObjects.Image | null = null;
  /** Button rects in HUD screen coordinates (the test hook). */
  readonly rects: Record<'later' | 'try', { x: number; y: number; w: number; h: number }>;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly weapon: WeaponId,
    depth: number,
    private readonly onClose: (r: WeaponIntroResult) => void,
  ) {
    const ox = worldOffset();
    const put = <T extends Phaser.GameObjects.GameObject & { setDepth(v: number): unknown }>(
      o: T,
      z: number,
    ): T => {
      o.setDepth(depth + z);
      this.parts.push(o);
      return o;
    };
    // The scrim takes every touch under the card (input outside it waits for the card).
    put(
      scene.add
        .rectangle(0, 0, screenSize.w, logical.height, color.scrim, alpha.scrim)
        .setOrigin(0, 0)
        .setInteractive(),
      0,
    );
    put(new Panel(scene, { ...SHEET, x: SHEET.x + ox }, 8), 1);
    const ribbon = new BitmapLabel(scene, 480 + ox, 76, t('wcard.ribbon'), 'title', color.action);
    ribbon.setTextOrigin(0.5, 0.5);
    ribbon.fitTo(t('wcard.ribbon'), 520);
    put(ribbon, 2);
    put(scene.add.circle(480 + ox, 196, 80, color.heal).setStrokeStyle(4, color.ink), 2);
    const art = put(
      image(scene, 480 + ox, 196, `weapon.art.${weapon}`).setDisplaySize(120, 120),
      3,
    );
    this.art = art;
    if (!reducedMotion()) {
      scene.tweens.add({
        targets: art,
        scaleX: art.scaleX * 1.12,
        scaleY: art.scaleY * 0.9,
        yoyo: true,
        repeat: 1,
        duration: motionMs(140),
      });
    }
    const nameText = t(`weapon.${weapon}` as StringKey);
    const name = new BitmapLabel(scene, 480 + ox, 300, nameText, 'title', color.ink);
    name.setTextOrigin(0.5, 0.5);
    name.fitTo(nameText, 500);
    put(name, 2);
    const desc = t(`weaponDesc.${weapon}` as StringKey);
    put(bodyFit(scene, SHEET.x + 32 + ox, 342, desc, 'body', cssColor.ink, SHEET.w - 64, 2), 2);
    this.rects = {
      later: { x: 260 + ox, y: 416, w: 144, h: 72 },
      try: { x: 420 + ox, y: 416, w: 280, h: 72 },
    };
    put(
      new Button(scene, {
        id: 'wcard-later',
        rect: this.rects.later,
        label: t('wcard.later'),
        variant: 'secondary',
        onActivate: () => this.close('later'),
      }),
      3,
    );
    put(
      new Button(scene, {
        id: 'wcard-try',
        rect: this.rects.try,
        label: t('wcard.tryIt'),
        variant: 'primary',
        onActivate: () => this.close('try'),
      }),
      3,
    );
    this.timer = scene.time.delayedCall(WEAPON_INTRO_MS, () => this.close('later'));
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  /** Closes the card once; `onClose` runs after its parts are gone. */
  close(r: WeaponIntroResult): void {
    if (this.closed) return;
    this.closed = true;
    this.drop();
    this.onClose(r);
  }

  /** The scene is going away: drop the parts without a result. */
  destroy(): void {
    if (this.closed) return;
    this.closed = true;
    this.drop();
  }

  private drop(): void {
    this.timer.remove(false);
    if (this.art) this.scene.tweens.killTweensOf(this.art);
    this.art = null;
    for (const p of this.parts) p.destroy();
    this.parts = [];
  }
}
