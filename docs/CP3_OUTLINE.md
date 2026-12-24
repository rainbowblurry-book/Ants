# CP3 build outline: Biomes 4–5 (The Trail, Village Garden), Levels 31–50

> **Built 2026-12-23.** The open points below are settled in OVR-051 to OVR-055. Kept as the pattern for later batches (CP4: OVR-056 to OVR-058).

Written 2026-12-15 as prep only (owner: "keep heavy for later"). Nothing here is built. It follows ROADMAP CP3 and HANDOFF stage 9 ("each batch: kit, 20 levels, boss, comic, stickers and rewards"). Copy the CP2 pattern (OVR-044, OVR-045). Start only after CP2 is reviewed and on `main`.

## Sources (read these ids, not the whole doc set)
- Level rows L31–L50: `docs/PLAN.md` lines 271–290 (role, size, AI level, ammo, feature, rival count).
- Wind: DR-032 (+ J9), PLAN §5 table lines 166–167.
- Biome table: DR-050 lines 820–821 (crate drops, wind, hazards).
- Bosses: DR-053 table rows 4–5, DR-054.
- Rewards rhythm: DR-071/J26 (line 1309–1314), DR-072 unlock schedule (line 1324); Mound Plop unlock at L34 (DR-009/J23, line 1217).
- Comic panels: `docs/STORY.md` "Biome 4 · The Trail", "Biome 5 · Village Garden".
- Materials: DR-022; water / swim-back / lose a turn: DR-026 (already in `src/sim/movement.ts`).

## What each biome needs
| | Biome 4 · The Trail (L31–40) | Biome 5 · Village Garden (L41–50) |
|---|---|---|
| Wind (DR-032) | Level, fixed sign, 3..4 (`level` with `fixedSign`, `min`: exists) + a bell gust turn +2 | **Swirl**: magnitude 3, rotates 45° clockwise per turn; Wx = round(3·cos θ), Wy = round(3·sin θ) (vertical part) |
| Hazard | puddles (WATER, swim back, lose a turn: exists), ROCK pebbles (indestructible) | sunflower props that preview the wind; L47–48 add puddle rain (B4) |
| Twists | L37–38: puddles + bouncy ramps (B3 tent material) | L47–48: swirl + puddle rain |
| Rest level | L39 "pebble bowling" (3 v 2, AI 31) | L49 "vegetable piñatas" (3 v 2, AI 41) |
| Boss | L40 Sergeant Gravel, 390 HP, 2 phases, trick "bike gust 5, 1 round", cue bell + bike whoosh, cluster gravel (6 × 9, DR-037), 2 escorts | L50 Rancher Rosa, 420 HP, 2 phases, trick "vane sets wind 4, 2 rounds", cue weather vane spins + creak, cluster pea (6 × 10, one bounce, DR-037), 2 escorts |
| Rewards | L31 sticker page 6 + comic · L34 **Mound Plop unlocks** (Dot card, ammo 3) · L35 dance/nickname · L39 trinket · L40 big trinket or dance | L41 sticker page 7 + comic · L45 dance/nickname · L49 trinket · L50 big trinket or dance |

## Work split (when building; max 3 agents, HARD = Opus, ROUTINE = Sonnet)
1. **HARD (sim, changes replays):** the Swirl wind field in `src/sim/wind.ts` + `WindFieldSpec` `swirl`; the vertical part must reach the projectile (check `accel` uses `vertical`), deterministic, replay fixture, mutation-proven tests. The bell gust for B4 (a fixed +2 gust turn): check whether the `gust` spec covers it.
2. **HARD (boss data):** `boss.biome4` / `boss.biome5` rows in `src/sim/boss.ts`; Rosa's "vane sets wind 4" must work on top of a swirl field (decide: override the level and zero the vertical, or set magnitude 4). Phase 2 rules from DR-053 (+1 strength, shorter loop, escorts refill). Extend `tests/boss.test.ts` (telegraph one full turn ahead for both) and `e2e/boss.spec.ts` if cheap.
3. **ROUTINE (levels):** kits `src/levels/kits/{trail,garden}.ts`, `public/levels/031..050.json`, validator (J50) + ai-cap pass, contact sheet `ToUser/checklists/stage-09-b2-levels.png`.
4. **ROUTINE (UI/content):** HUD vertical chevron for swirl (UI.md / DR line 1949: 1–3 stacked chevrons + "Up"/"Down"), sunflower prop, comic panels B4–B5, stickers pages 6–7, rewards, en.json strings.
5. **Me:** integrate, full e2e, boss screenshots L40/L50, 2-reviewer review, OVR-047+ (OVR-046 is reserved for the audio wiring), CI, ff-merge.

## Open points to settle by a short debate and log as OVRs (not owner questions unless Tier G)
- B4 bell gust: how often (DR-032 gives +2, no chance %).
- Swirl start angle and whether rounding gives 8 distinct (Wx, Wy) pairs; how the gauge shows a diagonal.
- Rosa's trick on a swirl biome (see 2 above).
- Cluster numbers are settled (J13: DR-037 wins over DR-053's table; `clusterFor` already does this): B4 gravel = 6 pellets × 9 (gravity ×1.2, wind ×0.5); B5 pea = 6 × 10 with restitution 0.5 and **one bounce** (a pellet bounce may be new code: check `src/sim/weapons/*`).
- Terrain palette for B4–B5 (B2–B3 still reuse the Jungle colours: placeholder until stage 12).

## Rough cost
Bigger than CP2's content half: one new sim feature (swirl) plus two bosses. Expect 2–3 subagent runs plus one review. Do it in a fresh limit window.
