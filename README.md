# On Leg Day

A goofy gym tracker. You earn points for showing up and logging workouts, spend them on
"oaths" (*"on the 1.25s"*, *"on lagom"*) and gear for your gym-buddy companion, and swear on
those oaths when you post a lift. Expo + React Native + TypeScript; it runs on phones
(tested in Expo Go) and on the web.

**What this repo is really about:** building an app almost entirely with AI coding agents
(Claude Code) *without* letting them make a mess. The app is the product. The process is
what this repo is meant to show.

> **Status:** Run 1, milestones M0–M4 of 6 done: the harness, the rules engine, the workout
> logger and its extras (units, plate calculator, templates, history), and the Today screen
> with quests and the companion. **591 unit tests and 20 end-to-end tests**, all green. The live log is in
> [STATUS.md](STATUS.md).

## How it's built

```
design doc ──freeze──> docs/design-snapshot.md ─┐
                                                ├─> PLAN.md (milestones + "Done when" lists)
oath catalog ─freeze─> data/oath-catalog-raw.json ┘            │
                                                               v
              scripts/drive.ps1  ── one fresh headless Claude session per milestone
                                                               │
       orchestrator: split milestone into chunks ─> worker agent per chunk (tests first)
                                                               │
                         npm run verify ─> cold reviewer agent ─> commit ─> STATUS.md
                                                               │
                         driver re-runs verify itself; human gates stop the loop
```

1. **Design first, then freeze it.** The design was worked out in a shared doc, then copied
   into [docs/design-snapshot.md](docs/design-snapshot.md). Builders read only the snapshot,
   and only the sections their task names. The spec can't shift under an agent mid-run.
2. **Plan as testable claims.** [PLAN.md](PLAN.md) splits the work into milestones. Each one
   has a "Done when" list of checks a machine can run, e.g. *"a Playwright test sets the
   clock to 23:59, advances 2 minutes, and sees tomorrow's date"*. Before any code was
   written, the plan went through cold adversarial reviews by fresh agents.
3. **One gate that counts.** `npm run verify` runs tsc, eslint, jest and Playwright against
   the real web build. An agent saying "done" counts for nothing: the driver runs verify
   itself after every session, and I re-ran it by hand after each milestone before moving on.
4. **Small, isolated agents.** [scripts/drive.ps1](scripts/drive.ps1) starts one fresh
   session per milestone, using [orchestrator/MILESTONE_PROMPT.md](orchestrator/MILESTONE_PROMPT.md).
   That session never writes feature code. It splits the milestone into chunks, hands each
   to a worker agent, verifies, sends a reviewer at specific risks, and commits. The result
   is one commit per chunk (see `git log`).
5. **Fail loud, stop early.** When an agent can't proceed, it writes `BLOCKED: <what the
   human must do>` into STATUS.md and exits. The driver also stops when a milestone fails
   twice, when the tree is dirty, or after a timeout. It parks unfinished work in a git
   stash and never discards it. Some steps (opening the app on a real phone) are human
   gates on purpose.

## What that bought, concretely

- **The tests came before the code, and the code didn't bend them.** M1 starts by writing a
  30-day game scenario with expected results worked out by hand, plus type signatures whose
  bodies only throw ([407c51f](https://github.com/petdit/on-pettson/commit/407c51f)). Five
  chunks later it went live by a pure rename, with the file byte-identical
  ([916d665](https://github.com/petdit/on-pettson/commit/916d665)).
- **The reviewers found real bugs:**
  - **M1:** a weekly side mission never paid out if you installed the app mid-week
    ([f722539](https://github.com/petdit/on-pettson/commit/f722539)).
  - **M2:** a crash between "finish workout" and cleanup could save the workout twice
    ([3b3260a](https://github.com/petdit/on-pettson/commit/3b3260a)).
  - **M0:** no test failed if the e2e fixture stopped waiting for its data, so the session
    added one ([ebd3505](https://github.com/petdit/on-pettson/commit/ebd3505)). Its report
    says it checked the test by removing the wait (the test failed in 10 of 10 runs). The
    session logs aren't in the repo, so take that part as reported.
- **Guesses are labelled.** Every number the design didn't give is marked `// ASSUMED:` in
  [src/config/tuning.ts](src/config/tuning.ts). Open questions are logged in STATUS.md, not
  quietly decided.
- **It survived interruptions, and the loop got better from them.** The first M1 session
  hit my Claude usage limit after two chunks ([407c51f](https://github.com/petdit/on-pettson/commit/407c51f),
  [d424f42](https://github.com/petdit/on-pettson/commit/d424f42)). The driver parked the
  half-written third chunk in a git stash, and the next session (dated the next morning)
  resumed from the chunk list at chunk 3. STATUS.md logs only finished milestones, so the
  commit dates are the visible trace. After it happened again in M4, the driver learned to
  recognise a usage-limit stop and sleep until the reset instead of counting it as a failure
  ([738b2d6](https://github.com/petdit/on-pettson/commit/738b2d6)), tested against a fake
  `claude` first.

## Rules the agents work under

From [CLAUDE.md](CLAUDE.md):

- **Game rules are pure TypeScript** in [src/domain/](src/domain/): no React, no storage, no
  `Date.now()`. The clock is passed in, and every rule is tested at the local-midnight
  boundary (streaks and daily quests live or die there).
- **Every tunable number lives in one file** (`src/config/tuning.ts`). Any value the design
  didn't specify is marked `// ASSUMED:`, so guesses are easy to find and change.
- **Storage goes only through a repository interface**, so local storage can be swapped for
  Supabase in Run 2 without touching game logic.
- **Tests first. Never weaken or skip a test to get green.**
- **Dependencies are fixed before the run.** An agent that needs a new package must stop
  and ask; it can't install one.

## Where to look

| To see | Open |
| --- | --- |
| The game rules and their tests | [src/domain/](src/domain/) and `src/domain/__tests__/` |
| What "done" meant for each milestone | [PLAN.md](PLAN.md) |
| What actually happened, session by session | [STATUS.md](STATUS.md) and `git log` |
| The prompt every milestone session gets | [orchestrator/MILESTONE_PROMPT.md](orchestrator/MILESTONE_PROMPT.md) |
| The loop that runs it | [scripts/drive.ps1](scripts/drive.ps1) |

## Run it

```
npm ci
npx playwright install chromium
npm run verify      # tsc, eslint, jest, playwright on the web build
npx expo start      # then scan the QR code with Expo Go
```

## Roadmap

- **Run 1 (offline core):** ~~M0 harness~~, ~~M1 rules engine~~, ~~M2 workout log~~, ~~M3 log
  extras~~, ~~M4 Today and companion~~, M5 shop and locker, M6 onboarding and settings.
- **Run 2:** accounts, friends, feed, cap/vouch on posted lifts, Supabase.

## Reading the docs

PLAN.md, STATUS.md, CLAUDE.md and the docs in `docs/` and `data/` were written for the
agents, not for a reader, so they call me "Petter" in the third person. The live design
lives in a private doc; `docs/design-snapshot.md` is its frozen copy and the only design
input the agents get.

## A note on this public copy

This repo was published from a private working repo. Before publishing, I rewrote the whole
history to remove two things: one table of the oath catalog (oaths naming living people,
never meant for the app) and a scratch file of name ideas. Two side effects:

- Since M4 the red list isn't in the working repo's git either; PLAN.md says so.
- Every commit ID changed, so the IDs inside STATUS.md (e.g. `52f6b61`) point to the
  private history. Match them to this repo's `git log` by commit message.

Apart from those, the history is the same. Two public-only commits right after M2 add this
README and the license, a `.gitattributes`, and remove leftover Expo template images. Later
milestones are carried over commit by commit, with a check for the removed names before
each push.

## License

[MIT](LICENSE)
