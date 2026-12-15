/**
 * Resuming a saved match from a menu (DR-047, DR-173): "The ants are remembering…" on a
 * card while the log replays, then the match; a match from another build, or one that no
 * longer reproduces, offers Back or Restart level (Start over, in a two-player match) instead.
 * Either way the slot is dropped when the player answers, so it is not offered again for ever.
 */
import type * as Phaser from 'phaser';
import { buildId } from '../game/build';
import { failedResumeCard, resumeSlot } from '../game/resume';
import { t } from '../i18n';
import { clearSlot, type MatchSlot } from '../save/matchSlot';
import { REG_SAVE, type SaveService } from '../save/service';
import type { Match } from '../sim/match';
import { ConfirmModal } from './ConfirmModal';
import { Panel } from './components';
import type { FocusManager } from './focus';
import type { Nav } from './nav';
import { BitmapLabel } from './text';
import { color } from './theme';

export interface ResumeHandlers {
  onOk(match: Match): void;
  /** "Restart level" or "Start over" after a failed resume (the slot is dropped before this runs). */
  onRestart(): void;
}

export function resumeWithCard(
  scene: Phaser.Scene,
  focus: FocusManager,
  nav: Nav | null,
  slot: MatchSlot,
  h: ResumeHandlers,
): void {
  const card = scene.add.container(0, 0).setDepth(30_000);
  const panel = new Panel(scene, { x: 240, y: 210, w: 480, h: 120 });
  const label = new BitmapLabel(scene, 480, 270, t('save.remembering'), 'label', color.ink);
  label.setTextOrigin(0.5, 0.5);
  label.fitTo(t('save.remembering'), 432);
  card.add([panel, label]);
  focus.enabled = false;
  // One frame for the card to show, then the replay (up to about 3 s, DR-047).
  scene.time.delayedCall(60, () => {
    const res = resumeSlot(slot, buildId());
    card.destroy();
    focus.enabled = true;
    if (res.ok) {
      h.onOk(res.match);
      return;
    }
    const failed = failedResumeCard(res.reason, slot.mode);
    const store = (scene.registry.get(REG_SAVE) as SaveService | undefined)?.store;
    const drop = () => {
      if (store) clearSlot(store, slot.mode);
    };
    ConfirmModal.open(scene, {
      title: t('save.resumeTitle'),
      body: t(failed.body),
      confirm: t(failed.confirm),
      cancel: t('save.back'),
      style: 'primary',
      focus,
      nav,
      onConfirm: () => {
        drop();
        h.onRestart();
      },
      onCancel: drop,
      onDismiss: drop,
    });
  });
}
