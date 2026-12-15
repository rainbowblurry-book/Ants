/**
 * Save status on a scene (DR-173): a quiet 40 px acorn-check disc at (16,484)
 * for 1200 ms after each write, and a banner "Saving is off on this device."
 * when storage fails. Title, LevelSelect and Results call `attachSaveStatus`
 * once in `create()`; it detaches itself when the scene shuts down.
 */
import * as Phaser from 'phaser';
import { t } from '../i18n';
import type { SaveService } from '../save/service.ts';
import { tex } from './assets';
import { IconButton, JellyBox } from './components';
import type { FocusManager } from './focus';
import { type LayoutService, REG_LAYOUT, worldOffset } from './layout';
import { DISC_MS, SaveStatusModel } from './saveStatusModel.ts';
import { bodyFit } from './text';
import { color, cssColor, tokens } from './theme';

const DISC = { x: 16, y: 484, size: 40, icon: 28 } as const;
const BANNER = { x: 200, y: 16, w: 560, h: 64 } as const;
const CLOSE = { x: 768, y: 16, w: 64, h: 64 } as const;
const DEPTH = 9000;

export interface SaveStatusOptions {
  /** The scene's focus manager, so the banner's close button can take keyboard focus. */
  focus?: FocusManager | null;
  /** The banner shows on Title and LevelSelect only (DR-173); Results passes false. Default true. */
  banner?: boolean;
}

/** Returns a function that removes the indicator early. */
export function attachSaveStatus(
  scene: Phaser.Scene,
  save: SaveService,
  opts: SaveStatusOptions = {},
): () => void {
  const model = new SaveStatusModel(save.persistent);
  const layout = scene.registry.get(REG_LAYOUT) as LayoutService | undefined;
  /** Spec rects are written for a 16 px margin; a bigger device margin moves them in. */
  const inset = (side: 'left' | 'top' | 'bottom') =>
    Math.max(0, (layout?.margins[side] ?? 16) - 16 - (side === 'left' ? worldOffset() : 0));

  // ---- disc
  const disc = scene.add.container(DISC.x + inset('left'), DISC.y - inset('bottom'));
  const back = scene.add
    .circle(DISC.size / 2, DISC.size / 2, DISC.size / 2, color['ink-soft'])
    .setStrokeStyle(tokens.outline.base / 2, color.ink);
  const [atlas, frame] = tex('ui.icon.acorn-check');
  const icon = scene.add
    .image(DISC.size / 2, DISC.size / 2, atlas, frame)
    .setDisplaySize(DISC.icon, DISC.icon)
    .setTint(color.secondary);
  disc.add([back, icon]).setDepth(DEPTH).setVisible(false);

  // ---- banner
  let banner: Phaser.GameObjects.Container | null = null;
  let closeBtn: IconButton | null = null;
  const showBanner = () => {
    if (banner || !model.showBanner(opts.banner !== false)) return;
    const dy = inset('top');
    const c = scene.add.container(0, dy).setDepth(DEPTH);
    const pill = new JellyBox(scene, BANNER, {
      fill: 'secondary-shade',
      shade: null,
      radius: tokens.radius.lg,
      shadowY: tokens.shadowY.sm,
    });
    const line1 = bodyFit(
      scene,
      BANNER.x + BANNER.w / 2,
      BANNER.y + 20,
      t('save.offTitle'),
      'body',
      cssColor.ink,
      BANNER.w - 32,
    );
    const line2 = bodyFit(
      scene,
      BANNER.x + BANNER.w / 2,
      BANNER.y + 44,
      t('save.offBody'),
      'body',
      cssColor.ink,
      BANNER.w - 32,
    );
    line1.setOrigin(0.5, 0.5);
    line2.setOrigin(0.5, 0.5);
    closeBtn = new IconButton(scene, {
      id: 'save-banner-close',
      hit: CLOSE,
      icon: 'ui.icon.cross',
      focus: opts.focus ?? null,
      onActivate: () => {
        model.dismiss();
        hideBanner();
      },
    });
    c.add([pill, line1, line2, closeBtn]);
    banner = c;
    document.getElementById('sr')?.replaceChildren(t('save.offTitle'));
  };
  const hideBanner = () => {
    banner?.destroy();
    banner = null;
    closeBtn = null;
  };

  // ---- wiring
  let hideTimer: Phaser.Time.TimerEvent | null = null;
  const off = save.onWrite((kept) => {
    model.onWrite(kept, scene.time.now);
    if (kept) {
      disc.setVisible(true);
      hideTimer?.remove();
      hideTimer = scene.time.delayedCall(DISC_MS, () => disc.setVisible(false));
    } else {
      disc.setVisible(false);
      showBanner();
    }
  });
  showBanner();

  let done = false;
  const detach = () => {
    if (done) return;
    done = true;
    off();
    hideTimer?.remove();
    disc.destroy();
    hideBanner();
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, detach);
  return detach;
}
