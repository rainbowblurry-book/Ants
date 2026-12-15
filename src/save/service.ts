/**
 * The one live copy of the progress save (DR-018, DR-173).
 *
 * Wraps `SaveStore`: loads once at boot, writes after every change, and tells
 * the UI about it, so the save-status indicator (a 40 px acorn-check disc for
 * 1200 ms after a write, DR-173) and the "Saving is off" banner have one place
 * to listen. Pure: no Phaser, so node tests drive it.
 */

import { MATCH_KEY } from './matchSlot.ts';
import { freshSave, type SaveV1, type Settings } from './schema.ts';
import type { LoadStatus, SaveStore } from './store.ts';

/** Game registry key of the shared SaveService. */
export const REG_SAVE = 'save';

export type WriteListener = (ok: boolean) => void;

export class SaveService {
  save: SaveV1;
  readonly status: LoadStatus;
  private writeListeners = new Set<WriteListener>();
  private settingListeners = new Set<(s: Settings) => void>();

  constructor(readonly store: SaveStore) {
    const loaded = store.load();
    this.save = loaded.save;
    this.status = loaded.status;
  }

  /** False when the device will not keep saves (DR-173). */
  get persistent(): boolean {
    return this.store.persistent;
  }

  get settings(): Settings {
    return this.save.settings;
  }

  /** Applies a change and writes it. Returns false if the write failed (the game goes on from memory). */
  update(change: (s: SaveV1) => void): boolean {
    change(this.save);
    const ok = this.store.save(this.save);
    for (const l of this.writeListeners) l(ok && this.persistent);
    for (const l of this.settingListeners) l(this.save.settings);
    return ok;
  }

  /** Called after every write; the argument says whether it was kept on the device. */
  onWrite(l: WriteListener): () => void {
    this.writeListeners.add(l);
    return () => this.writeListeners.delete(l);
  }

  onSettings(l: (s: Settings) => void): () => void {
    this.settingListeners.add(l);
    return () => this.settingListeners.delete(l);
  }

  /** "Reset progress" (DR-170): levels, unlocks, the wardrobe and any saved match start again; settings stay. */
  reset(): void {
    this.update((s) => {
      const keep = s.settings;
      Object.assign(s, freshSave());
      s.settings = keep;
    });
    // A saved match belongs to the progress that is gone: Title must not offer "Resume" (DR-170).
    this.store.remove(MATCH_KEY);
  }
}
