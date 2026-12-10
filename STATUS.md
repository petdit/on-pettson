# Status

The driver reads the `Next:` line. Values: a milestone id (M0..M6), `DONE`, or
`BLOCKED: <what Petter must do>`. To unblock, do the thing, then set `Next:` to the milestone named after "then set Next:".

Next: M0

## Log
Newest last. One line per milestone session: date, milestone, result, commit, note.

- 2026-11-27 setup: repo created, PLAN.md drafted
- 2026-11-27 setup: plan reviewed twice (cold review, then a check of the fixes); all findings applied. Files still uncommitted on purpose (await approval)
- 2026-12-02 setup: verification pass + 2 cold reviews, all findings applied; headless subagent wait verified (1 short subagent); drive.ps1 session timeout added and tested with a fake claude. Petter approved; committed
- 2026-12-10 setup: pre-run setup done (deps installed, SDK patches applied, web.output single, web export + serve checked); Next: M0
