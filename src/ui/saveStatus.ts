/** STUB: replaced at merge by the Settings/PWA branch (DR-173 save status disc and banner). */
import type * as Phaser from 'phaser';
import type { SaveService } from '../save/service.ts';

export function attachSaveStatus(
  _scene: Phaser.Scene,
  _save: SaveService,
  _opts?: { focus?: unknown },
): () => void {
  return () => {};
}
