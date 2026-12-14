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
import { CAMPAIGN_LEVEL_PREFIX, campaignMatch, levelDef } from './campaign.ts';
import { versusMatch } from './twoPlayer.ts';

/** The level number of a campaign slot, or null. */
export function slotLevel(slot: MatchSlot): number | null {
  if (slot.mode !== 'campaign' || !slot.levelId) return null;
  const n = Number(slot.levelId.replace(CAMPAIGN_LEVEL_PREFIX, ''));
  return Number.isInteger(n) ? n : null;
}

export function configFromSlot(slot: MatchSlot): MatchConfig | null {
  if (slot.mode === 'campaign') {
    const n = slotLevel(slot);
    const level = n === null ? null : levelDef(n);
    return level ? campaignMatch(level, slot.relaxed ?? false, slot.seed) : null;
  }
  return slot.setup ? versusMatch(slot.setup, slot.seed) : null;
}

export function resumeSlot(slot: MatchSlot, buildId: string): Resume {
  return resumeMatch(slot, buildId, (s) => {
    const cfg = configFromSlot(s);
    if (!cfg) throw new Error('slot: no match to rebuild');
    return new Match(cfg);
  });
}
