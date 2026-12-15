# Handoff: ANTS! build → CP1 gate (stage 8) + CP2 (stage 9 batch 1) in parallel; roadmap to v1.0.0 approved
Seq: 21 | Date: 2026-12-15 | Branch@commit: build/stage-08-campaign (CP1, awaiting green desktop CI on the frame-wait fix) · build/stage-09-biomes @fc5ec56 (CP2: biomes 2–3 + boss loop joined) · audio/stage-10 @9ab6bbd | main@f6b4667 | Status: in progress; after any stop WAIT FOR THE OWNER'S GO-AHEAD (no auto-resume)
Saved to: rainbowblurry-book/Ants, docs/SESSION_HANDOFF.md (the one and only handoff file; docs/HANDOFF.md is the build plan, docs/ROADMAP.md is the execution order)
Active session: https://claude.ai/code/session_01MKXPHavThvVvHyWsn23YSk. The hourly self-nudge (trig_01CsA2ddotqh3WCWDJSmQkxc) is DISABLED by the owner's request (2026-12-15): after a usage-limit stop, do nothing until the owner says go.

## Goal
Finish ANTS! to a polished, fully playable v1.0.0 (owner's "Full Project Completion Mission", 2026-12-14), following `docs/ROADMAP.md` (CP0–CP11 = HANDOFF stages 7–13). Work continuously; stop only for real owner decisions, real-device tests, irreversible actions or missing access.

## State
- **Resume point (everything is on GitHub):**
  - `build/stage-08-campaign`: CP1 (stage 8) built, reviewed, fixed. Unit 834, lint, tsc, local e2e 209/209. CI on 61b626e: test + both phones green; desktop 1 fail + 2 flaky, all the same cause: Phaser adds a new button to its hit list on the NEXT game step (InputPlugin preUpdate `_pendingInsertion`), and slow CI clicked a just-opened card's button in the same frame. Fixed in the test helper (`settledTarget` waits two game steps). Merge to main waits only for a green desktop job on that commit.
  - `build/stage-09-biomes` @fc5ec56: stage 8 (up to 75e8793) + Biomes 2–3 (L11–L30; OVR-044) + the boss loop joined (199cdff; OVR-045; Q-19 in TODO). Unit 908 passed / 1 skipped, lint, tsc, levels:validate, build green. e2e NOT run yet (incl. `e2e/boss.spec.ts`). Needs stage 8's later commits (61b626e.., this handoff) merged in.
  - `wip/cp2-boss-loop` @4803150: redundant (joined into stage 9). Deleting it from here fails (proxy 403): the owner may delete it.
  - `audio/stage-10` @9ab6bbd: stage 10 audio on top of stage 9 @37ec6c0's parent line (cherry-picked onto 75e8793-based stage 9); unit 868 green. Integrates only at a checkpoint boundary (owner refinement 3). It uses two wiring points (main.ts + 3 lines in Battle.ts): log as an OVR at integration. Not listened to by ear yet.
- Logged this session: OVR-037..045. PROGRESS has the stage 8 entry. The M2 checklist page `ToUser/checklists/stage-08.html` is written, not yet published (publish after the merge to main, add C-08 to TODO.md). Contact sheet for L11–L30: `ToUser/checklists/stage-09-b1-levels.png`.
- Waiting on owner (non-blocking): C-07, Q-18, R-09, R-07, R-02, branch deletion (incl. wip/cp2-boss-loop), Q-19 (L30 smoke strength).

## Decisions (with why)
- Owner 2026-12-14: Q-01 A, Q-02 A, Q-03 A, Q-17 B (OVR-031..034). D16 stays a visible gate (`ANT_ART_APPROVED = false`); never claim owner approval or a device test.
- M2: publish the playtest checklist and keep building (owner). Reviews: 6-lens at M2, after all biomes, at the RC; 2-reviewer focused review after other stages.
- Audio may run during stage 9 only in its own worktree. One branch per stage, ff-only merge to main after green CI. HARD = Opus subagents, ROUTINE = Sonnet + review. Never invent numbers (log OVR; next free OVR-046). No paid services.

## Do
- Recovery = the repo: push every green chunk; update this file at every checkpoint.
- After a usage limit: subagents die with "You've hit your 5-hour limit"; resume them with SendMessage (work in their worktree survives; worktrees with no changes are deleted, so they restart clean).
- Owner answers: `mcp__claude-artifacts__db_list` on the artifact slug, collection `answers`.
- Fresh container: `npm ci && npm run assets`; e2e needs `npm run build`. Worktrees need `ln -s /home/user/Ants/node_modules node_modules` (remove before `git worktree remove`; never commit it).
- CI: `gh api repos/rainbowblurry-book/Ants/commits/<sha>/check-runs`; logs `.../actions/jobs/<id>/logs`. CI artifacts can't be downloaded (blob host blocked by the proxy) — the e2e waits in menus.spec now print hook state + page errors on timeout instead.
- Reproduce slow-CI races locally with `E2E_THROTTLE=6` (menus and rewards specs).
- e2e taps go through `settledTarget` (e2e/helpers.ts): waits until no finite tween covers the button; waits use `explained` for CI diagnostics.
- Subagents: exact DR ids, prove each new test fails under a mutation, max 3 at once.

## Don't
- Don't tap a confirm card before it settles: on slow CI the tap hit the scrim (closes the card only); use `__menu.modalSettled()`.
- Don't run a tween's onComplete on an object a rebuild may destroy ("Cannot read properties of undefined (reading 'sys')" at setTexture → fatal screen); guard `if (!obj.scene) return` and kill tweens before destroy.
- Don't enter plan mode while a subagent builds (blocked a subagent mid-work). Don't import `src` without `.ts` in Node tools. Don't run two e2e suites at once (port 4173). Don't lint only `src tests e2e`. Don't pipe `npm run build` through `tail`.
- Earlier rules: no far-team taps in e2e; no real-time waits for sim progress; no `active/state/last/name/body` on Containers; reset scene fields in `init()`; npm 10 crashes on install (`npx -y npm@11 install --save-exact`); no Playwright on the live URL; Biome must not touch theme.json, .mcp.json, trig.ts, docs; no PR, no force-push, no tag push (owner pushes tags).

## Open questions / uncertainty
- Desktop CI (1280x720, mouse) loses some clicks that pass locally even at 20x CPU throttle. Found and fixed one real cause: Phaser gives a press to one object, ordered by render list, so never-rendered Zones tie and the older zone wins (the reward row zone swallowed the album chip, 75e8793). Second cause (test-only): a click in the same game frame a button appears hits nothing (Phaser inserts new interactive objects on the next step); `settledTarget` now waits two steps. If desktop still fails, the `presses` trace in the log shows which button saw the press.
- "Playwright plays L1 to a win" uses `__battle.knockOut`, not aimed shots (noted in PROGRESS).
- `levels:validate` / `levels:sheet` need `node --experimental-transform-types`.

## Next steps (only after the owner's go-ahead)
1. Stage 8 CI: `gh api repos/rainbowblurry-book/Ants/commits/<stage-08 head>/check-runs`. If desktop e2e still fails, read its log (`presses`, `leaving`, `hits`) and fix the cause. When green: ff-merge `build/stage-08-campaign` → main, check the Pages deploy, publish the stage 8 checklist (publish_files + declare_capabilities db `answers`), add C-08 to TODO.md, PROGRESS "Next step" → CP2.
2. CP2: merge `build/stage-08-campaign` into `build/stage-09-biomes`; build + full local e2e (incl. `e2e/boss.spec.ts` and the comic routing after L10); save a screenshot of each boss fight (HANDOFF stage 9 acceptance); 2-reviewer review; CI; ff-merge to main.
3. Integrate `audio/stage-10` at the CP2 boundary; add a listen test to the next checklist.
4. Then CP3 (biomes 4–5) per ROADMAP.

## Key files & links
- `docs/ROADMAP.md` (order, gates), `docs/HANDOFF.md` §3 stage 8 (acceptance), `docs/PROGRESS.md`, `docs/DECISIONS.md` (OVR-045 last logged).
- `ToUser/TODO.md` (C-07, R-09). Live: https://rainbowblurry-book.github.io/Ants/ · CI: https://github.com/rainbowblurry-book/Ants/actions

## Previous handoffs
- seq 20 (2026-12-15): resume point stored; no auto-resume (owner).
- seq 19 (2026-12-15): CP1 gate pending desktop CI; CP2 builders started.
- seq 18 (2026-12-15): CP1 in progress on build/stage-08-campaign.
- seq 17 (2026-12-14): CP0 in progress on build/stage-07-menus.
- seq 16 (2026-12-14): owner answered C-06 (redraw ants); on build/stage-06-bot-ai only.
- seq 15 (2026-12-10): stage 6 done and deployed, waiting on C-06.
- seq 14 (2026-11-24): stage 5 (M1) closed; next stage 6.
- seq 13 (2026-11-24): stage 5b live, waiting for the owner's phone test.
