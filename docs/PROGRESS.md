# Progress

**Current stage:** **stage 9 batch 3 (CP4, Levels 51–70, two bosses)**: built 2026-12-24 on `claude/dazzling-lamport-95n15i`, on top of batch 2 (CP3, Levels 31–50: CI green at 9bba8b9, the owner said "not now" to merging). Live: stages 9 batch 1, 10, the approved ants and "Send feedback". **Now:** the 3D look (OVR-059), Biome 1 done on the same branch, waiting for the owner's phone check. Next: Biomes 2–7 in that look, then CP5 (Biomes 8–9).

**Owner's to-do list:** `ToUser/TODO.md` is the one place for questions, reviews and checks for the owner. This file does not copy them.

> **ANT ART: approved.** The owner approved Little Adventurer 2.0 (R-09, DR-007b) on their phone on 2026-12-23. `ANT_ART_APPROVED = true`. The old R-03 set (`art/ants/`, `tools/draw-ants.ts`) is unused and can be removed in stage 12.

**Branches:** one per stage, `build/stage-NN-name`, merged to `main` when CI is green (DR-194).

## Build log

### The 3D look, Biome 1 (OVR-059) — built 2026-12-24
- Blender scenery and textures for Levels 1–10 and Practice, about 290 KB. Texture memory in Level 1: 41 MB of the 96 MB budget.
- A single blast repaints in 4.5–8 ms on this container's software renderer (budget: median 3 ms, p95 6 ms). Not measured on a phone yet.
- Drawing one frame at 1280x720 without a graphics chip: 52 ms in Level 1, 45 ms in Level 11 (old look); 56–62 ms before empty sky pieces and hidden scenery were left out. If phones struggle, drop the sunbeams and corner leaves first.
- CI on 41eb426: one desktop e2e failed twice (`bot.spec.ts`, Level 40 bot): the test had to catch a 0.9 s moment and came late. It now also accepts the bot's think phase.
- CI on 7fb6395: the stepper e2e failed on desktop, and that was a real bug: a tap could move the aim 2 steps (OVR-060).
- The 3D ants (OVR-061): every ant picture in the game, with real walk, aim, hop and flip clips. The owner chose them from the sample on 2026-12-24.
- **Open:** the owner's look at Level 1 with the 3D ants on a phone; Biomes 2–10; trinkets, weapons and pickups in the new look; the story pictures, map and menus in the new look.

### Stage 9 batch 3 · CP4: Picnic Park and The Porch, Levels 51–70 (HARD) — built 2026-12-24
Branch `claude/dazzling-lamport-95n15i`, on top of CP3.

- **Rules:** the kite and door gusts, the Duke of Crumbs' two-way gust and Lady Latch's three-round one, sesame and button pellets (OVR-056).
- **Levels:** 20 level files on the new `picnic` kit and the real `porch` kit; every level passes the validator. Level 64 is the Preview's layout. Contact sheet `ToUser/checklists/stage-09-b3-levels.png`.
- **Screen and sound:** "Gust next" with its level and side, the kite, the screen door (OVR-057). Rewards, six story panels, two backdrops (OVR-058).
- **Review (2 reviewers, 2026-12-24):** no crash, desync or replay break. Fixed: boss banners cut off on every boss, a silent first gust cue, gusts on the first turn, Level 61's wind, the Duke's second gust promised but cut, "Gust next 0", props moving after a resume and floating over craters, missing jelly (L51, L54) and floor gap (L65). Left: boss difficulty (Q-21, the owner's call); the album's two pages named "The Porch".
- **Bot check:** at aim level 70 a bot wins 5 to 8 of 10 on the normal levels, 0 to 1 of 14 on L60 and L70. Nobody has played these levels by hand yet. (Measured before the wind fixes.)

### Stage 9 batch 2 · CP3: The Trail and Village Garden, Levels 31–50 (HARD) — built 2026-12-23
Branch `claude/dazzling-lamport-95n15i` (the session's branch; DR-194's `build/stage-…` name was not used, so CI is started by hand).

- **Rules:** puddles that drain, the bell gust, the swirl wind, Sergeant Gravel and Rancher Rosa, the bouncing pea pellet (OVR-051).
- **Levels:** 20 level files on two new kits; every level passes the validator, the Garden in all 8 wind directions. Contact sheet `ToUser/checklists/stage-09-b2-levels.png`.
- **Screen and sound:** wind chips, a gauge that turns, sunflowers, bell and creak (OVR-052). Rewards and Wardrobe pages (OVR-053).
- **Deviation from the plan (the owner's comment, 2026-12-23):** the story panels of Biomes 1–5 now use the approved ants (OVR-054), and battles have a simple backdrop (OVR-055). Both were due in stage 12.
- **Review (2 reviewers, 2026-12-23):** no blockers; all findings fixed except the difficulty of Levels 40 and 50, which is the owner's call (Q-21).
- **Bot check:** a level-45 bot finished a match on all 20 levels. It lost L32, L36, L40, L42, L46 and L50. A bot is not a person: nobody has played these levels by hand yet.

### Stage 12 (part) · R-09 ant redraw, Gates A–C — integrated 2026-12-16, CI green, waiting for the owner's phone check
Branch `build/stage-12-art`, from `claude/determined-heisenberg-cilspz` (`main` 881750b plus the R-09 commits).

- **Gates A and B** (DR-007b): the Little Adventurer 2.0 master and the full 24-frame set, drawn by `tools/draw-ants-v2.ts` with its own palette `art/ants-v2/palette.json`. The owner approved the set as a development candidate; Gate B revision 2 fixed the cocky eyes, the back-flip and the hero lose hands. DR-007c records the owner's permission for original, commercially compliant AI-assisted art; C11 records the verified OpenAI Europe terms.
- **Gate C:** the manifest's ant sources point at `art/ants-v2/`, and `tools/build-ui.ts` resolves the ant-only colours first. The keys, frames, origins and hurtboxes are unchanged, and a test pins them. The renderer is unchanged. The old `art/ants/` set stays on disk until approval.
- **Checks:** lint, typecheck, unit tests (847 passed, 1 skipped), assets and the build pass; e2e 209 passed, 4 skipped. Real-gameplay screenshots at 3 sizes: `ToUser/checklists/ant-v2-gate-c/`.
- **CI:** green on `d6974ec` (https://github.com/rainbowblurry-book/Ants/actions/runs/49799393852): test, e2e on desktop-1280x720, phone-844x390 and phone-667x375. Build and deploy are skipped on `build/**` branches, so nothing was deployed.
- **Owner (2026-12-16):** Gate C looks good in the visual review. No more art changes and no scope growth. `ANT_ART_APPROVED` stays `false` until the owner checks the integrated game on their own phone.
- **Merge (2026-12-22):** the owner asked to put the ants live for the phone check. `main` (stages 9 and 10) is merged into this branch; no art file changed. `ANT_ART_APPROVED` stays `false`.
- **Open:** the owner's phone check and approval (R-09 / D16), which flips `ANT_ART_APPROVED` and adds a Status line to DR-007b. The rest of stage 12 (weapon, pickup and trinket art, the trinket anchor and overlap test) is still to do.

### Stage 10 · Audio (ROUTINE) — built 2026-12-15, review fixes 2026-12-22
Branch `build/stage-10-audio`, on `main` and live since 2026-12-22 (54d3734).

**Built**
- **Synth:** every sound is made in code (`src/audio/`), no audio files. Effects, ant voices, one music loop per biome with a faster boss version, the Settings sliders and mute, the first-tap unlock.
- **Logged:** OVR-046.

**Review fixes** (OVR-046): Pause swapped the battle music; the sound could wake behind the rotate screen; no boss cues; no last-5-seconds tick; the lost Preview played the win tune with the wrong biome's music. Second pass: a refused sound restart could end in the error screen, a phone call now opens Pause, a limiter stops clipping, and the sound tests catch broken sound.

**Open**
- The owner's listen test (L-10 in `ToUser/TODO.md`): no one has heard it yet.

### Stage 9 batch 1 (CP2) · Biomes 2–3 and the boss loop — built 2026-12-15, review fixes 2026-12-22
Branch `build/stage-09-biomes`, on `main` and live since 2026-12-22 (b1d3529).

**Built**
- **Boss loop:** `src/sim/boss.ts` (DR-053 loop, DR-037 cluster, phases), the boss plate, Next chip, ghost arrow and banners (DR-126), and the bot playing boss turns. L10 Big Mama Leafy, L20 Foreman Chip, L30 Captain S'more.
- **Levels:** The Clearing and The Camp kits, L11–L30, Column wind in level data. Comics, stickers, trinkets, dances, and the Tunnel Grub (L14) and Pill Roller (L24) cards.
- **Boss screenshots:** `ToUser/checklists/stage-09-boss-L10/L20/L30-telegraph.png` (taken before the updraft was drawn).
- **Logged:** OVR-044, OVR-045, OVR-047, OVR-048.

**Review fixes**
- The Camp's updraft was invisible: now a dashed zone with rising chevrons plus an "Updraft" chip.
- A boss knocked out after its cue left a stale warning up for the rest of the match.
- S'more's banner spoke of wind; it now names the updraft.
- The boss warning said "next round" when the trick was 2 or 3 turns off; banner and chip now give the real count.
- Boss names were too small on phones; ghost and live wind arrows overlapped; both fixed.
- Rivals knocked behind a boss fort shot their own side; the forts now reach the world's edge.
- Dances cut short left the Wardrobe ant squashed; "In battle" tag and Biome 3 comic art fixed.
- Boss wins read "Boss dizzy!" with "Next stop" (part of DR-144).

**Open**
- The boss is drawn like its escorts: the 1.6× boss (DR-053) waits for the stage 12 ant art.
- Biomes 2–3 still use Biome 1's sky and terrain colours (placeholder palette, art stage).
- "Gust" and "Vent next" chips (OVR-047) come with the biomes that need them.
- Q-19: how strong the Level 30 smoke is. Q-20: shots hitting a teammate on the same spot.
- DR-144's stretcher beat and biome-complete card are not built (OVR-048).

### Stage 8 · M2 campaign slice (HARD) — built and reviewed 2026-12-15
Branch `build/stage-08-campaign`. Built by parallel subagents (sim and bot changes; levels, compiler and validator; rewards and screens; Level 0 and the HUD), a 6-lens review by three Opus reviewers, and three fix batches (sim and data; screens; HUD, Level 0 and Dot cards).

**Built**
- **Sim (owner answers Q-01..03, OVR-031..033):** the ownJump fall rule, Plop on water, the Dewdrop bounce, `hpFloor` and `popBack` for Level 0, bonus ammo and kit-only restock (OVR-039, Q-18 open). The OVR-021 late-solve fix: a late plan is re-aimed for the ticks already gone.
- **Levels:** level schema, Jungle and Porch stand-in kits, the mask compiler (`npm run levels`), the validator with the J50 spawn rule over the DR-085 margin envelope (`npm run levels:validate`), a contact sheet, and L1–L10, Practice and the Level 70 Preview as JSON and RLE masks. Tick-free wind: Level fields, the L7–L8 flip at round 4, the Preview door gust (OVR-043).
- **Level 0:** Practice (can't lose, scripted wind, Dot cards, Next after turn 3, Sneak Shot chips) and the one-try Preview (ai-cap assert 9: 98 of 200 = 0.490), with a 24-seed sentinel and a pin in the unit tests.
- **Rewards and screens:** L1–L10 rewards (trinkets, dances, sticker pages, Dewdrop at L4, Pollen at L10), the reward row and weapon card on Results, Album (73 earnable), Wardrobe (trinkets, dances, nicknames), the Comic scene with the Biome 1 panels (stand-in vector art), the Practice and Preview cards.
- **HUD:** the tray holds the level kit; the L1 teach card and wind-gauge ring; the L4 Dewdrop card with Try it and a New! tag; Retry with a hint; keys N and H.
- **CI timing (OVR-040):** Phaser game time now follows real time on slow frames; CI's 3–4 fps runners had run game time at about 6% speed.
- **Logged:** OVR-037..043.

**Review and fixes (3 Opus reviewers, 6 lenses)**
- **Sim and data:** the J50 rule checked one margin only (8 levels raised 2–30 px), no L7–L8 flip or Preview gust, the Preview could be restarted by quitting, assert 9 had no always-on guard, L9 had no Honey Drops, the level store kept decoded grids.
- **Screens:** Sheet cleanup and R under modals, pager focus in Comic and Album, the reward row's scale, contrast and text fit, an album that could never be completed (78 → 73), Try it with no next level, the Preview card layout.
- **HUD and Level 0:** no campaign Dot moments, a tray with weapons the level never gives, a replayed Practice that trapped the player, text overflow, tweens on the wrong object, redraws every frame.
- **Found by me:** a Wardrobe crash from a dance tween on a destroyed sprite; CI-only e2e timing (taps during the confirm card's pop-in, the L4 card closing before the tap, album flips, a slow screenshot letting the bot fire).
- **Mutation checks:** every new unit test was shown to fail under a mutation.

**Deferred, with reasons**
- Final comic, jungle and ant art (stand-ins; R-09 and the art stages). Weapon cards for Grub, Roller and Plop (their levels come in stage 9). "Playwright plays L1 to a win" uses the test knock-out hook, not aimed shots. The boss loop and biomes 2–10 (CP2 onward).

### Stage 7 · Menus and system screens (ROUTINE) — built and reviewed 2026-12-15
Branch `build/stage-07-menus`. Infrastructure by a subagent (a3c8a81, committed unchecked before a usage limit), then two Sonnet builders in parallel (scenes and wiring; Settings, PWA and licences), a 2-reviewer focused review (Opus: logic against the docs; UI, accessibility and overlays) and two fix batches.

**Built**
- **Screens:** Boot (splash and audio gate, DR-091/092), Preload (feeds the bar; error panel and reload, OVR-030), Title (DR-093/095: Play/Continue with "Lv N", 2 Players, Settings, sound, fullscreen or the iPhone install sheet, "Resume your match?"), LevelSelect (DR-100..105: pager with swipe and Q/E/PgUp/PgDn, 10-node path, info card with kit, goals and wind, locked cards and fogged biomes, Level 0 panel, skip sticky note with a thwap, J41), TwoPlayerSetup (DR-180..183: team cards, 12 preset names, map picker, kit strip, Ants stepper, turn chips, toggles, Resume pill), Results (DR-140..145: acorn and goal reveal per J48, defeat card with tip or skip offer per J17, versus card, Rematch with a new seed).
- **Flow:** one Nav for Back, Esc and browser back (DR-090), including Forward ignored, layers for Pause, confirms, the name picker and the HTML overlays; finished matches replace their history entry. Battle/Hud/Pause take `init(BattleStart)`, the campaign and versus match slots (OVR-029), resume from Title, the map and Setup, and the result saved at matchEnd.
- **HTML:** Settings (DR-170: sound, play, display with reduced motion, text size, performance mode, fullscreen, install, language; About with credits "Made by BlurryRainbow" and the licence texts; Reset progress), the iPhone install sheet, the rotate gate (DR-094; a match lands on Pause on return, OVR-035), one counted input lock shared by overlays and the rotate gate, the save-status disc and "Saving is off" banner (DR-173).
- **PWA and licences:** generated manifest and icons from `theme.json` and the ant face (`tools/gen-pwa.ts`), `public/licenses/` (Phaser MIT, Lilita One and Nunito OFL) and a generated `THIRD_PARTY.txt` with the runtime packages' licence texts (DR-096, DR-174). No service worker yet (stage 13).
- **i18n:** every new string in `en.json`; `?lang=en-XA` walks every menu with no overflow at the 3 viewports (UI.md §6 check 4).
- **Logged:** OVR-028 (stand-ins, disabled buttons, builder copy), OVR-029 (match slots), OVR-030 (splash retry), OVR-035 (portrait return lands on Pause), OVR-036 (Settings choices); the owner's answers Q-01..03 and Q-17 as OVR-031..034.

**Review and fixes (2 Opus reviewers, 24 findings, all fixed)**
- **Logic:** dismissing a "Resume?" card started a new match and overwrote the saved one; HTML overlays were not nav layers (Android back resumed the match behind Settings); browser Forward acted as Back; a win was unsaved for 1.6 s after the slot was cleared; Restart confirm and name picker not nav layers; "Go to Level N" pointed at another locked level; a skip offer on a cleared level; the dev entry wrote the real versus slot; failed-resume wording; the skip thwap.
- **UI:** Settings could not scroll by touch (a document-wide touchmove block); taps went through overlays to the canvas; rotate re-enabled input under Settings; page keys under a modal lost the keyboard focus; the "Saving is off" banner returned on every screen; Erase kept the match slot and Title kept "Continue"; Credits focus; reduced motion in HTML; local manifest scope; MIT notices; duplicated `buildId()`.
- **Found by me:** the merged WIP failed lint and two unit tests (a `#fade` id read as a colour, the new `muted` setting); a CI-only race on Results (live before the default focus) failed the desktop keyboard Rematch walk.
- **Mutation checks:** every new unit test was shown to fail under a mutation (builders' lists, plus mine for the nav and slot tests).

**Deferred, with reasons**
- Level 0 Practice and Preview, Wardrobe, Stickers, Story, the Comic scene, rewards and the turn-1 Dot hint (stage 8, OVR-028). The 10 arenas (stage 9). The slider preview blip (audio, stage 10). Manifest screenshots and the service worker (stage 13). The Title seed-arc animation.

### Stage 6 · Bot AI (HARD) and the ant art — built and reviewed 2026-12-10
Branch `build/stage-06-bot-ai`. Built by three parallel subagents (error model and cap test; solver and turn planner; Battle integration) plus an ant art subagent, then a six-reviewer review of the whole codebase, three fix batches, a test-gap pass and a second, independent verification review.

**Built**
- **`src/ai/`:** `botParams.ts` (the DR-063 level curve, DR-066 think time, brain-fart chance), `error.ts` (DR-061 error draws, perceived wind, E_n bracketing, `afterShot` memory and rattled), `shotSim.ts` (headless shot on a world copy; Seed, Dewdrop and Roller run dry on the grid, Pollen and Grub on a scratch grid restored after each sim), `solver.ts` (DR-060: 15 angles × a power search, top 3 refined, 1,200 sims a turn, ≤ 250 a weapon; move-first walk; score with +20 enemy KO and −20 own-team KO, OVR-022), `bot.ts` (`startBotTurn`, `BotDriver` command script, `BotGrids`), `botMatch.ts` (headless bot-vs-bot runner, `shotOutcome`).
- **`src/game/`:** `botConfig.ts` (`?bot=N&boss=1`, OVR-020), `botPlayer.ts` (drives the bot team through `match.push`, so timer, budget, ammo and the command log apply; `thinkFor`, a 3 ms frame deadline), `botAim.ts` (DR-129 crosshair wobble and power bar). Battle and Hud draw the bot's aim and mirror it on the dial and slider at 55%.
- **Ant art (R-03):** 24 SVGs in `art/ants/` from `tools/draw-ants.ts` (side poses, hero poses, four faces, blue and amber with a badge); new tokens `ant-body`, `ant-shade`, `ant-mouth`, `ant-tongue`, `ant-sweat`. Review sheets: `ToUser/checklists/stage-06-ants.png`, `stage-06-ants-ingame.png`.
- **CI (OVR-025):** older runs on a branch are cancelled, docs-only pushes skip CI, e2e runs one job per viewport (about 6 min instead of 9), checkouts keep no credentials.
- **Logged:** OVR-020 (URL switch), OVR-021 (solve frames on a phone, re-measured), OVR-022 (own-team KO), OVR-023 (cap assert 9 to stage 8), OVR-024 (per-turn AI stream, frozen world), OVR-025 (CI).

**Whole-codebase review (6 read-only subagents) and fixes**
- **Architecture:** A-1 a bot match could not be resumed by replay (the bot drew from the hashed `ai` stream) and A-2 the plan depended on frame slicing: fixed by OVR-024, with tests that resume a bot-vs-bot match and compare plans at 12/48/96 sims a tick. A-3 one hurtbox source.
- **Logic:** L-1 the move-first walk ignored the dew line; L-2 walking into a pool or off a ledge skipped hazards (shared `walkTick`); L-3 a Pause cancel dropped the bot's walk; L-4 a knocked-out bot ant; L-7 a stopped Roller never popped on an ant; L-8 a rejected fire counted as a shot. All fixed with tests that fail on the old code. L-6 comment corrected (the +x side for a blast straight above is kept; DR-035 names none).
- **Performance:** P-1 bot frames reached 12–35 ms (now a 3 ms deadline); P-2 a 6.7 MB grid clone per turn (now reused, and grids carry no grid-sized work buffers); P-5 a failed atlas load started a match with no art (now the fatal screen).
- **Security:** no high or medium findings; `npm audit` clean. S-4 applied.
- **Maintainability:** M-2 art approval gate, M-4..M-8, M-10, M-13 fixed. M-1 (the small dial and slider ▲ ▼ promised in OVR-019 were never built) is D15 on the checklist.
- **Second review (2 fresh verifiers):** every fix re-checked against the code and the DR text, each reverted to see its test fail. All 12 verified; two test gaps (L-8, grid reuse after the terrain changes) closed with tests that fail under the mutation; two stale comments fixed.
- **Testing:** 13 gaps where a mutation left the suite green (T-1..T-13) now have tests that fail under that mutation. That pass found 3 more defects, fixed: a dropped input did not start the OVR-014 waiting timer; a pickup in a pit outlived a new drop on the same floor under the dew; `stateHash` ignored a buffered command's values.
- **Found by me:** batch 1 broke `npm run build` (an import without `.ts`); CI was red on 31b3510 and 44ec325 until e474700.

**Deferred, with reasons**
- P-3 (about 85 MB of short-lived garbage per bot turn from `stepShot`) and P-4 (terrain uploads whole chunks): sim and renderer refactors; measure on a real phone in stage 13 (R-02) first.
- A-4 (some HUD rects outside `hudLayout`), A-5 (`twoPlayer` imports `scenes/devArena`; it goes with the stand-in arena in stage 9), A-6 (Hud rebuilt on every resize), M-9 (dead code), M-11, M-12, L-5 (puddle water on a non-water bottom, latent until stage 8 levels), L-9, S-1..S-3, S-5..S-8, T-11.
- **Before stage 8 (tick-dependent winds):** a late solve fires in a later tick's wind than it simulated (OVR-021, known limit).
- Suspected, very low: a Pause `cancel` while the bot's fire still waits in the buffer (ant not yet settled) drops that fire and the bot loses its turn; the planned rest and settle times make the window almost empty.
- DR-048 says a pickup is collected "by walking onto it"; the code lets any grounded ant touching it collect it (a knocked-back ant too). PROGRESS and the tests follow the code.

**Tests (final numbers in the stage close below)**

### Owner's phone test of stage 5b — 2026-11-24
Pass: T01–T08, T10–T12, T15; not tried: T09, T13, T14; no problems. The owner closed stage 5 ("go to the next step") and asked to keep the test protocol growing. Feel notes (jagged handling, power hard to judge) wait for the final UI: `ToUser/TODO.md` R-07. Tag `m1-hotseat` at deb38a0 is for the owner to push (R-08).

### Stage 5b · Fixes from the M1 playtest — done 2026-11-24 (merged and deployed at deb38a0)
Branch `build/stage-05b-playtest`. The owner's checklist choices (D01–D12, read from the page's `answers` store) are archived in `ToUser/archive/ANSWERED.md`. Logged: OVR-013 (D01 full screen and the wide canvas), OVR-014 (D04 no gate by default, the timer waits for the first input), OVR-015 (D05 "Hit own team", off), OVR-016 (D06 a ceiling for ants), OVR-017 (D09 one aim per ant), OVR-018 (D03, D07, D08, D10, D11).

**Built so far**
- **OVR-011:** a swimmer with no dry ground within 200 px goes to the nearest dry ground anywhere (`dryStandingPoint` takes a reach); with none at all it is knocked out.
- **OVR-012:** the warning round is `dewFromRound − 3` unless a config names it (`matchRules` in `src/sim/match.ts`; `SD_WARN_BEFORE`).
- **OVR-014:** `TurnRules.timerOnInput`. In Move/Aim the timer waits until a walk, face, hop, flip or fire, or a `ready`; the Hud sends `ready` on an aim change, a weapon pick or a tap on the active ant (once per tick). `TwoPlayerSetup.passPhone` (default off) brings the gate back; dev switch `?pass=1`.
- **OVR-015:** `World.friendlyFire`; `applyBlast` skips the shooter's team when it is false. `TwoPlayerSetup.hitOwnTeam` (default off); dev switch `?ff=1`. The campaign keeps DR-035.
- **OVR-016:** a rising ant stops when its head probe would pass y 0 (`airTick`).
- **OVR-017:** `AimMemory` is keyed by ant only.
- **OVR-018:** only the active ant's tag (plus knock-out tags); a tap on another ant toggles its tag until TurnEnd (a tap moves less than the 20 px sling dead zone). Hop and Flip icons (`art/ui/icon-hop.svg`, `icon-flip.svg`) and a one-line hint on the first press of each in a match. The move bar sits under the active ant's feet, only while it walks, is in the air, or runs for cover. A wind change pops the gauge (the notice pop: 0.9 → 1, 180 ms) and queues "Wind +N" (info toast). The first dew rise queues a banner.
- **OVR-013 (part):** the first tap on a touch screen asks for full screen and a landscape lock (`src/main.ts`; never under automation, not on desktop, where F still toggles).
- **Q-14 A:** Restart dialog "Restart?" / "Start this match again from the first turn?". **Q-15 B:** the Pause caption "Jungle Home · Round R".
- **Checklist page:** Part 1b (L01) shows two layout mockups for D01 A and D02 A; Part 2 test steps updated for the new rules (T15 added). Published to the same artifact.

**Tests:** `npm test` 323 (new: OVR-011 far swim and no ground, OVR-012 boss warning, OVR-014 waiting timer, a walk starts it, replay, OVR-015 own team off and on, OVR-016 ceiling, the side walls, OVR-017). e2e: the gate tests run with `?pass=1`; a new test checks the default (no gate, the timer waits, one tag, a tap opens another ant's tag, a tap on the active ant starts the timer).

**Review (a subagent read the diff against OVR-011 to OVR-018):** 2 bugs, both fixed: a walk held through TurnStart walked the ant without starting the waiting timer (now the TurnStart → Move/Aim step starts it; unit test), and the new e2e test tapped an ant that can be off screen at zoom 1.15 (it now taps a team mate, waits out the coin pop and polls). Also: the wind notice now fires only for a change at TurnStart (an Oscillate wind would have spammed it).

**Layout A (OVR-019, owner's pick L01 A) and the wide canvas (OVR-013)**
- `screenSize.w` (module state in `src/ui/layout.ts`) is W; `LayoutService` recomputes it on every resize and `main.ts` calls `game.scale.setGameSize`. The Battle camera's viewport is the middle 960·S strip (`applyLogicalCamera`), so the world, its zoom and its clamping did not change. The Hud camera spans 0..W (`applyScreenCamera 'screen'`); Pause and UiLab are centred (`'centred'`: x 0..960 in the middle, the scrim covers W). `worldToScreen` uses W/2 as the screen centre.
- `hudLayout(m, hand, mode, s, W)`: layout A rects (see OVR-019); `isWide` decides where the power slider goes. The weapon button is a `WeaponSlot` with id `weapon`; tray slots open with `setOpen` (a closed slot's zone takes no input).
- Tests: `hud-layout` runs W 960, 1080, 1136, 1170 and 1260 × both hands × 4 margin sets × 5 modes (UI.md §6 check 3 plus the pop-up tray), plus the exact rects at 960 and 1170. e2e: `cssPoint` works in W (and centred scenes), the touch turn opens the tray and picks Dewdrop.
- Review shots (scratch, not committed): 844x390 (W 1168, wide) and 667x375 (W 960) with the tray open.
- The owner's L01 comment: the wind is a small readout under the plate (drifting chevrons, the number, "No wind"), `WindChip`.
- **Review (a subagent):** 3 bugs, all fixed: the open tray covered the dial and Phaser gave the dial zone the tap (the tray now right-aligns with the weapon button; a test checks it covers no control); the weapon button refused taps when its weapon was used up; edge indicators still clamped to x 24..936. Also: ConfirmModal's scrim covers the side strips, tags stay over the world strip, a tap outside the strip opens no tag, two e2e taps convert in Pause's centred frame.


### Owner answers after the M1 playtest — 2026-11-17
Moved to `ToUser/archive/ANSWERED.md`. Approved: Q-14 A (Restart dialog text), Q-15 B ("Jungle Home · Round R"), Q-16 A (OVR-009 stand-in arena until stage 9), Q-04 (OVR-011: nearest dry ground, else knock-out), Q-06 A (no change), Q-07 B (OVR-012: warning 3 rounds before the dew), R-03 (draw the ants before stage 7, when the owner writes "draw ant"). R-04 playtest: the screen is too small and busy, tags hide the active ant, the gate every turn is tiring, a friendly-fire option, ants leaving the map, Flip and the move bar unclear, a weapon change should keep the aim, wind and dew unexplained, and a request for an HTML checklist and a test plan per stage. These became the stage 5b list D01–D12 and the test plan T01–T14 on the checklist page (source `ToUser/checklists/stage-05b.html`, published as an artifact with a `db` store the builder reads). The owner said stage 5 is not done until this passes, so `m1-hotseat` is not pushed and stage 6 waits.

### Stage 5 · Battle HUD and input → M1 hot-seat slice — built 2026-11-17 (reopened for 5b)
Branch `build/stage-05-hud`. Two people can play a full match on one phone: gate, aim, fire, retreat, handover, Pause, and a match end with Rematch.

**Built**
- **OVR-005:** `tools/bake-fonts.ts` draws "∞" for the F64 bake (`SYNTH_GLYPHS`): a lemniscate stroked at Lilita's "l" width, "x" height, on the minus axis, plus the same stroke layer. `KNOWN_MISSING` is empty. F64 now has 22 glyphs (with "!", OVR-010).
- **OVR-007:** `DESPAWN_MAX_Y = 740` in the shared despawn check (`src/sim/physics.ts`).
- **`src/hud/layout.ts`:** one pure `hudLayout(margins, handed, mode, S)` returns every UI.md §4.5 rect (J33, J38, J46 applied): anchored sides move by M − 16, the bottom mirrors for left hands with the walk pair swapped, the tray is a 3x2 grid (4–6) or an 88-tall row (1–3), the FIRE visual sits in its 120 hit, and the clear zone moves with the margins.
- **`src/input/`:** `keys.ts` (the DR-121 map, J53; Ctrl/Alt/Meta left to the browser), `aim.ts` (aim memory per ant and weapon with the 45° / 60% default, the stepper `Repeater`, dial, slider and slingshot maths). The DR-015 buffers stay in the sim ring (stage 3); input only makes commands.
- **`src/hud/`:** `controls.ts` (HoldButton for steppers, walk, Hop and Flip; FIRE with ready / queued / rejected / disabled; Dial; PowerSlider; WeaponSlot), `readouts.ts` (TeamPill, TurnPlate with the timer disc and the retreat 3-2-1, WindGauge, EffectsRow, MoveBar, AntTag, DamagePop, EdgeIndicator, NoticeView, GateButton, TeamFrame, DotBubble, AntPop), `notices.ts` (DR-131 queue), `link.ts` (what Battle shares).
- **`src/scenes/Hud.ts`:** its own camera at zoom S above Battle, so HUD rects never zoom. It reads sim state and pushes commands only. Pointers are tracked one by one. World drags: within 56 px of the active ant a slingshot, else a pan. Keys on `window`. Rebuilds on a Layout resize.
- **`src/scenes/Pause.ts`:** DR-171 panel (n = 4), Resume (default focus), Restart (destructive confirm, a new match seed), Settings and Quit to map (disabled until stage 7), footer "Match saved" / "Saving is off". It freezes Battle and Hud (sim, timer, camera, tweens). Resume: scrim out 150 ms, then a 600 ms real-time ready delay, then a logged `cancel` (buffers clear). Auto-pause on hidden tab, blur, portrait and browser back (Nav layer).
- **`src/game/twoPlayer.ts`:** `versusMatch(setup, seed)`: gate on, coin flip, 30/60 s timer, 2P ammo, Jungle Home wind, on the OVR-009 stand-in arena. Battle runs it by default (`?static=1` keeps the stage 4 dev arena with no HUD), draws the DR-129 aim preview in the world, and writes the versus slot at every TurnEnd.
- **Strings:** `hud.*` (DR-122, DR-127, DR-131, DR-145, DR-183), `weapon.*` (PLAN §4), `pause.round`.
- **Tokens:** `move-fill` (leaf-600, DR-123) and `heal` (leaf-200, DR-128) became semantic colours; no new values.

**Tests**
- `npm test`: 20 files, 315 tests. New: `hud-layout` (UI.md §6 check 3: both hands × margins 16, 24 and two mixed sets × 5 tray modes; every hit ≥ 64, gaps ≥ 8, FIRE ≥ 32, inside the safe rect, nothing in the clear zone; the §4.5 numbers; the mirror; 0.5 px snap), `input` (key map, aim memory, stepper timing, dial, slider, slingshot, notice queue, the versus match, the mirrored arena with no spawn in a hit rect (J50), the gate timing, DR-015 fire buffering in the air and the "late" drop), plus OVR-005 and OVR-007 cases.
- `npm run e2e`: 58 checks pass at the 3 viewports (stage 4's 33 plus 25 new; 2 skipped by design: the 667x375 shot runs on that phone only). A full turn by touch (desktop: mouse) through gate, stepper, tray, slingshot, FIRE and handover; a full turn by keyboard (Space, W, =, Tab, E, Q, 1, Space); the 667x375 readability shot; DR-015 fire buffering through the real key path (taken on landing within 12 ticks; too early is dropped as "late"); the live HUD rects in both hands; Pause freezes the tick and the timer, and Resume waits ≥ 600 ms and logs `cancel`; the gate is locked when it first shows; a resize mid-turn rebuilds the HUD with the same turn, plate and aim.
- **Review (a subagent read the whole diff against the DRs and the Phaser source):** 8 findings, all fixed: per-run Hud state now resets on restart (rematch kept `ended`, a stale plate, a stuck walk); losing focus during Resume's ready delay lands on Pause again; Pause releases drags and pointer tracks; the gate's 400 ms lockout counts from its first show (the coin pop hid it before); a hidden Pressable's zone takes no input (find-my-ant); a resize while paused rebuilds on resume, so the HUD stays frozen. No finding touched sim determinism.
- **CI:** green on the stage branch: run 31 (commit 0a1c093) passed `test` and `e2e` at the 3 viewports. Run 29 had failed: on CI's slow phone emulation the sim runs several times slower than real time, so the 40 s handover wait timed out. The tests now fast-forward the sim through the Battle hook (the match itself is unchanged). `main` then runs `build` and `deploy` for the tag `m1-hotseat`.

**Screenshots:** `docs/stage5/stage5-readability-phone-667x375.png` (who is up, the wind and the aim, pillar 2), `stage5-left-handed-*.png`, `stage5-pause-*.png`, `stage5-touch-handover-*.png`.

**Implementation choices inside the DRs** (no new numbers)
- Ant tags are drawn with Graphics, so DR-128's 3 px outline is exact (the r8 slice has 4). This closes the stage 4 open item.
- Shift is also the "+" modifier, so Shift hops on its release when no other key came while it was down. Z hops at once.
- Space and Enter pass the 2P gate (DR-183); the FIRE button never does (the gate's hit area is its button).
- Held keys W/S and the power keys use the DR-121 stepper repeat (DR-121 is the full key map, J53).
- Stepper repeats and the Pause ready delay run on real time (`performance.now`, `setTimeout`). The scene clock slows on slow frames, which made the delay 3 s in CI.
- A control reads the sim at press time, so a tap in the very frame a turn opens is not lost.
- The slingshot pull is measured from where the drag started; the band is drawn from the ant.
- DR-171's "y + 30" and "y + 66" are read as the centres of the title and caption lines.
- The two-player Pause caption is "Round R" (no level number; Q-15).
- Damage numbers use the F64 numeral bake scaled to 40 and 56.
- The Dot bubble is built but shows no tip yet: the docs give no two-player tip text (Level 0 tips come in stage 8).
- Until Results (stage 7), the match end shows DR-145's "{name} win!" / "Draw!" in the notice slot with a Rematch button at the gate rect.
- Find-my-ant compares the camera with where it can actually centre (the view is clamped to the world).

**Overrides logged:** OVR-005 and OVR-007 applied. OVR-009 (Tier G: the stand-in arena, until stage 9; `ToUser` Q-16). OVR-010 (Tier T: "!" in the F64 bake).

**Not done here on purpose:** double-tap to recentre (no timing in the docs, Q-17), bot aim visuals (stage 6), Settings and Quit (stage 7), Results (stage 7), Level 0 tips and the Next button (stage 8), boss plate and telegraphs (stage 9), the Jungle Home palette (proposed with the biome kit, stage 8).

### Owner answers after stage 4 — 2026-11-17
Read from `ToUser/TODO.md` and moved to `ToUser/archive/ANSWERED.md`. Approved: OVR-005 (draw "∞", stage 5), OVR-007 (shots below y 740 are removed, stage 5), OVR-008 (drop rules: two-player alternates Honey Drop and Seed Bundle every 3rd round with x from the match seed, stage 7; boss drop spots per fight, stage 9). Confirmed as built: DR-172 dialog timing (Q-12), labels may shrink to 22 px (Q-13). Credit: "Made by BlurryRainbow" (Q-10, stage 7). Biome palettes: the builder proposes, the owner approves from a screenshot (Q-11). Still open: Q-01 to Q-04, Q-06, Q-07 (before stage 8/9), R-02 phone ms, R-03 ant art. The owner asked for **a full code review of everything before the boss fights (before stage 9)**.

### Stage 4 · Render, assets, UI foundation — done 2026-11-17
Branch `build/stage-04-render`. The Battle scene draws a live match with placeholder art, and the token and asset pipelines exist.

**Built**
- **Tokens (`tools/gen-theme.ts`):** `theme.ts` now also exports `tokens`: spacing, radius, outline, shadow, type, touch, layout, shape, motion, focus and every component token, with `{ref}`s resolved (scales by field name, colours to their semantic name).
- **Asset manifest (`src/assets/manifest.ts`, DR-195):** the only place for frame names, atlas and font paths, origins, `trinketAnchor` and the ant hurtbox. Keys such as `ant.side.blue.idle`, `ui.icon.back`, `weapon.icon.seed`, `projectile.dewdrop`. `placeholders()` lists every placeholder for the stage 13 release gate.
- **UI art (`art/ui/*.svg`, 57 files):** 36 icons (32 viewbox, `currentColor`), the r24 / r16 / r8 nine-slice sets (outline, fill, band), the two team badges and the boss segment, the acorns and twinkle dot, wind chevron, ghost chevron and hub, aim dot and ring. Only `#fff` and `var(--token)` appear in them.
- **Placeholders (`art/placeholder/*.svg`):** flat token shapes for the 6 weapons (40 and 120) and the 2 pickups. The ants use the concept cut-outs.
- **`tools/build-ui.ts`:** substitutes tokens, embeds the PNG placeholders, lays every page out as one SVG and rasterises it once with resvg at 2x into a Phaser multiatlas. Shared atlas today: **1 page (1024x1140), 79 frames, UI art 0.34 MP of the 2 MP budget**.
- **`tools/bake-fonts.ts`:** opentype.js glyph paths → one SVG sheet → resvg. BMFont XML with GPOS kerning, plus a stroke sheet with the same layout for F64 and F128. Charsets from theme.json; F56/F80 add every character of `src/i18n/en.json`. F56 97 glyphs, F64 20, F80 97, F128 41; about 1.8 MP in all (DR-081 estimated 1.7).
- **`src/i18n/`:** `en.json` holds only copy that the docs give (Pause, save prompts, modal Cancel and so on), and `t()` fills `{placeholders}`.
- **`src/ui/`:** `layout.ts` (DR-085 margins, safe rect, 9 anchors, the M − 16 shift, mirror, snap, `LayoutService` with the `env()` probe), `focus.ts` (DR-086 registry, nearest-in-direction with 2 × cross distance, Tab order, press on keydown / act on keyup, trapping scopes), `nav.ts` (DR-090 layers first, then the scene rule, history depth with re-push), `fitText.ts` (DR-087 shrink → wrap → ellipsis, strict in dev), `motion.ts` (DR-084 reduced-motion caps), `text.ts` (bitmap labels with the stroke layer, Nunito at resolution S), `components.ts` (JellyBox, Panel, Button, IconButton, FocusRing, `bindFocusKeys`), `ConfirmModal.ts` (DR-172) and `assets.ts` (loader).
- **`src/render/`:** `terrainPixels.ts` (fill bake with the 10 px band, 2-pass radius-2 box blur, ink LUT, composite), `terrainView.ts` (12 chunk canvases, only touched chunks re-upload), `camera.ts` (DR-046 with J7 and J49), `loop.ts` (fixed step), `sprites.ts` (ants, projectiles and pickups by manifest key, interpolated), `juice.ts` (landing squash).
- **Scenes:** `Battle` (fixed-step loop on a `Match`, reads state only, `?static=1`, `?mem`) on a dev arena (`src/scenes/devArena.ts`: every material once, built with the sim trig table). `UiLab` (`?scene=uilab`) is a dev gallery of the UI foundation. The stage 0 spike is deleted.

**Tests**
- `npm test`: 18 files, 256 tests. New: `contrast` (UI.md §6 check 1), `no-literals` (check 2, also scans the SVG art), `manifest` (key test, ≤ 3 resident pages, UI area, page bounds, a real rasterise, the font bake), `ui-foundation` (Layout, Focus, Nav, fitText, motion), `render` (band, outline width, crater rim, no edge ink, chunks, camera rules, fixed step).
- `npm run e2e`: 33 checks at 844x390, 667x375 and 1280x720 (11 tests × 3). Battle: boot, the static screenshot, 12 chunks, **resident atlas pages 1 (limit 3)**, texture memory under 96 MB, a Seed shot through `match.push` leaves a clear crater with an ink rim and redraws at most 4 chunks, no seams at S=1 and S=2 over 5 camera poses, the `?mem` line. UI: taps act on release, a drag 16 px out cancels, disabled never acts, keyboard ring and Tab/arrows/Enter, the modal's safe default, focus trap, Esc and B, the destructive scrim rule.
- **CI:** green on the stage branch (run 22, commit 96b3777: `test` and `e2e` passed; `build`/`deploy` skipped off `main` by design). `main` run 24 (commit b2c8c23) passed `test`, `e2e`, `build` and `deploy`.

**Screenshots:** `docs/stage4/battle-*.png` (static battle at the 3 viewports), `uilab-*.png`, `uilab-modal-*.png`.

**Measured**
- Terrain refresh for one Seed crater (desktop Chromium, CPU WebGL): 0.4–0.5 ms, once 9.6 ms on the first blast of a page (JIT warm-up). Phone numbers are still unknown (DR-024 budget: median 3 ms, p95 6 ms).
- Outline: 4–6 px of solid ink across a straight edge, centred on it (DR-024: "about 4.5 px").

**Implementation choices inside the DRs** (no new numbers)
- Ink LUT: full ink for |S − 0.5| ≤ 0.30, fading to none at 0.40.
- Water does not start a surface band: only air does. Ground under a pool keeps its plain fill. (A first version banded it; the seam test found it.)
- Menu keys listen on `window`, not on Phaser's key queue. The queue is read once per game step (too late for `preventDefault` on Tab), and it gave one key event to a listener twice when two keys landed in one frame (2 runs in 5).
- Generated atlas pages and font sheets are not committed. `npm run assets` makes them (part of `dev` and `build`).
- All nine-slice sets have a 4 px outline. The r16 and r8 sets have a 6 px band, r24 an 8 px band.
- KO ants are hidden for now. The stretcher animation is a later stage.
- The dew is a flat `info` rectangle from `turns.dewY` down.

**Overrides logged:** OVR-005 (Tier G, **proposed**: draw the missing "∞" glyph; see `ToUser/TODO.md` Q-08). OVR-006 (Tier T: resvg 2.6.2, opentype.js 2.0.0, the `.woff` bake sources).

**Not done here on purpose:** the HUD, input and Pause (stage 5), Boot/Preload/Title and the HTML Settings (stage 7), the `en-XA` pseudo-locale (stage 7), level data and biome palettes (stage 8), the rest of the juice pass (stage 11), final art (stage 12).

### Stage 3 · Turn flow, match, replay, saves — done 2026-11-17
Branch `build/stage-03-turn-flow`. A full match now runs headless from seed to win.

**Built**
- **`src/sim/commands.ts`:** the command types, a 4-slot ring and the DR-015 buffers (FIRE 12 ticks, jump 9 ticks, counted in sim ticks). Commands are `fire`, `walk` (held), `face`, `hop`, `flip`, `ready` (the one "tap") and `cancel`. They always address the ant whose turn it is. Angles are whole tenths of a degree from −20° to 90°, power is whole per-mille (J9).
- **`src/sim/turn.ts`:** the turn state machine. TurnStart (900 ms, or 600 ms and skippable through L10) → Move/Aim (30 s timer, 60 s relaxed, or none) → Fire (18-tick input lock, then the shot spawns) → Resolve (3 s retreat window, settle rule, 12 s cap) → TurnEnd (700–1800 ms) → next TurnStart or MatchEnd. Also here: team alternation and ant rotation, the two-player tap gate, sudden death, pickup drops, the win, draw and round-cap rules, and the wind roll at each turn change.
- **`src/sim/match.ts`:** now owns the turn machine. `push()` logs a command and `step()` runs one tick. `stateHash()` covers everything that is sim state, the turn machine included.
- **`src/sim/replay.ts`:** `runLog()` re-simulates a match from its input log, in slices if wanted.
- **`src/save/`:** `schema.ts` (`ants.save.v1` with the J48 goal bits, `losses`, `settings.twoPlayer` and `wardrobe`, plus `normalise`, acorn and unlock helpers), `store.ts` (try/catch storage, in-memory fallback, `migrate()` chain, corrupt blob moved to `ants.save.bak`), `matchSlot.ts` (`ants.match.v1`, resume by replay).

**Tests:** `npm test` runs 13 files and 186 tests (was 10 and 125).
- `turn.test.ts` (38): phase order on exact ticks, team and ant rotation, the timer (skip at 0, 60 s, none), buffers, the fire lock, the retreat window, the settle rule, the 12 s cap, sudden death, win, draw and round cap, the gate, lost turns and drops.
- `replay.test.ts` (7): three seeded matches of 9,000 ticks with random inputs, on an arena with every material, water, three wind fields and drops. The replay matches the live match's state hash at every 25-tick checkpoint, and its events and log. Also resume mid-match, and proof that one changed command changes the hash.
- `save.test.ts` (14): round trip, 7 kinds of corrupt blob moved to `.bak`, bad values falling back to defaults, blocked storage, the migrate chain, goal bits and acorns, and the match slot (resume, build mismatch, tampered log).
- **CI:** green on the stage branch. Run 18 (commit 75f8447, the stage 1–2 review fixes) and run 19 (commit 8a0df19, stage 3) both passed `test` and `e2e`; `build` and `deploy` are skipped off `main` by design. `npm run e2e` still passes 26 checks with 1 skipped.

**Measured** (facts, no overrides)
- A plain Seed turn: FIRE taken on tick 55, shot out on tick 72, TurnEnd on tick 252, next ant's Move/Aim on tick 348. That is 4.9 s from FIRE to the rival's turn, of which 3 s is the retreat window.
- A timed-out turn with everything at rest goes straight to TurnEnd: 42 ticks later the next TurnStart begins.
- With the default rules and nobody shooting, the dew takes both teams at the end of round 25 on a flat map (ants at y 400): a draw.
- Replay speed in node: a 9,000-tick match (2.5 minutes of play, 27 shots) re-simulated in 36 ms. Not measured on a phone yet; DR-047's target is 3 s for a whole match.

**Implementation choices inside the DRs** (no new numbers)
- **TurnEnd length.** PLAN §3 gives a 700–1800 ms range and the parts (knock-out 1200, dew 800, drop 700). The build uses: the knock-out beat runs alongside the others, dew then drop run one after the other, and the total is kept within 700–1800 ms.
- **Timeout while something moves.** At 0 the turn is skipped (DR-043). If an ant is still in the air, the machine waits for the settle rule first, with no retreat window.
- **Fire.** Ammo is spent when FIRE is taken. The shot spawns after the 18-tick lock. The ant cannot walk during the lock.
- **Lost turn.** An ant that swam back "loses its next turn" (DR-026). The build plays its TurnStart and then goes to TurnEnd, so the team gives up that turn. It still counts toward par.
- **Dew.** It rises 24 px at the TurnEnd that closes a round, when the next round is 21 or later (30 on bosses). It rises from the world bottom, or from the water line on water levels (J20). An ant whose feet are under the line is knocked out, at TurnEnd and during play. Pickups under it are lost. It does not change terrain or stop projectiles.
- **Dew warning.** The event fires at the TurnEnd before round 18.
- **Round cap.** Judged at the TurnEnd that closes round 40: more total HP wins, equal HP is a draw.
- **Coin flip.** Two-player's first team is the first draw on the `wind` stream ("the match seed", DR-182).
- **Gate.** A tap counts once the 500 ms pan and the 400 ms lockout have passed (DR-183).
- **Drops.** A drop is `{round, kind, x}`. It lands at the TurnEnd that closes that round, on the first solid cell from the top of the world, and rests at hurtbox height (22 px up) so a walking ant touches it. Over a void, water or the dew it is lost.
- **Force settle.** At the 12 s cap, live projectiles fizzle, ants stop, and an ant in the air is put on the ground straight below with no fall damage. With nothing below, the void or water rule applies.
- **`cancel` command.** Pause must clear input buffers on resume (DR-171). That has to be a logged command, or a replay would keep inputs the live match dropped.
- **Saves.** Goal bits add up across clears and are never taken away. Only the Music and SFX defaults are documented (70 and 80); the other settings start as off, Auto, Normal, tips on. A blob from a *newer* save version is treated like a corrupt one (kept in `.bak`).

**Review of stages 1 and 2** (asked for by the user; the whole of `src/sim` was read again)
- **Fixed: the Dewdrop bounced straight back at the thrower.** The surface normal was read from a 9x9 window centred on the projectile. The Dewdrop's ring is 8 px out, so the window never reached the ground and the code fell back to "reverse the velocity". Every bounce went back along the flight path. The normal is now read at the ring point that touched (`contactNormal`). On flat ground it is exactly (0, −1) for both ring sizes, and the Dewdrop bounces forward with ×0.85 along the ground and ×0.55 up, as DR-034 says. Two new tests cover it. The old tests missed it because they only counted bounces.
- **Fixed: the random generator was sfc32 with its counter off by one.** It added the counter after incrementing it. It now adds first, as published. Same quality, but now an outside sfc32 gives the same numbers, which the stage 6 bot refit needs. The known-answer test vector changed. No save or replay existed yet.
- **Checked and left alone:** terrain erase, fill and fragment cleanup; the RLE mask; projectile stepping and despawn; the wind fields; damage, knockback and fall damage; walking, hops, slides, water and void; all six weapons in a 30-shot sanity matrix (each weapon at five angle and power pairs). Nothing else was wrong.

**Overrides logged:** OVR-004 (Tier T: the match save also stores its tick, a state hash, and one slot per mode). No Tier G.

**Not done here on purpose:** wiring saves to `localStorage` and the build id (stages 4 and 7), the HUD and input layer (stage 5), bot turns (stage 6), Level 0's special rules (stage 8), the boss telegraph card in TurnEnd (stage 9).

### Stage 2 · Weapons, damage, movement — done 2026-11-17
Branch `build/stage-02-weapons`. All of it is plain TS in `src/sim`. No Phaser, and ban-scan is clean.
- **`weapons/`:** one file per weapon (`seed`, `dewdrop`, `pollen` with its puffs, `grub`, `roller`, `plop`), plus `fly.ts` (the shared ballistic tick, despawn and 480-tick cap) and `index.ts`. `index.ts` holds the `WEAPONS` table, `fire()`, `stepShot()`, the per-ant 60-cap ledger, and how blasts are applied (crater or fill, damage, knockback, pickups popped). The weapon numbers are the PLAN §5 table.
- **`damage.ts`:**
  - Falloff `max(0, dist(blast, capsule segment) − 16)` per J1, linear down to 25 %.
  - A direct hit is ×1.2. The cap is 60 per ant per shot. Self-damage is ×0.5 and never lethal, and friendly fire is on.
  - Knockback is `min(600, 8·dmg)` at 25° or more upward. Fall damage follows DR-026.
- **`movement.ts`:**
  - Walking: 80 px/s, a 160 px budget, step-up 8, the 45° limit and the 30°→45° slow-down.
  - Hop and back-flip use their budget costs. Flight has 2 px steps and terminal speed 700, and lands on 3 foot probes.
  - Also here: the one BOUNCY rebound at e 0.6, slides over 60° (over 10° on SLICK), SLICK deceleration 90, the embed push-up of at most 24 px, the side walls at 24/936, void KO below y 580, and the water swim-back after 6 ticks with `skipNextTurn`.
- **`pickups.ts`:** Honey Drop (+25 HP, capped at 100) and Seed Bundle (+2 Dewdrop, +1 Pollen). Both are collected by an ant on the ground touching them, and a blast pops them.
- **`angle.ts`:** asin by searching the trig table, plus slope and vector rotation. This replaces `atan2`, which the sim may not use.
- **`physics.ts`:** a `water` step result. **`match.ts`:** now holds ants, team ammo (two-player defaults) and `fire`/`walk`/`hop`/`flip` commands. The turn FSM is still stage 3.

**Tests:** `npm test` runs 10 files and 125 tests. The new files are `damage` (falloff, ×1.2, cap, self, knockback, fall), `weapons` (table, DR-009 sanity numbers, behaviour, pickups, replay stability for all 6 weapons) and `movement`. `npm run e2e` still passes 26 checks with 1 skipped. **CI:** green on the stage branch (run 13, commit 6710558: `test` and `e2e` passed; `build`/`deploy` skipped off `main` by design).

**Measured against DR-009** (facts, no overrides):
- Full-power 45° ranges: Grub, Roller and Plop land within 1.2 % of 864 / 624 / 700 px, and Seed and Dewdrop within 1.2 % of 1143 / 780. They come out about one tick short, as in stage 1.
- The Grub tunnel is 150 px (±4) after 60 ticks. ROCK pops it on the surface. On a 40 px wall it pops as its r 11 dig circle opens the far face.
- The Roller from 158 px/s on SOIL rolls 130 px (±4) and pops at tick 151 (the fuse). On SLICK it slides **≈ 376 px** before the fuse, not DR-009's "about 490". 490 px matches a 200 px/s start, so DR-009's figure looks like a hand-calculation slip. The code follows the formula.
- Roller: a 20° downhill speeds the ball up. It bounces once off a 20 px wall at half speed, and it climbs an 8 px step.
- Mound Plop: water inside the 34 px fill becomes SOIL, nothing within 18 px of an ant's hurtbox is filled, and nothing is erased.

**Implementation choices inside the DRs** (no new numbers):
- A shot spawns at the shooter's hurtbox centre and ignores the shooter until it has left the capsule. No DR gives a muzzle point.
- The DRs give ring radii only for Seed, Pollen and Dewdrop, so Grub, Roller and Plop use the small ring (4 px).
- Dewdrop uses its own restitution 0.55 and keeps 0.85 of its tangential speed (DR-034, PLAN §5), not the material e. A water skip (e 0.5) does not count toward its 3 bounces.
- Roller: a rise of more than 8 px is a wall and a drop of more than 8 px is a ledge. After a fall it lands again with the same `min(200, 0.35 × speed)` rule. Its slope comes from 7 integer height samples 1 px apart.
- The Grub's hit is direct only in flight (DR-009 says "in flight"). Pollen bursting on an ant uses the capsule normal.
- Knockback: each blast sets the ant's velocity, so the latest blast wins.
- Halving fall damage on SOFT rounds like DR-035 (`Math.round`).
- Walk slow-down applies uphill only. Foot contacts are searched 44 px up and down (the head-probe height).
- Swim-back scans x, x+1, x−1, … out to 200 px. If no dry ground is found, the ant is knocked out (see the open questions).

**Overrides logged:** none. Four Tier G questions are under "Open items" and nothing was changed for them.

### Stage 1 · Sim core — done 2026-11-17
Branch `build/stage-01-sim-core`. Everything is plain TypeScript under `src/sim`. It imports nothing from Phaser and runs in node.
- **`rng.ts`:** sfc32 seeded by cyrb128(`"{matchSeed}:{levelId}:{purpose}"`). Five streams: `terrain`, `wind`, `spread`, `ai`, `cosmetic`. Each has `getState`/`setState` for replays. A known-answer vector is locked in the test, so changing the algorithm breaks it on purpose.
- **`trig.ts`:** generated by `node tools/gen-trig.ts`. It holds a literal 901-entry sine table (0° to 90° in 0.1° steps) plus `sinDeci`/`cosDeci` for integer tenths of a degree (J9). Biome skips this file so the committed text stays byte-exact.
- **`terrain.ts`:**
  - `TerrainGrid` holds the 8 materials with the DR-022 crater × / e / mu tables.
  - `erase` works per cell by material (ROCK is never erased, WATER is untouched). `fill` follows J25 and takes a keep-out callback.
  - Each erase or fill pushes one dirty rect (`drainDirty`). `hash()` gives an FNV-1a hash of the cells.
  - `encodeRle`/`decodeRle` read and write the DR-025 mask format: (material byte, LEB128 run).
- **`physics.ts`:**
  - Semi-implicit Euler at 60 Hz, g 600. Launch speed is `wMul·(100+620·p)` with power in per-mille and the angle in 0.1°.
  - Speed is capped at 1500 px/s, and moves are cut into steps of 2 px or less.
  - Each step tests the centre plus a 4-point ring and the ant capsule (DR-027).
  - Also here: the 9x9 surface normal, the DR-023 bounce, the DR-026 despawn bounds and the 480-tick flight cap. `simulateFlight` is the shared flight loop for tests, the aim preview and the bot.
- **`wind.ts`:** `WindField` with `LevelWind` (rolled one turn ahead on the `wind` stream), `ColumnWind` (smoothstep, active 1 turn in N), `OscillateWind` (trig table, quantised to 1/64), `CompositeWind` (clamps x to ±5 levels) and `CALM`.
- **`match.ts`:** a skeleton with the tick, the 5 streams, a command log stamped with ticks, live projectiles, impact events and `stateHash()`. Weapons, ants and the turn FSM come in stages 2 and 3.

**Tests:** `npm test` runs 7 files and 66 tests. The new ones are `rng`, `ban-scan`, `trig`, `terrain` and `physics`, and the physics file includes the match-skeleton determinism check. The scanner lives in `tools/ban-scan.ts`. It strips comments and strings, then bans `Math.random`, `Date`, `performance`, the inexact `Math` functions, `**`, comparator-less sort and Phaser imports. It allows `new Set`/`new Map` only with a `det-ok:` comment. `npm run e2e` still passes 26 checks with 1 skipped. **CI:** green on the stage branch (run 9, commit 9af10f2: `test` and `e2e` passed; `build`/`deploy` skipped off `main` by design). The `main` run after the merge deploys.

**Measured numbers** (these are facts, not overrides; the DR text quotes closed-form values):
- Full power at 45° with wMul 1 lands at **855.5 px after 101 ticks (1.68 s)**, against 864 px / 1.70 s in the closed form. Semi-implicit Euler at 60 Hz loses about one tick. DR-030 sets that integrator, so nothing was changed. The test allows 1.2 %.
- 50 % lands at 275.3 px (closed form 280). 70 % lands at 468.9 px (closed form 475).
- A 500 px Seed shot (power 612‰) drifts **62.5 px at wind 5 and 12.5 px at wind 1**, which matches DR-031.
- No tunnelling: 832 shots at 1500 px/s at a 6 px wall, covering sub-pixel offsets and angles from −30° to +30°, all stop before the wall.

**Implementation choices inside the DRs** (no number or rule was added):
- Fragment cleanup flood-fills, with 4-neighbour connectivity, only from solid cells next to cells *this* erase removed. So an authored small piece the blast never touched stays. A piece resting on a `floor` bottom counts as attached.
- `LevelWind` turn 0 rolls the opening level from `start`, which defaults to 0 because the DRs give no opening wind. Level data can set it in stage 8. Fixed-sign biomes use `minAbs` + `sign`.
- `fill` and `materialAt` treat the area below a `floor` bottom as SOIL (the "default ground" row in DR-022).

**Overrides logged:** none in stage 1.

### Stage 0 · Scaffold, CI, Pages, S=2 spike — done 2026-11-16
Branch `build/stage-00-scaffold`.

**Built**
- Toolchain at the PLAN §2 pins: Phaser 3.90.0, Vite 8.3.5, TypeScript 5.9.3, Vitest 5.0.5, Biome 2.6.4. Scripts `dev build typecheck lint test e2e ci`.
- `index.html` with the viewport meta, `#game`, and inline splash, rotate and fatal shells. Colours come from `theme.json` at build time, so the file has no colour literal.
- `.github/workflows/deploy.yml`: `test` and `e2e` on every stage branch and on `main`; `build` and `deploy` to Pages from `main` only.
- `src/main.ts`, `src/boot/config.ts`, `src/boot/renderScale.ts`, `src/scenes/Spike.ts`.
- `tools/gen-theme.ts` (theme.json → `theme.ts` + `theme.css`), self-hosted Lilita One and Nunito with their OFL texts.

**Spike result: S=2 works. No fallback needed.** The render path in DR-013 stays as planned.

What the spike draws, at S=2 and at S=1: terrain as 12 chunk canvases, 2x art at half scale, a vector badge, nine-slice jelly buttons, Lilita One bitmap text with a stroke layer, Nunito runtime text, and a world camera that zooms and pans under a fixed HUD.

| Check | How it was tested | S=2 | S=1 |
|---|---|---|---|
| Seams between terrain chunks | every pixel of the solid soil read back at 7 camera poses (zoom 1, 1.15, 1.2, 1.25, fractional pan) | 0 bad pixels | 0 bad pixels |
| Seams inside nine-slices | panel strips that cross every slice edge, read back | 0 bad pixels | 0 bad pixels |
| UI alignment | the button face's pixel box against its logical rect | exact | exact |
| World alignment | the badge's pixel box against the camera maths | within 1.5 canvas px per edge | within 1.5 canvas px per edge |
| Input | taps on the button's logical rect, by touch and by mouse; a tap 8 px outside misses | pass | pass |
| Crisp text and ink | by eye, on the crops below | sharp | soft, as expected |

These ran at 844x390 (DPR 3), 667x375 (DPR 2) and 1280x720 (DPR 1): 26 Playwright checks, all green.

**Frame time (read this with care).** The test machines have no GPU, so Chromium draws WebGL on the CPU. That makes S=2 look slow there: it has 4x the pixels.

| Viewport | S | Frame, median / p95 | Game code per frame, median / p95 |
|---|---|---|---|
| 844x390, CPU slowed 4x | 1 | 33 / 50 ms | 2.8 / 7.0 ms |
| 844x390, CPU slowed 4x | 2 | 133 / 183 ms | 4.4 / 15.2 ms |
| 667x375, CPU slowed 4x | 1 | 33 / 50 ms | 2.8 / 5.8 ms |
| 667x375, CPU slowed 4x | 2 | 117 / 267 ms | 3.0 / 6.1 ms |
| 1280x720 | 1 | 33 / 50 ms | 0.6 / 1.2 ms |
| 1280x720 | 2 | 117 / 133 ms | 0.7 / 4.3 ms |

- **Verified:** the game's own cost per frame is about the same at S=1 and S=2, and far under 16.7 ms.
- **Not verified:** how fast a real phone GPU fills the S=2 canvas. No emulator can tell us. The spike page shows its frame time in the bottom-left corner, so a look at the live page on a phone answers it: about 16.7 ms means 60 fps.
- The safety net is already planned: the "smooth mode" prompt that drops to S=1 (DR-013), built in stage 13.

**Screenshots** (`docs/spike/`; `-s2` is S=2, `-s1` is S=1, `-crop` is a close crop, `-pan` is the camera zoomed 1.2 and panned):

| Viewport | S=2 | S=1 | Crop S=2 | Crop S=1 | Panned S=2 |
|---|---|---|---|---|---|
| 844x390 | [png](spike/phone-844x390-s2.png) | [png](spike/phone-844x390-s1.png) | [png](spike/phone-844x390-s2-crop.png) | [png](spike/phone-844x390-s1-crop.png) | [png](spike/phone-844x390-s2-pan.png) |
| 667x375 | [png](spike/phone-667x375-s2.png) | [png](spike/phone-667x375-s1.png) | [png](spike/phone-667x375-s2-crop.png) | [png](spike/phone-667x375-s1-crop.png) | [png](spike/phone-667x375-s2-pan.png) |
| 1280x720 | [png](spike/desktop-1280x720-s2.png) | [png](spike/desktop-1280x720-s1.png) | [png](spike/desktop-1280x720-s2-crop.png) | [png](spike/desktop-1280x720-s1-crop.png) | [png](spike/desktop-1280x720-s2-pan.png) |

**Render rules the spike fixed for later stages**
1. The canvas is 960·S x 540·S. Every camera gets `setBounds(0, 0, 960, 540)` and `setZoom(S × gameZoom)` (`applyLogicalCamera` in `src/boot/config.ts`). Move cameras with `centerOn`, pan or follow. Never write `scrollX`/`scrollY`: at S=2 "no pan" is scroll −480, −270, not 0.
2. Do not use `camera.setOrigin(0, 0)`. Phaser 3.90 computes `worldView` and the bounds clamp from a centred origin (read in the Phaser source).
3. Art is rasterised at 2x and drawn at scale 0.5. A nine-slice is created at twice its logical size with 48 px corners, then scaled 0.5.
4. Bitmap fonts are baked at 2x the role size. Runtime text uses `resolution: S`.
5. Half-pixel positions stay sharp at S=2 (DR-085 snap rule).
6. Phaser's camera shake is sized from the camera width, which is 1920 at S=2. Stage 4 must size shake in logical px. This is from reading the source and is not tested yet.

**Tests**
- `npm test`: 2 files, 7 tests (render scale rule, theme tokens in sync).
- `npm run e2e`: 26 checks pass, 1 skipped by design (the rotate overlay check is for touch devices only).
- **CI (GitHub Actions):** green. Stage branch run 3 and `main` run 4 passed `test` (typecheck, lint, unit tests) and `e2e` (the 26 Playwright checks, built with the `/Ants/` base path). On `main`, `build` and `deploy` also passed.
- **Pages:** `https://rainbowblurry-book.github.io/Ants/` answers HTTP 200 with the new `index.html` (checked 2026-11-16). The builder could not run a browser against the live URL from its container. The same build, served under `/Ants/`, is what the CI browser checks ran against. A look on a real phone is still open (see "Open items").
- Run 1 on the stage branch failed on lint only (quote style in the workflow file) and was fixed in the next commit.

**Overrides logged:** OVR-001 (CI runs on stage branches), OVR-002 (Playwright and Node-types pins), OVR-003 (token generator and fonts arrive early). All Tier T. No Tier G.

**Not done here on purpose:** the splash progress feed, audio gate, rotate pause and crash-loop breaker (stage 7); the build-time font bake and UI atlas (stage 4); Performance mode (stage 7 Settings).

## Planning history

### Done
**Checkpoint A** (approved except ant art):
- Docs: `BRIEF.md`, `DESIGN_PILLARS.md`, `DEBATES.md` and DR-001 to DR-008a.
- `preview/ui-preview.html` with 15 screenshots, and `art/reference/`.
- `CREATIVE.md` and `STORY.md`.

**Checkpoint B:**
- `docs/PLAN.md` covers:
  - architecture, toolchain pins, game loop and turn state machine
  - terrain, physics, wind fields, weapons, damage and movement
  - the full 100-level table, 10 bosses plus the 3-phase finale, and the level schema
  - bot AI with its error model and a calibrated curve
  - the test list, including the `ai-cap` headless test spec
  - the GitHub Pages workflow and the repo setting, plus risks
- After the user's review: Level 0 (DR-058, DR-070), the 3 new weapons (DR-009, haiku Debate 4 in `DEBATES.md`), the early reward track (DR-071) and kits (DR-072). These are reflected in `PLAN.md` §1, §4, §5, §6, §8, §9 and §10, and in `CREATIVE.md` §5.
- `docs/DECISIONS.md`: 51 new records (DR-010 to DR-067) from six Sonnet debate subagents at medium effort (tech, terrain, physics, turn flow, campaign, bot AI). They are followed by the planner's judging summary (J1–J22) and a judge's line on every record.
- Bot-AI calibration: a planner Monte-Carlo, not committed, using the plan's physics. At levels 90–100 the bot lands about 95% of benchmark shots inside the lethal radius in stable wind. Level 1 lands about 25%, level 20 about 39%, and the curve rises steadily in between.
- Verified on 2026-11-16:
  - npm pins: phaser 3.90.0, vite 8.3.5, typescript 5.9.3, vitest 5.0.5, biome 2.6.4
  - GitHub Actions majors: checkout v7, setup-node v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5


**Checkpoint C:**
- `docs/UI.md`: the full UI spec. It covers design language, palette with verified contrast pairs, type, spacing, touch, motion, safe area, focus and keys, 23 components with states, the screen map, every screen with rects, the Battle HUD rect table, the asset list (ant sprites mapped to `art/source/`), acceptance checks, and open items. Every item cites a Decision ID.
- `src/ui/theme.json`: three-layer tokens (primitive, semantic, component), with text colour and contrast ratio per fill.
- `docs/DECISIONS.md`: 81 new records (DR-080 to DR-183) from ten Sonnet debate subagents at medium effort, one per screen or system. The planner's judging table J27–J56 is binding, and each record has a judge line.
- Small sync edits:
  - `CREATIVE.md` §3: new action colour, 6 px shadow, 18 px text floor, self-hosted fonts.
  - `PLAN.md` §3: the two-player colour swap is removed (J46).
- **Verified:** I recomputed every text-on-fill contrast ratio (WCAG 2.x) with a script on 2026-11-16. The old raspberry `#E8456B` failed. The new `action` `#EE6083` with plum text gives 4.90, and the scrim was raised to 70% (60% gave 3.79).
- **Process note:** the HUD and Settings agents hit a rate limit before saving their files. I copied their records from their reports. No screenshots were taken in C (it is a spec only).

**Checkpoint D:**
- `docs/HANDOFF.md`: a one-page Decisions Summary, builder rules, and 14 stages (0–13). Each stage has files, acceptance tests and a HARD/ROUTINE tag. The milestones are M1 hot-seat at stage 5, M2 campaign at stage 8, and v1.0.0 at stage 13.
- DR-190 to DR-197 cover stage order, tagging, test gates, the override tiers, branching, the asset manifest and placeholders, src layout, and content pacing.
- **Process note:** the Sonnet limit was exhausted, and the user asked for D to be done now, so the planner ran D's compact debates itself.
- `main` is fast-forwarded to the planning branch.

- **Look:** DR-001 Flash vector world · DR-002 Seed Spitter / Dewdrop Bounce / Pollen Pod · DR-003/003a jelly UI, no glints · DR-004 Phaser 3.90.0 · DR-007/007a ant concept (placeholder art) · DR-008 biome order and rhythm.
- **Tech:** DR-010 60 Hz fixed step, rules in plain TS · DR-011 sfc32 streams, banned APIs, 0.1° trig table · DR-013 960x540 FIT with 2x crisp canvas (needs spike) · DR-014 96 MB texture budget · DR-017 Actions to Pages.
- **Terrain:** DR-020 one 960x540 screen · DR-021 `Uint8Array` grid owned by the sim · DR-022 8 materials · DR-024 chunked outline redraw · DR-025 build-time masks · DR-027 ant 88x63, capsule hurtbox.
- **Physics:** DR-030 g 600, full 45° shot 864 px · DR-031/032 wind levels ±5 at 25 px/s² plus Level, Column and Oscillate fields · DR-033 set-then-fire, wind-free short preview · DR-035 linear falloff, direct ×1.2, cap 60.
- **Turns:** DR-041 alternate teams, fixed ant rotation · DR-042 turn state machine with a 3 s retreat · DR-043 30 s timer, skip on timeout · DR-044 rising "dew" sudden death · DR-045 two-player tap gate.
- **Campaign:** DR-050 max 4 ants per side, AI index = level · DR-052 Dewdrop at L4, Pollen after Boss 1 · DR-053 4-round telegraphed boss loop · DR-055 no acorn gates, skip after 3 losses.
- **Level 0 and early game (user edits):**
  - DR-058/DR-070 "Training Grounds". Part 1 is practice against a bot that hits about 11% of shots: Seed, Dewdrop and Pollen are unlimited, you can't lose, and you get **one trial shot each of the 3 new weapons**. Part 2 is a **Level 70 Preview**: one attempt, 3 v 2 against a level-70 bot (about 80% accurate), with the full kit. DR-059's teasers are superseded.
  - DR-071: L1–10 are quick (about 28 min in total) with a cosmetic reward on every clear.
- **New weapons (haiku debate, DR-009):** Tunnel Grub (digs, L14), Pill Roller (rolls, L24) and Mound Plop (builds terrain, L34). DR-072: each level fixes its own kit, and two-player has all 6 weapons.
- **Bot AI:** DR-061 human-like input errors · DR-062 lethal radius = 0.5·blast radius from the hurtbox · DR-063/064 calibrated curve with a floor at L90+ (95%) · DR-065 `tests/ai-cap.test.ts`.

- **UI (checkpoint C):**
  - DR-080: `action` `#EE6083` with plum text; blue is the only fill with white text; scrim 70%.
  - DR-081: Lilita One bakes F56, F64, F80 and F128; Nunito body 22; floor 18.
  - DR-082: hit areas at least 64 (72 preferred); FIRE 120.
  - DR-085: safe-area margins from the overlap, not padding.
  - DR-086: focus ring is white plus ink.
  - DR-120/J33: Battle HUD rects, with no fullscreen button in Battle.
  - DR-121: dial, power slider, steppers and slingshot; power keys `+`/`-`/PgUp/PgDn.
  - DR-124: 3x2 weapon tray with Sneak chips.
  - DR-125: wind gauge plus an effects row (Up/Down swirl, Updraft, wave strip).
  - DR-126: boss "Next" chip plus ghost chevrons.
  - DR-140–145: Results, rewards and the skip offer (never "failed").
  - DR-150–154: Level 0.
  - DR-160–164: album, Wardrobe, and presets-only nicknames.
  - DR-170: HTML Settings, with Text size Normal/Large (J34).
  - DR-183/J46: two-player team frame plus a button gate.

## Ant art reference (`art/source/`, uploaded by the user 2026-11-16)
These are AI-generated (Gemini) images, used **as reference only**. They are never shipped and never traced. Final art is original flat SVG in `/art`, drawn by hand from these images (DR-007 licensing note, CREATIVE §7).

| File | Size | Shows | Used for |
|---|---|---|---|
| `art/source/heropose.jpeg` | 1024x1024 | upright 3/4 ant, hand on hip, raised fist, big grin, acorn cap, elbowed antennae, striped gaster | hero pose: landing, posters, comics, win/lose (CREATIVE §2) |
| `art/source/sidepose.jpeg` | 1376x768 | side view facing right, 6 legs down, one eye, small smile | side gameplay pose, drawn 88x63 in game, mirrored for left (DR-027) |
| `art/source/cocky.jpeg` | 1376x768 | head only: cocky face | face `cocky` (idle, win) |
| `art/source/aim.jpeg` | 1376x768 | head only: aiming face | face `aim` (aiming) |
| `art/source/oops.jpeg` | 1376x768 | head only: oops face | face `oops` (miss, near miss) |
| `art/source/dizzy.jpeg` | 1376x768 | head only: X-eyes, wobbly mouth, tongue, orbiting stars | face `dizzy` (hit, knock-out) |
| `art/source/readmePose` | text | the user's note: these are pose references | – |

**What to keep:** the proportions and shapes. That means the big round head with a wide mouth, the acorn cap with a curly stem, elbowed antennae with round tips, thin outlined limbs, a pinched waist, a large gaster with darker stripes, and a thick dark-plum outline.

**What to change when drawing (rules from earlier decisions):**
- The cap takes the **team colour** (blue `#0072B2`, amber `#E69F00`) and is **smooth**, with no scale texture. At most a few flat shade dots (DR-007, CREATIVE §2).
- Flat fills only, with at most one flat shade tone per shape. No gradients and no white shine streaks (DR-001, DR-003a).
- The team badge (blue circle, amber rounded triangle) goes on the gaster (DR-003, DR-007).
- Dizzy stars use round joins and ball tips, so no sharp points (CREATIVE §1).
- Body colours follow the CREATIVE §2 table (body `#B4532A`, stripes `#7A3418`, outline `#2E1A47`).
- The images are JPEGs on white, so cut-outs need keying. Use them for reference and size checks only.

**Superseded (2026-12-16):** the new ant direction is DR-007b (Little Adventurer 2.0, references in `art/reference/little-adventurer-2.0/`), and AI-assisted art is allowed under DR-007c. This table stays as a record of the first references.

## Open items
- **Questions and checks for the owner:** all in `ToUser/TODO.md` (open: R-09, R-07, R-02). Answered items move to `ToUser/archive/ANSWERED.md`.
- **Real-device checks** (UI.md §7, PLAN §12), for later stages: safe-area `env()` values in landscape, Hop-row thumb reach, device memory and blast ms, the bot's think time on a real phone (OVR-021).
- **Placeholders still in the manifest:** the weapon and pickup art and the terrain palette; the ant art until D16 approves the integrated v2 set. `trinketAnchor` is `null` on the ant frames until the trinket art (DR-162 as amended by DR-007b C6: cap button / rear crown, stage 12).
- **Before stage 9:** a full code review of the whole repo (owner's request).
- **Stage 9:** replace the OVR-009 stand-in arena with the real two-player arenas.
- **GitHub Pages:** done by the user (Settings → Pages → Source: "GitHub Actions").

## Next step
**Stage 9 (CP2), batch 1 review:** stage 8 is on `main` (881750b, CI green, 2026-12-15) and its checklist C-08 is published. On `build/stage-09-biomes` (Biomes 2–3, L11–L30, the boss loop): fix the two CI time-outs on the `test` job (the ai-cap suite measured 31.3 s against its 30 s budget while the new boss tests ran beside it; one boss test passed its 5 s limit), run the full e2e, save a screenshot of each boss fight, 2-reviewer review, then ff-merge to main. Then integrate `audio/stage-10` at the CP2 boundary.
