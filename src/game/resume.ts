/**
 * Resuming a saved match (DR-047, DR-173). Pure: no Phaser.
 *
 * `matchFromSlot` builds the match exactly as it was created the first time;
 * `resumeSlot` replays the input log on it and checks the state hash. The bot
 * needs nothing replayed: its commands are in the log (OVR-024). What it
 * remembers between turns travels in the slot (OVR-029).
 */
import type { MatchSlot } from '../save/matchSlot.ts';
import { type Resume, resumeMatch } from '../save/matchSlot.ts';
import type { MatchConfig } from '../sim/match.ts';
import { Match } from '../sim/match.ts';
import {
  CAMPAIGN_LEVEL_PREFIX,
  campaignMatch,
  level0Match,
  level0PartOf,
  levelDef,
} from './campaign.ts';
import { versusMatch } from './twoPlayer.ts';

/** The level number of a campaign slot, or null. */
export function slotLevel(slot: MatchSlot): number | null {
  if (slot.mode !== 'campaign' || !slot.levelId) return null;
  const n = Number(slot.levelId.replace(CAMPAIGN_LEVEL_PREFIX, ''));
  return Number.isInteger(n) ? n : null;
}

export function configFromSlot(slot: MatchSlot): MatchConfig | null {
  if (slot.mode === 'campaign') {
    // DR-070: Quit and Resume keep the same Level 70 Preview match.
    const part = slot.levelId ? level0PartOf(slot.levelId) : null;
    if (part) return level0Match(part, slot.relaxed ?? false, slot.seed);
    const n = slotLevel(slot);
    const level = n === null ? null : levelDef(n);
    return level ? campaignMatch(level, slot.relaxed ?? false, slot.seed) : null;
  }
  return slot.setup ? versusMatch(slot.setup, slot.seed) : null;
}

/** What the card after a failed resume says and offers (DR-173). */
export interface FailedResumeCard {
  body: 'save.oldBuild' | 'save.damaged';
  /** Campaign restarts the level; a versus match starts over from Setup's values. */
  confirm: 'save.restartLevel' | 'save.startOver';
}

/**
 * Wording per reason: another build ("an older version") is not a damaged log, and a
 * two-player match has no level to restart. Either way the slot is useless: the caller drops it.
 */
export function failedResumeCard(
  reason: Extract<Resume, { ok: false }>['reason'],
  mode: MatchSlot['mode'],
): FailedResumeCard {
  return {
    body: reason === 'build' ? 'save.oldBuild' : 'save.damaged',
    confirm: mode === 'campaign' ? 'save.restartLevel' : 'save.startOver',
  };
}

/**
 * The replay is synchronous and short: a 40 000 tick log (about 11 minutes of play) replays in
 * about 90 ms in node, so even a phone 10x slower stays under 1 s. DR-173's "Start over after
 * 5 s of remembering" therefore cannot be reached by a real match, and the replay is not
 * chunked (measured at CP0 fix time, see OVR text).
 */
export function resumeSlot(slot: MatchSlot, buildId: string): Resume {
  return resumeMatch(slot, buildId, (s) => {
    const cfg = configFromSlot(s);
    if (!cfg) throw new Error('slot: no match to rebuild');
    return new Match(cfg);
  });
}
