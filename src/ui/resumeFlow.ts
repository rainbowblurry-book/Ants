/**
 * Resuming a saved match from a menu (DR-047, DR-173): "The ants are remembering…" on a
 * card while the log replays, then the match; a match from another build, or one that no
 * longer reproduces, offers Back or Restart level instead.
 */
import type * as Phaser from 'phaser';
import { resumeSlot } from '../game/resume';
import { t } from '../i18n';
import type { MatchSlot } from '../save/matchSlot';
import type { Match } from '../sim/match';
import { ConfirmModal } from './ConfirmModal';
import { Panel } from './components';
import type { FocusManager } from './focus';
import type { Nav } from './nav';
import { BitmapLabel } from './text';
import { color } from './theme';

export function buildId(): string {
  return String(import.meta.env.VITE_BUILD_ID ?? 'dev');
}

export interface ResumeHandlers {
  onOk(match: Match): void;
  /** "Restart level" after a failed resume (the slot is dropped by the caller). */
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
    ConfirmModal.open(scene, {
      title: t('save.resumeTitle'),
      body: t('save.oldBuild'),
      confirm: t('save.restartLevel'),
      cancel: t('save.back'),
      style: 'primary',
      focus,
      nav,
      onConfirm: h.onRestart,
    });
  });
}
