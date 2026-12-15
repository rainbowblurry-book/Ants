# Handoff: ANTS! build → CP0 (finish stage 7); roadmap to v1.0.0 approved
Seq: 17 | Date: 2026-12-14 | Branch@commit: build/stage-07-menus @ a3c8a81 (WIP) + this commit; main@87af570 (code = ba6c04b, deployed) | Status: in progress (CP0)
Saved to: rainbowblurry-book/Ants, docs/SESSION_HANDOFF.md (the one and only handoff file; docs/HANDOFF.md is the build plan, docs/ROADMAP.md is the execution order)
Active session: https://claude.ai/code/session_01MKXPHavThvVvHyWsn23YSk (building CP0 since 2026-12-14; hourly self-nudge trig_01CsA2ddotqh3WCWDJSmQkxc into this session only). If this session is still building, do not start a second build.

## Goal
Finish ANTS! to a polished, fully playable v1.0.0 (owner's "Full Project Completion Mission", 2026-12-14), following `docs/ROADMAP.md` (CP0–CP11 = HANDOFF stages 7–13). Work continuously; stop only for real owner decisions, real-device tests, irreversible actions or missing access.

## State
- Done: stages 0–6 live. Stage 6 answers applied (d109872): OVR-021/022 approved (D13 A, D14 A), archived in `ToUser/archive/ANSWERED.md`; D16 = redraw → `ToUser/TODO.md` R-09 (plan: 3 side-pose sketches first, feet-on-ground test). Stage 6 test marks (T16–T21, T09, T13, T14) were NOT saved on the page → carry to the M2 checklist.
- D15 A built: c6f6955 (▲▼ steppers on dial and slider, OVR-027). Local checks green (580 tests + 1 todo, lint, tsc, build; its e2e 6/6). CI for c6f6955 not checked.
- In progress: stage 7 (CP0). Steps 1–6 built and merged on `build/stage-07-menus` @ dc52510 (scenes agent 74ff1ff..5033cba; Settings/PWA merge dc52510). Local: lint, tsc, 636 unit + 1 todo, build green; full e2e running; scenes agent's own run was 120 passed / 3 skipped before the merge.
- Uncommitted on purpose (finish + commit next): OVR-035 rotate→Pause in Battle (`src/main.ts`, `src/scenes/Battle.ts`, new e2e in `e2e/menus.spec.ts`); DECISIONS OVR-028..030, 035, 036 (committed with this handoff).
- Review A (logic vs docs) DONE, 11 findings to fix before the CP0 merge: H1 LevelSelect "Resume?" card: any dismissal (scrim/Esc/B/back) = "New match" → saved slot lost (LevelSelect.ts:429-447; Title.ts:201 lesser); M2 HTML Settings/install sheet not a nav layer → Android back resumes the match behind Settings (Pause.ts:195, nav.ts:166); M3 browser Forward acts as Back (nav.ts:155-162, no expectPop++); M4 win unsaved ≥1.6 s after slot cleared (Battle.ts:528 vs 805; apply result at matchEnd); L5 Pause Restart confirm has no nav layer; L6 Setup name picker not a nav layer; L7 locked card "Go to Level N" uses id-1 not frontier; L8 skip offer on an already cleared level; L9 `?scene=battle` dev entry writes the real versus slot + pushes history on each Restart; L10 failed-resume card always says "older version", broken slot never dropped (resumeFlow.ts:281); L11 J41 map trace (sticky note) missing → build it or add to OVR-028.
- CI: a2157a3 desktop e2e failed (keyboard Rematch walk: Results "live" before focus) → fixed 1edaf9e.
- Review B (UI/a11y/overlays) DONE, 13 findings: H1 document touchmove preventDefault blocks Settings scroll on phones (main.ts:45); H2 taps go through overlays to the canvas (overlayKit closes on pointerdown and re-enables input; install sheet opened without `game`); H3 = A-M2 (overlays not nav layers; also 2P name picker); M4 rotate re-enables input under Settings (need one counted input lock); M5 LevelSelect Q/E/PgUp/PgDn ignore open modals → focus lost; M6 "Saving is off" banner returns every screen (dismissed per attach) and shows on Results; M7 Erase keeps ants.match.v1 + Title still "Continue"; L8 Credits back focuses Close; L9 Settings reduced motion not applied to HTML (#rotate, gate pulse); L10 "Start over" after 5 s (DR-173) missing, old slot re-offered; L11 gen-pwa scope default /Ants/ vs vite base /; L12 THIRD_PARTY lacks MIT notices; L13 buildId() x4, reduced motion applied 3x.
- Running (2026-12-15 ~00:30 UTC): two Sonnet fixers in worktrees, local branches NOT pushed: `cp0-fix-nav` (A-M2/M3/L5/L6, B-H1/H2/H3/M4/L8/L9) and `cp0-fix-save` (A-H1/M4/L7/L8/L9/L10/L11, B-M5? no: M5 is in neither → orchestrator; B-M6/M7/L10/L11/L12/L13). If lost at a limit: redo from these lists. Not assigned yet: B-M5 (LevelSelect page keys during modal) → orchestrator after merge.
- Local full e2e on dc52510 stopped at my 10-min limit after ~70 passed, 0 failed (run with a longer timeout next time: 1 worker, ~20+ min).
- Mutation checks done by the orchestrator for the scenes agent's unchecked tests (nav back rules, repush, botMemory, relaxed, clearSlot): all 5 caught.
- R-09 sketch page published 2026-12-14: https://claude.ai/artifact/Q7eeHo6cicRPTy5VtAB69G (slug bb2fd99e-8e74-4fb8-bfbe-8b1e1c852a93, db collection `answers`, doc `R-09`; source ToUser/checklists/r09-ant-sketches.html). Read answers with `mcp__claude-artifacts__db_list`.
- Docs done this session: owner answers logged as OVR-031 (Q-01), OVR-032 (Q-02), OVR-033 (Q-03), OVR-034 (Q-17); moved to `ToUser/archive/ANSWERED.md`. OVR-028..030 stay reserved for stage 7 (step 8). Next free OVR after that: OVR-035.
- Waiting on owner (non-blocking, does not stop the build): R-09 sketch pick, branch deletion yes/no, R-07, R-02.
- Uncommitted work: none after this commit.

## Decisions (with why)
- Owner answered 2026-12-14 (record in DECISIONS/ANSWERED at CP0, apply sim parts in CP1 because they change replays):
  - Q-01 A: no fall damage when the fall starts from the ant's OWN hop or back-flip; weapon launch, knockback, walking off a ledge, ground dug away keep normal fall rules (owner insisted; test each case + mutation).
  - Q-02 A: Mound Plop fills on water. Q-03 A: Dewdrop uses BOUNCY 0.85. Q-17 B: no double-tap.
- D16 stays a visible gate: `ANT_ART_APPROVED = false`; never claim owner approval or a device test; v1.0.0 waits for it.
- M2: publish the playtest checklist and keep building (owner chose, overrides the old "always stop at M2").
- Reviews: full 6-lens at M2, after all biomes and at the RC; 2-reviewer focused review after other stages; full suite always (owner chose, saves usage).
- Two-player Setup → Battle → Results → Rematch and campaign save/reload/resume are CP0 acceptance, not extras (owner).
- Audio may run during stage 9 only in its own worktree, integrated at a checkpoint boundary; else after stage 9 merges (owner: avoid ff-only history trouble).
- Standing: one branch per stage, ff-only merge to main after green CI; HARD = Opus subagents, ROUTINE = Sonnet medium + review; never invent numbers (log OVR, next OVR-028, judge J57); no paid services/extra usage.

## Do
- Recovery = the repo: push every green chunk; update this file at every checkpoint. The hourly scheduled task (set up by the new chat, into ITSELF only) is just a nudge, never a new session.
- After a usage limit: check `git log` on the branch for what subagents pushed; restart them from this file, not from memory (resume with SendMessage if the agent still exists).
- Owner answers: `mcp__claude-artifacts__db_list` slug `211ovC2CfN6yFwSMERE3A3`, collection `answers`.
- Fresh container: `npm ci && npm run assets`; e2e needs `npm run build`. Before commit: `npm run lint`, `npx tsc --noEmit`, `npm test`.
- CI: `gh api repos/rainbowblurry-book/Ants/commits/<sha>/check-runs`; logs `.../actions/jobs/<id>/logs`.
- Subagents: give exact DR ids; tell worktree agents to `git fetch origin <branch> && git checkout --detach origin/<branch>`; prove each new test fails under a mutation. Max 3 at once.
- The clone may be shallow: `git fetch --unshallow origin` before comparing branches (it hid merge bases this session).

## Don't
- Don't enter plan mode while a subagent builds: it blocked the stage 7 subagent mid-work ("plan mode forbids edits") and left 20 files uncommitted.
- Don't import a `src` module without `.ts` in Node-loaded tools ("ERR_MODULE_NOT_FOUND … src/sim/physics", CI red on 31b3510, 44ec325).
- Don't run two e2e suites at once (port 4173; "net::ERR_CONNECTION_REFUSED"). Agents run unit tests only; the orchestrator runs e2e.
- Don't lint only `src tests e2e` (CI lint failed on index.html). Don't pipe `npm run build` through `tail` (hid a failed build).
- Earlier rules: no far-team taps in e2e; no real-time waits for sim progress; no `active/state/last/name/body` on Containers; reset scene fields in `init()`; npm 10 crashes on install (`npx -y npm@11 install --save-exact`); no Playwright on the live URL; Biome must not touch theme.json, .mcp.json, trig.ts, docs; no PR, no force-push, no tag push (HTTP 403; owner pushes tags).

## Open questions / uncertainty
- Whether a scheduled firing during a usage limit is lost or delayed (unknown); the next hourly one covers it.
- Branch cleanup: 9 branches are fully merged (stage-00…05b, claude/eager-mccarthy-jpc952, claude/gallant-hawking-w27z1w); deletion asked, not answered. Keep build/stage-06-bot-ai until D16. Deleting may get HTTP 403.
- Carried: bot think time on phones estimated (OVR-021); late-solve fix needed before tick-dependent wind (CP1); stage 6 deferrals in PROGRESS; DR-048 pickup ambiguity (decide by debate + OVR).

## Next steps
1. New chat: set up the hourly self-nudge, write the session link in "Active session", `npm ci && npm run assets`, then ROADMAP appendix step 1 (add the `splash.*` and other stage 7 strings to `src/i18n/en.json` until `npx tsc --noEmit` is clean).
2. Finish stage 7 steps 2–9 (a Sonnet subagent, or yourself), then the CP0 checks in ROADMAP (both walks by keyboard and touch, save/reload/resume, rotate, back/Esc/browser back, en-XA, Settings credit, PWA, licences).
3. CP0 gate: record Q-01/02/03/17 decisions, 2-reviewer review, CI green, ff-only merge to main, stage 7 checklist page (non-blocking), R-09 sketch page.
4. CP1 = stage 8 (M2) per ROADMAP.

## Key files & links
- `docs/ROADMAP.md` — approved order, checkpoints, gate routine, stage 7 remaining steps.
- `docs/HANDOFF.md` §3 — per-stage files and acceptance. `docs/PROGRESS.md`, `docs/DECISIONS.md` (OVR-027 last).
- `ToUser/TODO.md` (R-09 first). Live: https://rainbowblurry-book.github.io/Ants/ · CI: https://github.com/rainbowblurry-book/Ants/actions

## Previous handoffs
- seq 16 (2026-12-14): owner answered C-06 (redraw ants); on build/stage-06-bot-ai only.
- seq 15 (2026-12-10): stage 6 done and deployed, waiting on C-06.
- seq 14 (2026-11-24): stage 5 (M1) closed; next stage 6.
- seq 13 (2026-11-24): stage 5b live, waiting for the owner's phone test.
- seq 12 (2026-11-24): stage 5b fixes built, waiting for the layout pick.
