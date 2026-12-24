/**
 * ai-cap assert 9 (PLAN §10, DR-070, OVR-023): the Level 70 Preview odds.
 *
 * An AI-25 bot stands in for a new player (team 0: 3 ants, 100 HP) against
 * the Preview rivals (team 1: 2 "Porch Scouts" at the level's rival HP, AI
 * 70), both with the Preview kit and ammo, on the Preview level file
 * (public/levels/000-preview.json), 200 seeds. The player side must win 35–60%
 * of them; if not, DR-070 tunes the rival HP (50–70), never the bot.
 *
 * STATUS (CP1 review fixes, measured with this file's seeds): on the Porch layout (now also Level 64), now
 * lifted 2 px for J50 and with the door gust (DR-032 gust turn, capped at 3 by DR-070: ±3 on 35%
 * of turns), the AI-25 stand-in wins 100 of 200 (0.500) at 60 HP, inside the band (98 before OVR-056
 * took gusts off the first turn). No
 * retune was needed (the stage 8 calm layout gave 100 of 200).
 *
 * The 200-seed assert runs only with PREVIEW_ODDS=1 (about 4 minutes; OVR-023 keeps it out of
 * the 30 s ai-cap budget). The always-on sentinel below plays the first 24 of those seeds
 * (9 of 24 = 0.375 at this commit) in a wide band, so a change to the Preview data, the bot or
 * the sim that moves the odds a long way fails the default suite. tests/levels.test.ts also pins
 * the Preview recipe and mask checksum: re-run PREVIEW_ODDS=1 when it changes.
 */
import { describe, expect, it } from 'vitest';
import { runBotMatch } from '../src/ai/botMatch.ts';
import { level0Def, level0Match } from '../src/game/campaign.ts';

const SEEDS = 200;
const NEW_PLAYER = 25;
const BAND = [0.35, 0.6] as const;

function playSeed(i: number) {
  const def = level0Def('preview');
  if (!def) throw new Error('no preview level');
  return runBotMatch({
    config: level0Match('preview', false, `preview-odds:${i}`),
    sides: [{ level: NEW_PLAYER }, { level: def.ai }],
  });
}

/** Always-on sentinel (CP1 review A7/C2): the first seeds of assert 9, a wide band. */
const SENTINEL_SEEDS = 24;
const SENTINEL_BAND = [0.25, 0.7] as const;

describe('ai-cap assert 9: Level 70 Preview odds (DR-070, OVR-023)', () => {
  it(`sentinel: the Preview plays out headless and deterministically, and an AI-${NEW_PLAYER} stand-in wins ${SENTINEL_BAND[0] * 100}–${SENTINEL_BAND[1] * 100}% of ${SENTINEL_SEEDS} seeds`, () => {
    const def = level0Def('preview');
    expect(def?.ai).toBe(70);
    const cfg = level0Match('preview', false, 'preview-odds:0');
    expect(cfg.ants.filter((a) => a.team === 1).map((a) => a.hp)).toEqual([60, 60]);
    let wins = 0;
    const first = playSeed(0);
    for (let i = 0; i < SENTINEL_SEEDS; i++) {
      const r = i === 0 ? first : playSeed(i);
      expect(r.result).not.toBeNull();
      expect(r.timeouts).toBe(0);
      expect(r.rejects).toBe(0);
      if (r.result?.winner === 0) wins++;
    }
    expect(playSeed(0).stateHash).toBe(first.stateHash);
    console.info(
      `preview odds (${SENTINEL_SEEDS} seeds): the AI-${NEW_PLAYER} stand-in won ${wins}`,
    );
    // A drift this far means the 200-seed assert 9 must be re-run (PREVIEW_ODDS=1).
    expect(wins / SENTINEL_SEEDS).toBeGreaterThanOrEqual(SENTINEL_BAND[0]);
    expect(wins / SENTINEL_SEEDS).toBeLessThanOrEqual(SENTINEL_BAND[1]);
  }, 120_000);

  it.runIf(process.env.PREVIEW_ODDS === '1')(
    `9. an AI-${NEW_PLAYER} stand-in wins ${BAND[0] * 100}–${BAND[1] * 100}% of ${SEEDS} seeds`,
    () => {
      let wins = 0;
      for (let i = 0; i < SEEDS; i++) if (playSeed(i).result?.winner === 0) wins++;
      console.info(`preview odds: ${wins}/${SEEDS} = ${(wins / SEEDS).toFixed(3)}`);
      expect(wins / SEEDS).toBeGreaterThanOrEqual(BAND[0]);
      expect(wins / SEEDS).toBeLessThanOrEqual(BAND[1]);
    },
    600_000,
  );
});
