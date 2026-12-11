# Status

The driver reads the `Next:` line. Values: a milestone id (M0..M6), `DONE`, or
`BLOCKED: <what Petter must do>`. To unblock, do the thing, then set `Next:` to the milestone named after "then set Next:".

Next: M3

## Log
Newest last. One line per milestone session: date, milestone, result, commit, note.

- 2026-11-27 setup: repo created, PLAN.md drafted
- 2026-11-27 setup: plan reviewed twice (cold review, then a check of the fixes); all findings applied. Files still uncommitted on purpose (await approval)
- 2026-12-02 setup: verification pass + 2 cold reviews, all findings applied; headless subagent wait verified (1 short subagent); drive.ps1 session timeout added and tested with a fake claude. Petter approved; committed
- 2026-12-10 setup: pre-run setup done (deps installed, SDK patches applied, web.output single, web export + serve checked); Next: M0
- 2026-12-10 M0 DONE 52f6b61 harness: 4 tabs, verify gate (tsc/eslint/jest/playwright), repository + AsyncStorage, install id, shared seed fixture, Profile date w/ midnight e2e; clean-clone npm ci + verify passes, porcelain clean; ASSUMED TODAY_REFRESH_MS=30000; skipped review STYLE items: tuning.test asserts a literal, smoke spec only checks #root non-empty, DEFAULT_TRAINING_DAYS unused yet; unused template assets left in assets/images
- 2026-12-10 M0 human gate passed: Petter opened the app in Expo Go, 4 tabs load; Next: M1
- 2026-12-11 M1 DONE b3ed451 rules engine: days, quests, streak+freezes, swole, PRs, side mission, ledger, replay(); frozen scenario passes unchanged (R100 rename; tuning.ts untouched since 6d1812d); 249 jest tests; review fixed mid-week-install side mission never paying, via:'auto' now limited to log_workout/hit_protein/downloaded_app, replay-level tests added; no new ASSUMED values; no artifacts/M1 (domain-only milestone, no e2e added); skipped review STYLE items: replay has no "today" arg (last day = latest event, so M2/M4 must save the day's quest set on open), ledger/streak/swole multi-day tests still use test-local fold copies alongside the new replay tests, empty event list returns no days
- 2026-12-11 M2 DONE e97d627 log core: 61-lift library, 3 templates, Log home, active workout (last numbers, rest timer), summary + PR celebration, Points history on Profile; tabs moved to src/app/(tabs) with a root Stack (workout, summary routes); 361 jest + 12 playwright, e2e m2-log-core covers all 3 Done-when items, screenshots in artifacts/M2; review fixed duplicate workout on crash between finish and in-progress cleanup (finish now idempotent by id); jest uses reanimated's documented resolver + jest-setup.js; ASSUMED DEFAULT_SETS_PER_EXERCISE=3, NEW_EXERCISE_SETS=1, REST_TIMER_DEFAULT_SECONDS=90, RECENT_WORKOUTS_LIMIT=10; day open also saves the week's side mission; side-mission display names are a map in points-format.ts (tuning has none); skipped review items (design gaps/STYLE): one 1-rep set with blank weight earns the daily 30+10, blank weight = 0 kg so bodyweight lifts can never PR, domain/activeWorkout.ts imports data/templates, a lift in two rows of one workout shares its last-session list, e2e does not pin the seed-dependent side-mission line
