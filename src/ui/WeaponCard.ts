/**
 * Weapon unlock card (DR-142): a sheet 200,36,560x468 over a plum 70% scrim (the scrim token),
 * ribbon "NEW WEAPON!", a 160 plate with the weapon art (the placeholder art, DR-195), the name,
 * the one-line description, and Later / Try it. After `autoMs` (2200, or 2800 on L10) it
 * collapses into the reward row, as if Later was pressed.
 *
 * Not built: the 12 flat crumbs and the weapon sound gag (sound is stage 10); the two squash
 * bounces of the art play unless reduced motion is on.
 */
import type * as Phaser from 'phaser';
import { t } from '../i18n';
import { image } from './assets';
import { Button, Panel } from './components';
import type { FocusManager } from './focus';
import { motionMs, reducedMotion } from './motion';
import type { Nav } from './nav';
import { Sheet } from './sheet';
import { BitmapLabel, bodyFit } from './text';
import { color, cssColor } from './theme';

export type WeaponCardResult = 'later' | 'try';

export interface WeaponCardOptions {
  /** The weapons with a card text so far (DR-142: Grub, Roller and Plop come with L14, L24, L34). */
  weapon: 'dewdrop' | 'pollen';
  focus: FocusManager;
  nav: Nav | null;
  /** Collapses on its own after this long. */
  autoMs: number;
  onClose: (result: WeaponCardResult) => void;
}

const SHEET = { x: 200, y: 36, w: 560, h: 468 };

export function openWeaponCard(scene: Phaser.Scene, o: WeaponCardOptions): Sheet {
  let result: WeaponCardResult | null = null;
  const end = (r: WeaponCardResult): void => {
    if (result) return;
    result = r;
    sheet.close();
    o.onClose(r);
  };
  const sheet = new Sheet(scene, { focus: o.focus, nav: o.nav, onDismiss: () => end('later') });
  sheet.put(new Panel(scene, SHEET, 8), 1);
  const ribbon = new BitmapLabel(scene, 480, 76, t('wcard.ribbon'), 'title', color.action);
  ribbon.setTextOrigin(0.5, 0.5);
  ribbon.fitTo(t('wcard.ribbon'), 520);
  sheet.put(ribbon, 2);
  sheet.put(scene.add.circle(480, 196, 80, color.heal).setStrokeStyle(4, color.ink), 2);
  const art = image(scene, 480, 196, `weapon.art.${o.weapon}`).setDisplaySize(120, 120);
  sheet.put(art, 3);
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
  const name = new BitmapLabel(scene, 480, 300, t(`weapon.${o.weapon}`), 'title', color.ink);
  name.setTextOrigin(0.5, 0.5);
  name.fitTo(t(`weapon.${o.weapon}`), 500);
  sheet.put(name, 2);
  const desc = bodyFit(
    scene,
    SHEET.x + 32,
    342,
    t(`weaponDesc.${o.weapon}`),
    'body',
    cssColor.ink,
    SHEET.w - 64,
    2,
  );
  sheet.put(desc, 2);
  sheet.put(
    new Button(scene, {
      id: 'wcard-later',
      rect: { x: 260, y: 416, w: 144, h: 72 },
      label: t('wcard.later'),
      variant: 'secondary',
      focus: o.focus,
      onActivate: () => end('later'),
    }),
    3,
  );
  sheet.put(
    new Button(scene, {
      id: 'wcard-try',
      rect: { x: 420, y: 416, w: 280, h: 72 },
      label: t('wcard.tryIt'),
      variant: 'primary',
      focus: o.focus,
      onActivate: () => end('try'),
    }),
    3,
  );
  o.focus.focus('wcard-try');
  scene.time.delayedCall(o.autoMs, () => end('later'));
  return sheet;
}
