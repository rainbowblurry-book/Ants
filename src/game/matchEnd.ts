/**
 * The end of a campaign match (DR-047, DR-090, DR-140). Pure: no Phaser.
 *
 * The result is written the moment the match is decided, and only then is the match slot
 * cleared, so a tab killed in the end hold (or a hidden tab that stretches it) never loses
 * both the slot and the result.
 */

import { clearSlot } from '../save/matchSlot.ts';
import type { SaveService } from '../save/service.ts';
import type { LevelDef } from './campaign.ts';
import type { CampaignResult } from './flow.ts';
import { applyCampaign, campaignResult, type Finish } from './results.ts';
import { applyGrants, autoEquip, grantFor } from './rewards.ts';

export function settleCampaign(svc: SaveService, level: LevelDef, fin: Finish): CampaignResult {
  const r = campaignResult(svc.save, level, fin);
  // A win earns its reward in the same write as the level (DR-140: a skip tap never loses it).
  // The grant reads the save as it was before this match, so a replay gives nothing new.
  if (r.won) r.rewards = grantFor(level.id, r.acorns, svc.save);
  svc.update((sv) => {
    applyCampaign(sv, r);
    if (r.rewards) {
      applyGrants(sv, r.rewards);
      autoEquip(sv, r.rewards);
    }
  });
  clearSlot(svc.store, 'campaign');
  return r;
}

/** Does this Battle save its match (slot) at all? The dev direct entry never touches saves. */
export function savesMatch(menus: boolean, staticMode: boolean): boolean {
  return menus && !staticMode;
}
