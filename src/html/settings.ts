/**
 * STUB (stage 7 step 2-4 builder). The Settings dialog (HTML, DR-170) is written in the
 * settings/PWA worktree; its version of this file replaces this one at merge. The
 * signature below is the contract: the menus and Pause call it, and `onClose` runs when
 * the dialog closes (a stub closes at once).
 */
import type * as Phaser from 'phaser';
import type { SaveService } from '../save/service.ts';

export function openSettings(opts: {
  save: SaveService;
  onClose: () => void;
  game?: Phaser.Game;
}): void {
  opts.onClose();
}
