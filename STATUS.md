# Status

The driver reads the `Next:` line. Values: a milestone id (M0..M6), `DONE`, or
`BLOCKED: <what Petter must do>`. To unblock, do the thing, then set `Next:` to the milestone named after "then set Next:".

Next: BLOCKED: open the app once in Expo Go on your phone (`npx expo start`, scan the QR) and confirm the 4 tabs load; then set Next: M1

## Log
Newest last. One line per milestone session: date, milestone, result, commit, note.

- 2026-11-27 setup: repo created, PLAN.md drafted
- 2026-11-27 setup: plan reviewed twice (cold review, then a check of the fixes); all findings applied. Files still uncommitted on purpose (await approval)
- 2026-12-02 setup: verification pass + 2 cold reviews, all findings applied; headless subagent wait verified (1 short subagent); drive.ps1 session timeout added and tested with a fake claude. Petter approved; committed
- 2026-12-10 setup: pre-run setup done (deps installed, SDK patches applied, web.output single, web export + serve checked); Next: M0
- 2026-12-10 M0 DONE 52f6b61 harness: 4 tabs, verify gate (tsc/eslint/jest/playwright), repository + AsyncStorage, install id, shared seed fixture, Profile date w/ midnight e2e; clean-clone npm ci + verify passes, porcelain clean; ASSUMED TODAY_REFRESH_MS=30000; skipped review STYLE items: tuning.test asserts a literal, smoke spec only checks #root non-empty, DEFAULT_TRAINING_DAYS unused yet; unused template assets left in assets/images
