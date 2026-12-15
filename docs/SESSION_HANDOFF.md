# Handoff: ANTS! build → CP1 gate (stage 8) + CP2 (stage 9 batch 1) in parallel; roadmap to v1.0.0 approved
Seq: 19 | Date: 2026-12-15 | Branch@commit: build/stage-08-campaign @75e8793 (CP1 awaiting green desktop CI); build/stage-09-biomes (CP2 builders running) | main@f6b4667 | Status: in progress (CP1 gate + CP2)
Saved to: rainbowblurry-book/Ants, docs/SESSION_HANDOFF.md (the one and only handoff file; docs/HANDOFF.md is the build plan, docs/ROADMAP.md is the execution order)
Active session: https://claude.ai/code/session_01MKXPHavThvVvHyWsn23YSk (building since 2026-12-14; hourly self-nudge trig_01CsA2ddotqh3WCWDJSmQkxc into this session only). If this session is still building, do not start a second build.

## Goal
Finish ANTS! to a polished, fully playable v1.0.0 (owner's "Full Project Completion Mission", 2026-12-14), following `docs/ROADMAP.md` (CP0–CP11 = HANDOFF stages 7–13). Work continuously; stop only for real owner decisions, real-device tests, irreversible actions or missing access.

## State
- CP0 done (main@f6b4667). CP1 (stage 8) is built, reviewed (6 lenses) and fixed on `build/stage-08-campaign`: unit 834 green, lint, tsc, local e2e 209/209. CI: test job and both phone e2e jobs green; desktop e2e still loses some mouse clicks (see Open questions). Merge to main waits only for a green CI.
- Logged this session: OVR-037..043 (levels, rewards/screens, Seed Bundle Q-18 option A, Phaser fps OVR-040, CP1 screen and HUD fixes, J50 envelope/wind flip/door gust/one Preview try). PROGRESS has the stage 8 entry. The M2 checklist page is written (`ToUser/checklists/stage-08.html`), not yet published (publish after the merge to main, then add C-08 to TODO.md).
- CP2 started early (owner 2026-12-15: don't wait on CI): branch `build/stage-09-biomes` from stage 8 @75e8793, with three background builders in worktrees: boss loop (`src/sim/boss.ts`, telegraph HUD, boss ids `boss.biome2`/`boss.biome3`), biomes 2–3 content (L11–L30, kits, rewards, comics), and audio (stage 10, `src/audio/` only, owner refinement 3). Merge their worktree branches into `build/stage-09-biomes` when they report; merge stage 8 into it after any stage 8 fix.
- Waiting on owner (non-blocking): C-07, Q-18, R-09, R-07, R-02, branch deletion.

## Decisions (with why)
- Owner 2026-12-14: Q-01 A, Q-02 A, Q-03 A, Q-17 B (OVR-031..034). D16 stays a visible gate (`ANT_ART_APPROVED = false`); never claim owner approval or a device test.
- M2: publish the playtest checklist and keep building (owner). Reviews: 6-lens at M2, after all biomes, at the RC; 2-reviewer focused review after other stages.
- Audio may run during stage 9 only in its own worktree. One branch per stage, ff-only merge to main after green CI. HARD = Opus subagents, ROUTINE = Sonnet + review. Never invent numbers (log OVR; next free OVR-044). No paid services.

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
- Desktop CI (1280x720, mouse) loses some clicks that pass locally even at 20x CPU throttle. Found and fixed one real cause: Phaser gives a press to one object, ordered by render list, so never-rendered Zones tie and the older zone wins (the reward row zone swallowed the album chip, 75e8793). Still open: LevelSelect Play/Practice clicks hit the right zone but the battle doesn't start. e2e timeouts now log fps, scenes, the objects under the last press and the DOM element there; read them in the next CI log.
- "Playwright plays L1 to a win" uses `__battle.knockOut`, not aimed shots (noted in PROGRESS).
- `levels:validate` / `levels:sheet` need `node --experimental-transform-types`.

## Next steps
1. Read CI on the stage 8 head (`gh api repos/rainbowblurry-book/Ants/commits/<sha>/check-runs`, job logs: grep `state: ` and `SETTLE-TIMEOUT`); fix the remaining desktop click loss in the game (not by retries), push, repeat until green.
2. CP1 gate: ff-merge `build/stage-08-campaign` → main after green CI; check the Pages deploy; publish `ToUser/checklists/stage-08.html` (publish_files + declare_capabilities db, collection `answers`), add C-08 to TODO.md; PROGRESS "Next step" → CP2; owner pushes tag `m2-campaign`.
3. CP2: when each background builder reports, merge its worktree branch into `build/stage-09-biomes`, run tsc/lint/unit, log its OVR candidates (next free OVR-044), join the boss ids with the L20/L30 boss blocks, then build + full e2e, 2-reviewer review, CI, ff-merge.
4. Audio (stage 10) joins the active branch only at a checkpoint boundary (owner refinement 3).
5. Then CP3 (biomes 4–5) per ROADMAP.

## Key files & links
- `docs/ROADMAP.md` (order, gates), `docs/HANDOFF.md` §3 stage 8 (acceptance), `docs/PROGRESS.md`, `docs/DECISIONS.md` (OVR-038 last logged).
- `ToUser/TODO.md` (C-07, R-09). Live: https://rainbowblurry-book.github.io/Ants/ · CI: https://github.com/rainbowblurry-book/Ants/actions

## Previous handoffs
- seq 18 (2026-12-15): CP1 in progress on build/stage-08-campaign.
- seq 17 (2026-12-14): CP0 in progress on build/stage-07-menus.
- seq 16 (2026-12-14): owner answered C-06 (redraw ants); on build/stage-06-bot-ai only.
- seq 15 (2026-12-10): stage 6 done and deployed, waiting on C-06.
- seq 14 (2026-11-24): stage 5 (M1) closed; next stage 6.
- seq 13 (2026-11-24): stage 5b live, waiting for the owner's phone test.
