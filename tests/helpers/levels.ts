/**
 * Vitest setup (vite.config.ts `test.setupFiles`): loads every level file from
 * public/levels/ into the level store, as Preload does in the game, so any
 * test can build a campaign or Level 0 match.
 */
import { loadAllLevels } from '../../tools/levelFiles.ts';

loadAllLevels();
