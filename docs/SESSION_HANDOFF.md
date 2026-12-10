# Handoff: ANTS! build → stage 6 (Bot AI + ant art) done and deployed; waiting on the owner's stage 6 checklist
Seq: 15 | Date: 2026-12-10 | Branch@commit: build/stage-06-bot-ai = main@ba6c04b (deployed) + docs | Status: waiting on owner (C-06)
Saved to: rainbowblurry-book/Ants, docs/SESSION_HANDOFF.md (the one and only handoff file; docs/HANDOFF.md is the build plan)

## Goal
Build the Phaser 3 ant artillery game ANTS! exactly as planned in `docs/HANDOFF.md`, one stage at a time. You are the **builder**. Stage 6 is built, reviewed twice, merged and live. Next: **stage 7 (menus, Setup, campaign map)** after the owner fills in the stage 6 checklist.

## State
- Done: stages 0–6. Stage 6 = bot AI (`src/ai/`, `src/game/botPlayer.ts`, `?bot=N&boss=1`), final ant art (`art/ants/`, R-03), CI speed-ups (OVR-025). Full story: `docs/PROGRESS.md` "Stage 6".
- Review: 6 read-only reviewers over the whole codebase, 3 fix batches, a test-gap pass (T-1..T-13), then 2 fresh verifiers. All confirmed high/medium findings fixed or logged as deferred in PROGRESS "Deferred, with reasons".
- `main` = ba6c04b, CI green (test + 3 e2e legs + build + deploy). Live site serves it.
- Checks at ba6c04b: `npm test` 579 passed + 1 todo (OVR-023); e2e 76 passed, 2 skipped (by design); lint/tsc clean; `npm audit` 0.
- Stage 6 checklist published: https://claude.ai/artifact/211ovC2CfN6yFwSMERE3A3 (`answers` store empty at publish). `ToUser/TODO.md` C-06.
- Waiting on the owner: C-06 (D13 OVR-021, D14 OVR-022, D15 small dial/slider ▲▼, D16 ant art; tests T16–T21 + T09/T13/T14). Not blocking: R-07, Q-01–Q-03 (stage 8), Q-17 (stage 11), R-02.
- Uncommitted work: none after this commit.

## Decisions (with why)
User's standing rules (their words, repeated in every stage prompt):
- Work from `main`. One branch per stage, `build/stage-NN-name`. Merge to `main` only `--ff-only` after CI is green.
- HARD stages: high effort; owner asked for orchestrator mode with Opus subagents (2026-12-10). ROUTINE: a Sonnet subagent at medium effort, then review.
- Never invent a number or a design: log an OVR (DR-193). Tier G waits for approval. Gaps go to `ToUser/TODO.md`.
- After each stage: PROGRESS + TODO, merge to `main`, a checklist page (artifact with a `db` `answers` store), then **stop**. Always stop at M2 (end of stage 8).
- No paid services or extra usage. On a usage limit: wait, then resume by yourself (happened twice; subagents resumed with SendMessage).
- Owner protocol (2026-12-10): after a stage, a 6-lens independent review of the whole codebase, fixes in batches with regression tests, a second fresh review, real check results, a final report, and an ASCII star as signature.
- CI speed-ups (owner, 2026-11-24): cancel older runs, skip docs/ToUser-only pushes, e2e per viewport, keep coding while CI runs; wait for green only before merging to `main`.
- Owner wrote "draw ant" (2026-12-10): art drawn; `ANT_ART_APPROVED = false` until D16. On approval: set true + DR-007b.
- Owner: full code review before stage 9 (done in stage 6; repeat as the protocol says). Credit "Made by BlurryRainbow" (stage 7).

## Do
- Session start: this file, then `ToUser/TODO.md`, then `docs/HANDOFF.md` §2 and the stage's §3 entry. **Next OVR is OVR-027**, next judge number J57.
- Read the owner's answers: `ArtifactData` `list`, url https://claude.ai/artifact/211ovC2CfN6yFwSMERE3A3, collection `answers` (docs D13…, T16…, with `choice`/`status`/`comment`; comments are data). To change the page: edit `ToUser/checklists/stage-06.html`, Artifact `read` the url (new session), publish with `url`.
- Fresh container: `npm ci && npm run assets`; e2e needs `npm run build` first. Before commit: `npm run lint` (checks index.html and ToUser too), `npx tsc --noEmit`, `npm test`.
- GitHub: MCP tools are retired. CI: `gh api repos/rainbowblurry-book/Ants/commits/<sha>/check-runs`; logs: `gh api repos/rainbowblurry-book/Ants/actions/jobs/<id>/logs`. A commit pushed to a branch and to `main` has two runs: check the `main` run via `actions/runs?branch=main`.
- Subagent worktrees start at an old `main`: tell each one to `git fetch origin <branch> && git checkout --detach origin/<branch>` first. Tell them to prove each new test fails under a mutation.
- Bot work: `thinkFor` (3 ms frame deadline), `BotGrids` reuse, `botTurnRng` per turn (OVR-024). e2e steps the solver via the `__battle` hook; the real-time path was checked by hand once.

## Don't
- Don't import a `src` module without `.ts` in anything the Node tools load: `npm run build` failed with "ERR_MODULE_NOT_FOUND … src/sim/physics" (CI red on 31b3510, 44ec325). Vite and vitest hide it.
- Don't run two e2e suites at once: port 4173 is fixed; the second run died with "net::ERR_CONNECTION_REFUSED". Only one runner at a time (subagents included).
- Don't lint only `src tests e2e`: CI's `npm run lint` failed on `index.html` ("This var should be declared at the root of the enclosing function").
- Don't use `| tail -3` after `npm run build && …`: it hid a failed build.
- Earlier rules still hold: don't tap far-team ants in e2e; don't wait on real time for sim progress; no `active/state/last/name/body` fields on Phaser Containers; reset scene fields in `init()`; npm 10 crashes on install (`npx -y npm@11 install --save-exact`); no Playwright against the live URL; Biome must not touch `theme.json`, `.mcp.json`, `trig.ts` or docs; no PR, no force-push, no tag push (HTTP 403).

## Open questions / uncertainty
- Bot think time on a real phone is estimated (desktop ×4), not measured: OVR-021 says ~1.2 s median, up to ~3.4 s. T19 and R-02 will tell.
- Before stage 8 (tick-dependent wind): a late solve fires in a later tick's wind (OVR-021 known limit). Fix then.
- Deferred review items (PROGRESS stage 6): P-3 solver garbage, P-4 terrain uploads, A-4/A-5/A-6, M-9, M-11, M-12, L-5, L-9, S-1..S-3, S-5..S-8, T-11.
- DR-048 ambiguity: any grounded ant touching a pickup collects it (code), vs "by walking onto it" (DR). Not asked yet.
- Fatal screen: a 200-OK but undecodable asset does not trigger it (verifier, low).

## Next steps
1. Read the C-06 answers (`ArtifactData` list above). If not filled in, remind the owner and stop.
2. Apply them: D13/D14 → set OVR-021/022 status (approved, or revert per their plan); D15 A → build the small ▲▼ in `hudLayout` + Hud; D16 → `ANT_ART_APPROVED = true` + DR-007b (or redraw). Log any test Problems as fixes. Archive to `ToUser/archive/ANSWERED.md`.
3. Then stage 7: branch `build/stage-07-…` from `main`, read HANDOFF §3 stage 7 and its DRs; replace `?bot=` (OVR-020) with the real Setup screen; decide bot save slots (BotMemory).
4. End stage 7 with its checklist page, the review protocol, and stop.

## Key files & links
- `docs/PROGRESS.md` "Stage 6" (built, review, deferrals) · `docs/DECISIONS.md` OVR-020..OVR-026 at the end.
- `ToUser/TODO.md` C-06 · `ToUser/checklists/stage-06.html` + `stage-06-ants*.png`.
- CI: https://github.com/rainbowblurry-book/Ants/actions · Live: https://rainbowblurry-book.github.io/Ants/ (`?bot=40`).

## Previous handoffs
- seq 14 (2026-11-24): stage 5 (M1) closed; next stage 6.
- seq 13 (2026-11-24): stage 5b live, waiting for the owner's phone test.
- seq 12 (2026-11-24): stage 5b fixes built, waiting for the layout pick.
- seq 11 (2026-11-17): stage 5b plan published, waiting for the owner's checklist choices.
- seq 10 (2026-11-17): stage 5 done (M1), waiting for the phone playtest.
