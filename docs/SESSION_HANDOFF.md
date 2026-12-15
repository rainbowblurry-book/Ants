# Handoff: ANTS! build → stage 8 on main (CP1 closed); CP2 (stage 9 batch 1) gate in progress
Seq: 23 | Date: 2026-12-15 | Branch@commit: main @881750b (= stage 8; CI + Pages deploy GREEN, live) · build/stage-09-biomes @7ce529c+this handoff (CP2: CI time-out fix + boss screenshots + cleanup audit; review not started) · build/stage-10-audio @07916b0 (audio + stage 9, CI GREEN) | Status: PAUSED by the owner until the weekly usage limit resets; everything is green and pushed; restart fresh from Next step 1; after any stop WAIT FOR THE OWNER'S GO-AHEAD (no auto-resume). Owner warned the weekly usage limit is close: keep work lean, no subagents unless needed, checkpoint often.
Saved to: rainbowblurry-book/Ants, docs/SESSION_HANDOFF.md (the one and only handoff file; docs/HANDOFF.md is the build plan, docs/ROADMAP.md is the execution order)
Active session: https://claude.ai/code/session_01MKXPHXSHyGD8xhgZQHbrYU. The hourly self-nudge (trig_01CsA2ddotqh3WCWDJSmQkxc) is DISABLED by the owner's request (2026-12-15).

## Goal
Finish ANTS! to a polished, fully playable v1.0.0 (owner's "Full Project Completion Mission", 2026-12-14), following `docs/ROADMAP.md` (CP0–CP11 = HANDOFF stages 7–13). Work continuously; stop only for real owner decisions, real-device tests, irreversible actions or missing access.

## State
- **Resume point (everything is on GitHub):**
  - `main` @881750b: stage 8 (CP1) fast-forwarded and pushed 2026-12-15 ~20:25 UTC. Branch CI on 881750b was fully green (test + 3 e2e). Main CI (test, 3 e2e, build, deploy) GREEN; stage 8 is live.
  - Stage 8 checklist published: https://claude.ai/artifact/2piUkvfAjBce7TecpxWayV (slug 0ec2a86e-1731-4394-9e14-9afa9ed97d08, db declared). C-08 added to TODO.md and PROGRESS "Next step" → CP2, both committed on stage 9 (d18f562), not on main, so stage 9 can still fast-forward onto main.
  - `build/stage-09-biomes` @7ce529c: CI on 25bf5db had 3 e2e green but `test` red on two time-outs: ai-cap CPU budget read 31.3 s (> 30 s, PLAN §10) and the L10 boss bot-match test passed the 5 s default. Alone the ai-cap suite takes ~19 s (stage 8: ~22 s), so the bot is not slower; cause = CPU contention beside the new boss tests. Fix 5ad6201: `npm test` runs `vitest run --exclude tests/ai-cap.test.ts && vitest run tests/ai-cap.test.ts` (budget unchanged); the boss bot-match test got a 20 s limit. Local: tsc, lint (212), unit 881 + 27 passed / 1 skipped. CI on 5ad6201: test + all 3 e2e GREEN (later commits are docs only, CI skips them).
  - Boss screenshots (HANDOFF stage 9 acceptance) saved: `ToUser/checklists/stage-09-boss-L10/L20/L30-telegraph.png` (one-off Playwright script; each boss loads, cues its trick, no page errors). Noted from the shots, for the review: Biomes 2–3 use the same sky and terrain colours as Biome 1 (terrain palette is still a placeholder); the boss ant looks the same as its escorts (placeholder art); the L30 smoke column is not visible in the shot.
  - Full local e2e for stage 9 was NOT rerun (CI e2e on 25bf5db was green on all 3 projects, incl. `e2e/boss.spec.ts`), to save usage.
  - `wip/cp2-boss-loop` @4803150: redundant; the owner may delete it (push --delete gets HTTP 403).
  - `build/stage-10-audio` @07916b0 (owner OK 2026-12-15 to prepare stage 10 early): `audio/stage-10` @9ab6bbd + stage 9 @5a4dcc0 merged in, no conflicts. tsc, lint (224 files), unit 915 + 27 passed / 1 skipped. Pushed under `build/**`; CI on 07916b0: test + all 3 e2e GREEN. Stage 9 itself is untouched. At the CP2 boundary (after stage 9 is reviewed and on main): merge stage 9's final commit into it, CI, ff to main; log the two wiring points (main.ts + 3 lines in Battle.ts) as OVR-046. Not listened to by ear: add a listen test to the next checklist. `audio/stage-10` is now redundant (the owner may delete it).
- **Cleanup audit (2026-12-15, no code changed):**
  - Branches the owner can delete (deleting from here gets HTTP 403): `build/stage-07-menus` and `build/stage-08-campaign` (fully in main), `wip/cp2-boss-loop` (fully in stage 9), `audio/stage-10` (fully in `build/stage-10-audio`). Keep `build/stage-06-bot-ai` (until D16), `build/stage-10-audio`, `build/stage-09-biomes`, `main`. Tag `m1-hotseat` only; the owner pushes `m2-campaign`.
  - No TODO/FIXME, no `console.log`, no `debugger`, no `.only`; the `test.skip` calls are per-viewport on purpose.
  - knip (`npx -y knip@5`): no unused files or dependencies in the game. ~80 exported constants are not imported elsewhere (spec numbers kept visible on purpose): leave them. Only "unused files" are 3 scripts of the `.claude/skills/design-system` skill.
  - `preview/ui-preview.html` = `art/reference/ui-preview.html` (identical, BRIEF asks for the copy): keep.
  - For stage 13 (release): `?scene=uilab` and `?scene=battle` dev routes ship in the live build (tests use them); decide then whether to hide them in production.
- Logged: OVR-037..045 (next free OVR-046). Waiting on owner (non-blocking): C-07, C-08, Q-18, Q-19, R-09, R-07, R-02, branch deletion.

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
1. CP2 gate on `build/stage-09-biomes` (CI already green on 5ad6201): the 2-reviewer focused review (costly: subagents; ask the owner first if the usage limit is close), fix, CI green, ff-merge to main.
2. Stage 10 is prepared on `build/stage-10-audio`: at the CP2 boundary merge stage 9's final commit into it, CI, ff to main, OVR-046; add a listen test to the next checklist.
3. Then CP3 (biomes 4–5) per ROADMAP, using the prep outline `docs/CP3_OUTLINE.md` (sources, per-biome table, work split, open points; nothing built).

## Key files & links
- `docs/ROADMAP.md` (order, gates), `docs/HANDOFF.md` §3 stage 8 (acceptance), `docs/PROGRESS.md`, `docs/DECISIONS.md` (OVR-045 last logged).
- `ToUser/TODO.md` (C-07, R-09). Live: https://rainbowblurry-book.github.io/Ants/ · CI: https://github.com/rainbowblurry-book/Ants/actions

## Previous handoffs
- seq 22 (2026-12-15): stage 8 CI green on desktop, stage 9 e2e running.
- seq 21 (2026-12-15): desktop CI cause found (same-frame click); test fix pushed.
- seq 20 (2026-12-15): resume point stored; no auto-resume (owner).
- seq 19 (2026-12-15): CP1 gate pending desktop CI; CP2 builders started.
- seq 18 (2026-12-15): CP1 in progress on build/stage-08-campaign.
- seq 17 (2026-12-14): CP0 in progress on build/stage-07-menus.
