/**
 * ai-cap assert 9 (PLAN §10, DR-070, OVR-023): the Level 70 Preview odds.
 *
 * An AI-25 bot stands in for a new player (team 0: 3 ants, 100 HP) against
 * the Preview rivals (team 1: 2 "Porch Scouts" at the level's rival HP, AI
 * 70), both with the Preview kit and ammo, on the Preview level file
 * (public/levels/000-preview.json), 200 seeds. The player side must win 35–60%
 * of them; if not, DR-070 tunes the rival HP (50–70), never the bot.
 *
 * STATUS (stage 8, measured with this file): on the first stand-in Porch layout the AI-25
 * stand-in won 156 of 200 at 60 HP (0.78) and 154 of 200 at 70 HP (0.77). The stand-in layout
 * (only the layout: the bot, the AI indexes, the kit and the ammo are unchanged) now puts a
 * narrow HARD pot (64x120, x 700) in front of the rivals as cover in place of the third plank
 * gap (x 672), and moves the rivals from x 770/880 to 800/890: the
 * AI-25 stand-in wins 100 of 200 (0.500, 3 draws) at 60 HP, inside the band. The 200-seed assert
 * still runs only with PREVIEW_ODDS=1 (about 4 minutes; OVR-023 keeps it out of the 30 s ai-cap
 * budget). The always-on part below plays 10
 * seeds of the real Preview match to check the runner, the data and
 * determinism.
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

describe('ai-cap assert 9: Level 70 Preview odds (DR-070, OVR-023)', () => {
  it('the Preview match plays out headless, deterministically, with the level data', () => {
    const def = level0Def('preview');
    expect(def?.ai).toBe(70);
    const cfg = level0Match('preview', false, 'preview-odds:0');
    expect(cfg.ants.filter((a) => a.team === 1).map((a) => a.hp)).toEqual([60, 60]);
    let wins = 0;
    const first = playSeed(0);
    for (let i = 0; i < 10; i++) {
      const r = i === 0 ? first : playSeed(i);
      expect(r.result).not.toBeNull();
      expect(r.timeouts).toBe(0);
      expect(r.rejects).toBe(0);
      if (r.result?.winner === 0) wins++;
    }
    expect(playSeed(0).stateHash).toBe(first.stateHash);
    console.info(`preview odds (10 seeds): the AI-${NEW_PLAYER} stand-in won ${wins}/10`);
  }, 60_000);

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
