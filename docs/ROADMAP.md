# ROADMAP — stage 7 to v1.0.0 (approved by the owner 2026-12-14)

The owner approved this plan in chat on 2026-12-14, with four refinements (built in below). The build plan per stage stays `docs/HANDOFF.md`; this file says how and in what order the rest gets done. Don't redesign it; execute it.


## Context
Stages 0–6 are live: sim, weapons, turn flow, render, the battle HUD, two-player hot-seat and the bot. Stages 7–13 remain: menus, the level pipeline and the 100-level campaign, bosses, comics, rewards, audio, the juice and accessibility pass, final art, and PWA and release.

The owner wants a complete v1.0.0 built continuously, with few questions to them. Two more constraints:
- Usage must survive limit resets without them clicking anything.
- The work must be checkpointed and retested so that no single session carries it all.

Stage 7 is half done:
- **Committed and pushed:** `c6f6955`, the D15 ▲▼ steppers (OVR-027). Unit and build checks passed; CI not checked yet.
- **Uncommitted in the working tree (about 20 files):** stage 7 infrastructure: save service, nav host, splash, menu base class, campaign/flow/resume, en-XA locale and `index.html`.
- **Why it stopped:** plan mode blocked the subagent. Its remaining-work list is steps 1–9 in `…-agent-a7ff3444e5fc40162.md`.

## Restart model (steps 1–4 done in the planning chat, 2026-12-14)
1. Commit the subagent's uncommitted stage 7 infrastructure as **"WIP, unchecked"** on `build/stage-07-menus` and push it, so it survives the container. CI may be red on that branch; that is expected and logged.
2. Commit this roadmap into the repo as `docs/ROADMAP.md`, with the four owner refinements below. A plan file under `/root` is lost with the container.
3. Write `docs/SESSION_HANDOFF.md` seq 17 with:
   - the CP0 state;
   - the exact next step (resume the stage 7 steps 1–9);
   - an **"Active session"** line, so that a second chat can see whether another one is building.
4. Give you a **new-chat prompt** (below) and stop. This chat builds nothing more.

### New-chat prompt (you paste it in the new chat)
> Resume ANTS! from handoff. Read docs/SESSION_HANDOFF.md and docs/ROADMAP.md. First set up the restart: one hourly scheduled task into THIS session only (never a new session) that says "If a turn is running, do nothing. Else if the handoff says waiting on owner, do nothing. Else continue from the last checkpoint in docs/SESSION_HANDOFF.md." Write this session's link in the handoff "Active session" line. Then run git status / git log and continue at Next step 1 (CP0: finish stage 7) without waiting for me. Follow the Don't list. Commit and push every green chunk; update the handoff at every checkpoint.

### Recovery model (owner refinement 1)
- **The real recovery system is the repo:**
  - pushed commits;
  - `SESSION_HANDOFF.md` (Next step = the last recorded checkpoint);
  - checkpoints that can be re-run.
- **What the hourly task does:** it only nudges. It never creates a session, so builds can't overlap.
- **Subagents** may not survive a limit. On resume, check git for what they pushed and restart them from the handoff, not from memory.

## Rule 0 — usage limits (set up first, before any build work)
- **What I can and can't see:** I cannot read the remaining quota or the reset time. No paid services or extra usage (standing rule).
- **Auto-restart:** one hourly scheduled task into this session: "Resume: if idle and work is open, continue from `docs/SESSION_HANDOFF.md` Next steps; if waiting on the owner, do nothing."
  - After a limit reset, the next firing restarts the work without you clicking.
  - It is disabled at v1.0.0.
  - **Not fully certain:** I don't know whether a firing during the limit is lost or only delayed. The next hourly one covers it either way.
- **Nothing is lost at a limit:**
  - Every green chunk is committed and pushed.
  - `SESSION_HANDOFF.md` is updated at every checkpoint (/cpt), not only at session end.
  - Interrupted subagents are resumed with SendMessage (done twice before).
- **Spend control:**
  - Sonnet subagents for routine work (UI, level data, audio).
  - Opus only for HARD parts (compiler and validator, boss loop, sim rule changes) and for reviews.
  - At most 3 agents at once.
  - Agents get the exact DR ids to read, not the whole doc set.
- **New chats:** parallel chats spend the same quota faster, so they don't save usage. I'll use one only to reset a too-long context at a milestone. A fresh session starts from the handoff, and the scheduled task moves to it.

## Decisions already taken (to record in DECISIONS/ANSWERED at CP0)
- **Q-01 A, made precise (owner refinement 4):**
  - A fall that **starts from the ant's own intentional hop or back-flip** does no fall damage.
  - A launch by a weapon or knockback, walking off a ledge, and terrain dug away under the ant all keep normal fall rules.
  - Tests cover each case. A mutation that drops the "own hop" condition must fail them.
- **Q-02 A:** Mound Plop does not fizzle on water; it fills as on land.
- **Q-03 A:** Dewdrop uses the BOUNCY material bounce (0.85).
- **Q-17 B:** no double-tap; the find-ant button and the C key stay.
- **D16 stays a visible gate:**
  - Done: you approved the ants on 2026-12-23 (`ANT_ART_APPROVED = true`).
  - v1.0.0 is not tagged without it.
  - I never claim your approval or a real-device test.
- **M2:** publish the playtest checklist and keep building; findings get folded in when they come.
- **Reviews:**
  - A full 6-lens review at M2, after all biomes, and at the release candidate.
  - A 2-reviewer focused review after the other stages.
  - The full test suite every time.
- **Small open points:** decided by a short designer / art / tech debate, then logged as OVRs. Example: DR-048 pickups.

## How the work is split
- **I am the orchestrator:** I integrate, review, merge and handle docs and checklists.
- **One branch per stage** (`build/stage-NN-…`). Merge to `main` only `--ff-only` after green CI. No force-push and no PRs. Tags are pushed by you (pushes from here get HTTP 403).
- **Parallel agents** work in `isolation: worktree` on local sub-branches, each owning its files. I merge them into the stage branch.

| Track | Owns |
|---|---|
| UI / navigation | `src/scenes/*` menus, `src/ui`, `src/html`, `index.html` |
| Gameplay / sim | `src/sim`, `src/ai` |
| Campaign / levels | `tools/mask-compiler.ts`, `tools/validate-levels.ts`, `src/levels` |
| Art (SVG by code) | `art/**` |
| Audio | `src/audio` |
| Review / test / perf (read-only, fresh each time) | — |

- **Test runs:**
  - Only one Playwright run at a time, because port 4173 is fixed. Agents run unit tests only; I run e2e at integration.
  - Every new regression test must be shown to fail under a mutation.

## Checkpoints
Each checkpoint ends with the **gate routine**:
1. lint, tsc, `npm test`, `npm run build`, full e2e;
2. CI green;
3. retest of earlier acceptance items (the whole suite reruns, plus the walk-through e2e);
4. review (per the rhythm above);
5. PROGRESS + DECISIONS + TODO;
6. merge to `main`, which deploys;
7. /cpt handoff.

- **CP0 — close stage 7** (`build/stage-07-menus`)
  - Resume the stage 7 subagent (with plan mode off) on its steps 1–9.
  - Then I review it against HANDOFF stage 7 and the mission. The checks (owner refinement 2):
    - keyboard + touch walk Title → LevelSelect → Battle → Results → Map;
    - **keyboard + touch walk Title → Two-player Setup → Battle → Results → Rematch;**
    - **save, reload and resume a campaign match;**
    - rotate pause/resume; back, Esc and browser back (DR-090); en-XA with no overflow at the 3 viewports; Settings with "Made by BlurryRainbow"; save status; PWA manifest; licences.
  - Record the decisions above. The sim changes (Q-01..03) go to CP1, since they change replays.
  - Delete the 9 merged branches if you approve that. Keep `build/stage-06-bot-ai` until D16.
  - Publish the R-09 ant-sketch page (3 side poses at game size on ground, with a feet-on-ground test). It is non-blocking.
- **CP1 — stage 8, M2 campaign slice** (HARD compiler and validator)
  - Mask compiler, validator (J50 spawn rule) and the `levels` test.
  - Level 0 practice and the L70 Preview, with ai-cap assert 9 (OVR-023).
  - Jungle kit and L1–L10.
  - L1–10 rewards, album / Wardrobe / nicknames, and the Comic scene with the Biome 1 panels.
  - Q-01..03 sim changes with replay fixtures.
  - The OVR-021 late-solve fix before any tick-dependent wind.
  - Playwright plays L1 to a win and sees a reward. 6-lens review.
  - You push tag `m2-campaign`. The M2 playtest checklist (including the carried-over T09, T13, T14, T16–T21) is non-blocking.
- **CP2 — stage 9 batch 1:** the boss loop, HARD (`src/sim/boss.ts`, telegraph HUD, the headless test "telegraph one full turn before the trick"), plus biomes 2–3.
- **Deviation (2026-12-23, the owner's comment):** the story-panel art and a simple battle backdrop moved from CP9 to CP3 (OVR-054, OVR-055). From now on each batch draws its panels with the approved ants and brings its own backdrop.
- **Status (2026-12-24):** CP3 built, CI green, not merged (the owner: "not now"). CP4 built on the same branch.
- **Deviation (2026-12-24, the owner):** the look is redone in 3D with Blender from Level 1 (OVR-059). Order: Biome 1, the owner's phone check, Biomes 2–7, then Biomes 8–10 in the new look from the start (CP5, CP6).
- **CP3–CP5 — stage 9 batches 2–4:** biomes 4–5, 6–7 and 8–9. Each has its kit, 20 levels, boss, comic, stickers and rewards. The validator and ai-cap pass, and each boss screenshot is saved.
- **CP6 — stage 9 batch 5:** biome 10, Queen Gloria in 3 phases, the epilogue and The End, and the 10 two-player arenas plus Random. Then a 6-lens review.
- **CP7 — stage 10, audio:** the WebAudio synth, biome motifs and boss variant, and ant blips. No sound before the first tap; mute and volume persist; Pause ducks to 25%.
  - **Parallel during stage 9 (owner refinement 3):**
    - Its own worktree and local branch, touching only `src/audio/` plus one wiring point.
    - Integrated into the active build branch only at a checkpoint boundary, then CI green and an ff-only merge to `main`.
    - If it isn't ready at a boundary, it waits until stage 9 is merged. It never becomes its own long-lived stage branch.
- **CP8 — stage 11, juice and accessibility:** UI.md §6 checks 5–7, reduced motion, text size Large, and the left-handed HUD at 3 viewports.
- **CP9 — stage 12, art:**
  - Final weapon, pickup, sticker and trinket art (no `placeholder: true`) and the trinket overlap test.
  - The ant redraw from your R-09 pick. The art track can start right after CP0.
- **CP10 — stage 13, release candidate:**
  - Service worker and offline reload, performance mode and the smooth-mode prompt, memory ≤ 96 MB, p95 ≤ 16.7 ms on desktop plus mobile emulation.
  - The release build fails on any placeholder.
  - The full final-acceptance walk (below) and a 6-lens review.
- **CP11 — v1.0.0:** only after D16 is approved and your phone check (R-02). You push tag `v1.0.0`.

## Needs you (everything else I decide)
- **D16 / R-09:** pick an ant sketch, then approve the final ants.
- **Real-device checks:** the M2 playtest and the release phone check (R-02 ms).
- **Pushing tags** `m2-campaign` and `v1.0.0`.
- **The branch deletion yes/no.**

## Honest risks
- **Content volume:** 112 levels, about 31 comic panels, 78 stickers, trinkets and dances, all drawn as code SVG. The quality bar is "readable and on-style", with contact sheets for review, not hand-illustrated polish.
- **Phone performance** is estimated until R-02.
- **Calendar time:** the stages will span many limit windows.

## Verification (final acceptance at CP10)
A Playwright and unit suite in CI, plus a recorded report:
- the fresh-player walk-through;
- campaign L0 → L100 progression (headless sim of every level, plus e2e on a sample per biome and every boss);
- a two-player match; the bot curve and boss telegraphs;
- save, reload and resume; desktop plus 667x375 / 844x390 landscape;
- touch and keyboard; left-handed mode; reduced motion; audio controls;
- offline reload; the placeholder audit; performance and memory budgets.

Final report in 6 points:
1. what is complete;
2. what is playable;
3. what passed and failed;
4. what needs you;
5. the live link;
6. the release commit and tag.

## Appendix · Stage 7 remaining steps (from the stage 7 builder, 2026-12-14)

1. en.json strings (splash, title, settings, credits "Made by BlurryRainbow", levelSelect, setup, results, save status, arenas, DR-143 tips), then `npm run assets`.
2. main.ts restructure: SaveService, NavHost, Splash, scene list, dev direct-entry path kept for existing e2e, rotate via game.pause/resume (DR-094).
3. Scenes: Boot, Preload, Title, LevelSelect, TwoPlayerSetup, Results (all MenuScene).
4. Battle/Hud/Pause: init(data), shared NavHost, results hand-off, campaign slot with botMemory/relaxed, test hook __battle.knockOut.
5. HTML Settings + credits + iOS install sheet; save status UI (DR-173).
6. PWA manifest + icons, public/licenses/ + THIRD_PARTY generator.
7. Tests (unit + e2e: keyboard and touch walk, rotate, back/Esc/browser-back, en-XA no overflow), each with a mutation check.
8. Docs: OVR-028 (stand-in levels, arena, drop x range), OVR-029 (bot slot: campaign slot stores botMemory, rewritten after report(); muted), OVR-030 (splash retry reloads page), Tier G questions in ToUser/TODO.md, PROGRESS Stage 7 entry.
9. Gates: lint, tsc, npm test, npm run build, npm run e2e once; commit chunks with trailer; push; check CI.
