/**
 * Weapon unlock card (DR-142): a sheet 200,36,560x468 over a plum 70% scrim (the scrim token),
 * ribbon "NEW WEAPON!", a 160 plate with the weapon art (the placeholder art, DR-195), the name,
 * the one-line description, and Later / Try it. After `autoMs` (2200, or 2800 on L10) it
 * collapses into the reward row, as if Later was pressed.
 *
 * The ribbon is an `action` band with ink text (DR-080, J29: action takes ink, and raspberry text
 * on the butter sheet would fail contrast). "Try it" shows only when there is somewhere to try the
 * weapon (`canTry`): on L10 it leads to L11, which may not be built yet; then Later stands alone.
 *
 * Not built: the 12 flat crumbs and the weapon sound gag (sound is stage 10); the two squash
 * bounces of the art play unless reduced motion is on.
 */
import type * as Phaser from 'phaser';
import { t } from '../i18n';
import { image } from './assets';
import { Button, JellyBox, Panel } from './components';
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
  /** "Try it" has a level to go to (default true). Without it the card offers Later only. */
  canTry?: boolean;
  onClose: (result: WeaponCardResult) => void;
}

const SHEET = { x: 200, y: 36, w: 560, h: 468 };
/** The ribbon band (DR-142: 200,48,560x56), inset 16 inside the sheet's outline. */
const RIBBON = { x: 216, y: 48, w: 528, h: 56 };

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
  sheet.put(
    new JellyBox(scene, RIBBON, { fill: 'action', shade: 'action-shade', radius: 16, shadowY: 4 }),
    2,
  );
  // The label sits above the 8 px shade band, like a button label.
  const ribbon = new BitmapLabel(
    scene,
    480,
    RIBBON.y + RIBBON.h / 2 - 4,
    t('wcard.ribbon'),
    'title',
    color.ink,
  );
  ribbon.setTextOrigin(0.5, 0.5);
  ribbon.fitTo(t('wcard.ribbon'), RIBBON.w - 48);
  sheet.put(ribbon, 3);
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
  const canTry = o.canTry !== false;
  sheet.put(
    new Button(scene, {
      id: 'wcard-later',
      // Alone, Later takes the centre.
      rect: canTry ? { x: 260, y: 416, w: 144, h: 72 } : { x: 408, y: 416, w: 144, h: 72 },
      label: t('wcard.later'),
      variant: canTry ? 'secondary' : 'primary',
      focus: o.focus,
      onActivate: () => end('later'),
    }),
    3,
  );
  if (canTry) {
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
  }
  o.focus.focus(canTry ? 'wcard-try' : 'wcard-later');
  scene.time.delayedCall(o.autoMs, () => {
    if (sheet.isOpen) end('later');
  });
  return sheet;
}
