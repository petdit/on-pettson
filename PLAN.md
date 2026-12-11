# On Leg Day: build plan

Approved by Petter 2026-12-02 after a verification pass and two further cold reviews.
Status lives in STATUS.md. Design lives in the Claude Doc (Design tab), frozen for builders as
`docs/design-snapshot.md`.

## Run 1: offline core

Goal: a playable app on device and web with no server: Onboarding, Today, companion, Log,
Shop/Locker. Data stays on the device. Run 2 (accounts, friends, Feed, cap/vouch, titles,
Supabase) is planned after Run 1 ships.

### Inputs (frozen; never edited by the run)
- `docs/design-snapshot.md`: Design tab at doc rev 59 (2026-11-27). Builders read only the
  sections their chunk names. Known typo: "quttttest" = "quest".
- `data/oath-catalog-raw.json`: Oath catalog tab, verbatim, 2 tables (`table` field):
  Catalog 195 rows, Left out 9 rows. Exact `table` values: `Catalog`, `Left out`. Notes in
  `data/oath-catalog-notes.md`. The doc's third table (Red list: 14 living people) is kept out
  of git on purpose (decided 2026-12-11): it lives only in Petter's gitignored
  `data/oath-red-list.local.json`. Builders never read or reference it.

### Run 1 design calls (Claude's defaults where the design is silent; Petter may override)
- **Oath filter.** App oaths = rows with `table === "Catalog"` and `Get` (case-insensitive) in
  {shop, earn-only}: exactly 195. Rows from any other table never reach app data. (Checked
  2026-12-11: no Catalog oath matches a Red list name.) The
  Catalog's "In videos" column is about TikToks and is ignored by the app.
- **Earn-only oaths (10)** show in the shop as locked ("earned, not bought"), cannot be bought,
  and are left out of collection-progress totals in Run 1.
- **Streak milestones (7/30/100 days)** award points in Run 1 (tuning; ASSUMED 50/150/500), not
  chests. Today's milestone line names points: "2 days to the 30-day bonus". A milestone pays
  each time a streak run reaches it: after a reset, reaching 7 again pays again.
- **Streak freezes.** The app starts with `STARTING_FREEZES` (tuning, ASSUMED 0); more are
  bought in M5, up to the max held. The M1 scenario starts with `STARTING_FREEZES` too and buys
  its freeze with a `freeze_bought` event, like the app.
- **Weekly side mission.** One active mission per week (Monday 00:00 local to Sunday), payout
  per mission in tuning (ASSUMED 150 each, within the snapshot's 100-200). The app draws the
  week's mission from a small list in tuning (seed = install id + week start date), saved like
  quest sets.
- **Titles** are out of Run 1 entirely (no title list exists yet). No "title 20" earn.
- **PRs.** The first session of an exercise sets a baseline and is never a PR. A PR is a new best
  estimated 1RM (Epley) for that exercise. At most one PR per exercise per session: the
  session's best set is compared with the best from all earlier sessions (not a running best
  within the session). At most `PR_AWARDS_PER_DAY` (tuning, default 3) PR awards a day.
- **Earn-only oaths cannot be obtained in Run 1.** That is intended; Run 2 or v1.5 adds the path.
- **Workout points.** Finishing a workout earns 30, at most once a day. The "log a workout" quest
  (10) is always in the daily set on training days (the other 2-4 are drawn) and completes from
  the same event; both land, as separate ledger lines.
- **Default training schedule** before onboarding exists (M0-M5): Mon/Wed/Fri training, in tuning.
- **Quest completion.** Only "log a workout" (Log finish event) and "hit protein" (protein
  counter reaching the target) complete automatically. Every other quest, including Fitness
  ones with no event source in Run 1 (8k steps, stretch 5 min, walk), is an honor-system tap.
  Exception: "Downloaded the app" is pre-ticked by onboarding on the install day and counts
  as one of that day's set, taking one drawn slot (the set stays within 3-5).
- **Quest sets.** Each day's set is drawn once (seed = install id + local date), saved, and
  never recomputed. "Hit protein" is always in the rest-day set.
- **Persisted state is events, not results.** Stores save events (workouts, quest
  completions, protein adds, purchases including `freeze_bought`), the per-day quest sets and
  weekly missions, plus settings (units, companion pick and name, training schedule,
  onboarded flag) and the install id; balance, streak, freezes and swole level are computed
  by the domain from them.
- **Points history.** The ledger is visible as a "Points history" list on Profile (date,
  source, points, newest first). E2e tests read ledger lines there.
- **Out of Run 1:** login, friends, feed, posting, cap/vouch, titles, chests, drip shop, wardrobe,
  starter-look choice, pets, habit packs and days-clean counters, Coach, notifications, health
  sync. If a snapshot section describes one of these, skip it.

### Standing technical calls
- Expo SDK (latest stable), TypeScript strict, expo-router tabs.
- State: zustand stores persisted with AsyncStorage (localStorage on web), behind a repository
  interface so Run 2 can swap in Supabase.
- `src/domain/`: pure TypeScript game rules; clock passed in. App code gets time from one
  `now()` in `src/platform/clock.ts` that reads `Date`, so Playwright's `page.clock` controls it.
- Every unsettled number in `src/config/tuning.ts`, with `// ASSUMED:` where the design is silent.
- Placeholder art: simple SVG companion in 5 swole levels; tier colours from the Oath tiers table.
- **Dependencies are fixed before the run.** All Run 1 packages are installed in the pre-run
  setup (below). Headless sessions may not add any; needing one means BLOCKED.
  Charts and confetti are drawn with react-native-svg and reanimated, no chart library.

### Verification gate (every milestone)
`npm run verify` must exit 0. In order:
1. `tsc --noEmit`
2. `eslint .`
3. `jest` (domain + component tests)
4. `playwright test`. Playwright's `webServer` runs `npx expo export -p web` then
   `npx serve dist -l 4173 -s`, with `timeout: 300000`; tests control time with
   `page.clock.install()` before `goto`. Screenshots go to `artifacts/<milestone>/`.
Verify must leave `git status` clean (all its outputs gitignored).
The driver runs this itself after every session; a session's own claim counts for nothing.

### Pre-run setup (interactive, with Petter, before the driver starts)
Scaffold with `create-expo-app` default (tabs) template at the repo root; it brings expo-router,
reanimated, gesture-handler, safe-area-context, screens, react-native-web, react-dom and their
peers. Then install with `npx expo install` (SDK-matched versions): react-native-svg,
@react-native-async-storage/async-storage, expo-haptics, jest-expo; with `npm install`: zustand,
date-fns; dev: jest, @testing-library/react-native, @types/jest, @playwright/test, serve, tsx,
eslint-config-expo. Run `npx playwright install chromium` and
`npx expo export -p web` once to confirm the web build works. Set `expo.web.output: "single"`
in the app config (templates default to `"static"` or, from SDK 58, `"server"`; neither works
with `serve dist`) and confirm the export produced `dist/index.html`. Commit everything (the
driver refuses a dirty tree).

---

### M0: Harness
Build: 4 tabs (Today, Log, Shop, Profile) with placeholder screens, `src/domain/`,
`src/config/tuning.ts`, `src/platform/clock.ts`, repository interface + AsyncStorage impl,
Jest + RNTL config, Playwright config as above with `testDir: 'e2e'` and e2e files named
`*.spec.ts`, `npm run verify`. On first launch the app generates and saves an install id.
Done when:
- `npm ci`, `npx playwright install chromium`, `npm run verify` pass from a clean clone, and
  `git status --porcelain` is empty afterwards.
- Jest uses the plain `jest-expo` preset (not `jest-expo/universal`) and sets `testMatch` to
  `**/*.test.ts?(x)` only, ignoring `e2e/`. M0 commits a sentinel
  `src/domain/__tests__/sentinel.frozen.ts` containing a failing test: if Jest ever collects
  it, verify goes red.
- A shared Playwright fixture (`e2e/fixtures.ts`), used by every spec from M0 on. A spec may
  pass a seed; the fixture merges it over the fixture's default seed (empty in M0; M6 adds
  "onboarded") and, if the result is non-empty, writes it with `page.addInitScript` before
  `goto`. It writes only once per test (guarded by a sessionStorage flag, so reloads keep the
  app's own writes) and, after writing, waits for a seeded value to render before the test
  acts. Storage keys live in `src/config/storageKeys.ts`, a module with no imports, which both
  the app and the fixture import.
- A Playwright test seeds nothing, opens the app, and finds the install id in localStorage
  under its key (if async-storage uses another web backend, that is BLOCKED, not a
  workaround).
- A Playwright test opens each tab on the web build and finds its title.
- Profile shows today's date. A Playwright test sets `page.clock` to 2026-03-01 23:59 local,
  sees 2026-03-01, advances 2 minutes, and sees 2026-03-02.
- Human gate: Petter opens the app in Expo Go on his phone once.

### M1: Rules engine (pure domain, no UI)
First chunk, by a worker that writes no implementation: the domain API as typed signatures
(bodies `throw new Error("not implemented")`), the M1 values in `src/config/tuning.ts` (decay,
swole thresholds, starting and max freezes, freeze price, N, milestone points, side-mission
payout), and `src/domain/__tests__/scenario.frozen.ts`:
a scripted 30-day user (workouts, quests, one single missed day, one 3-missed-day stretch with no
freeze, one missed day covered by a freeze, 2 PR days) with expected values derived by hand,
the arithmetic in comments: day-30 balance, streak length, swole level after the 3-day stretch
and on day 30, and the ledger lines for days 1, 7 and 30. The scenario scripts every day as
explicit events: that day's quest set as quest ids and which are completed, workouts, sets
with weights for the PR days, the active side mission each week, and a `freeze_bought` event
(paid from points already earned) after the uncovered missed days that come earlier (a held
freeze is used automatically) and before the freeze-covered day. Expected values follow from those events,
the initial state and the tuning values alone, never from the seeded quest draw, and are
evaluated after day 30's events. The scenario calls exactly one domain entry point,
`replay(events, initialState, tuning)` (initialState = training schedule and start date)
returning balance, streak, freezes, swole level per day
and ledger lines per day; every other module signature stays free to change. The swole formula
(what "recent consistency" means) is written as a rule in the scenario's comments and becomes
the spec for the swole module. Jest does not collect `*.frozen.ts` (M0's `testMatch`), so this
chunk's gate is `tsc --noEmit` only. The last M1 chunk `git mv`s it to `scenario.test.ts`
with no content change, and it must pass.
Then modules with unit tests:
- Points ledger: quest 10, all quests +25, workout 30 (once a day), PR 50 (capped per day),
  side mission 100-200, streak milestones per tuning. Balance never negative; a spend that
  cannot be paid fails and changes nothing. Spends include `freeze_bought` (price in tuning),
  which adds one held freeze up to the max.
- Day model: training vs rest day from the schedule; rest-day quests replace training ones.
- Quests: daily 3-5 from Fitness / Life / Goofy / Rest-day pools; seeded random per user per day
  (stable across restarts). Auto-completion per the "Quest completion" design call; others are taps.
- Streak: a day counts when at least N quests are done (tuning, default 3); a freeze covers a
  missed day automatically; max freezes held in tuning.
- Companion swole level 0-4 from recent consistency; decay per missed day in tuning; floor 0.
- PR detection per the Run 1 calls above.
- Weekly side mission: progress from events, resets Monday 00:00 local.
Done when:
- Every rule has tests for: normal case, local-midnight boundary, missed day, and its cap.
- The scenario test passes unchanged: neither it nor the tuning values it uses changed after the
  first chunk's commit (the reviewer checks `git log -p --follow` on both files).

### M2: Log core
Build: exercise library (own seed list, ~60 lifts with muscle group, no media), 3 starter
templates (push/pull/legs, upper/lower, full body), Log home (start from template, repeat last,
start empty, recent list), active workout (sets as weight x reps, last session's numbers beside
each set, tap to complete, rest timer overlay), finish -> summary (volume, PRs, time, points) +
PR celebration (confetti, companion flex; the "Post this?" button shows "coming soon"), and
the Points history list on Profile (see Run 1 design calls).
Done when:
- e2e (page.clock on a Monday, a default training day): start push/pull/legs, log 3 sets, finish; the summary's workout line shows +30 and the
  ledger has a 30 line and a 10 quest line. A second workout the same day adds no 30 line.
- e2e: first-ever session of an exercise shows no PR; a later session with a heavier set
  shows the PR celebration and a 50 ledger line.
- e2e: the second session shows the first session's numbers beside each set.

### M3: Log extras
Build: template create/edit, plate calculator, history (calendar, per-exercise graph, PR list),
protein quick-add (feeds the protein quest), kg/lb setting (display and entry; stored in kg).
Done when:
- Plate calculator unit tests for kg and lb, including an impossible weight.
- e2e: switch to lb; a 100 kg set from history displays as 220.5 lb (one decimal).
- e2e: two sessions on different days appear on the calendar and in the exercise graph's points.
- e2e: protein quick-add up to the target completes the protein quest (the day's quest set,
  including "hit protein", is seeded through the M0 fixture).

### M4: Today and companion
Build: Today (companion panel, streak + next milestone + freeze count, points balance, quest
cards, all-done bonus + celebration, side-mission bar, Start workout), companion page (size,
swole level, decay state, name), companion pick Bro / Sis / neutral (no bro-locked shared copy).
Done when:
- e2e: complete all quests -> +25 line and celebration; the balance equals the ledger sum.
- e2e: Start workout lands in Log with a session open.
- e2e with `page.clock`: 3 missed days with no freeze -> streak 0; with one freeze held -> the
  freeze is used and the streak holds for that day. Replaying the M1 scenario's events up to
  its 3-missed-day stretch shows the swole level the scenario expects there (the seed is the
  scenario's own events, unchanged, including its `freeze_bought`). "One freeze held" is
  seeded as earned points plus a `freeze_bought` event. Past state and quest sets are seeded
  through the M0 fixture; no test-only hooks, routes or flags in app code.
- Human gate: Petter plays with it for a day on his phone.

### M5: Shop and Locker
Build: `scripts/build-oaths.ts` turns the raw catalog into `src/data/oaths.json` by the Run 1
filter; oath shop by tier and niche (niche names as in the data); tier styles from the Oath tiers
table, Legendary animated; buy with points; earn-only shown locked; streak freezes buyable up to
the max; Locker with owned oaths and per-niche progress (earn-only excluded). Prices in tuning.
Done when:
- A test runs the filter on the raw file and asserts: 195 oaths kept, all from the `Catalog`
  table; the raw file's tables are exactly `Catalog` and `Left out` (a new table fails the
  test until PLAN says how to treat it); and the committed `src/data/oaths.json`, parsed,
  deep-equals the filter's output (compare parsed JSON, not bytes: `core.autocrlf` is on).
- e2e: earn points, buy a common oath, see it in Locker; balance drops by the price.
- e2e: buying with too few points shows a message and changes nothing; an earn-only oath has
  no buy button.
- One saved screenshot per tier; the Legendary one also as a short video, for Petter's eye.

### M6: Onboarding, settings, finish
Build: onboarding steps 1-6 from the snapshot, except "pick a starter look" (splash, meet + name
companion, training setup, template pick, first quests with "Downloaded the app" pre-ticked,
one free common oath). Step 7 (account + friends) waits for Run 2. Settings: units, training
schedule (replaces the default), reset data.
Done when:
- The M0 fixture's default seed gains "onboarded", so every M0-M5 spec keeps passing with its
  own assertions unedited; onboarding specs opt out of the default seed with a fixture option.
  This is a planned change, not a weakened test.
- e2e: a fresh install runs onboarding once and lands on Today with 10 points and one owned
  oath; a reload does not show onboarding again.
- Full-flow e2e: onboarding -> workout -> PR on a later day -> all quests -> buy an oath.
- Human gate: Petter creates an Expo account and installs an Android preview build.

---

## Orchestration
- `scripts/drive.ps1` starts one fresh headless Claude session per milestone with
  `orchestrator/MILESTONE_PROMPT.md`. It stops on DONE, on BLOCKED, or on the same milestone
  failing twice. It runs `npm run verify` itself after every session. A session stopped by a
  Claude usage limit is not a failure: the driver sleeps until the stated reset and resumes
  (at most `-MaxLimitWaits` times per run).
- The milestone session splits its milestone into chunks, sends them one at a time to worker
  subagents in the main working tree (no worktrees), runs verify itself, sends a cold reviewer
  at specific risks, commits, appends to STATUS.md, exits.
- A human gate sets `Next: BLOCKED: <what Petter does>; then set Next: <next milestone>`.

## Settled with Petter (2026-11-27)
1. Placeholder SVG art for Run 1.
2. Oath catalog imported as it stands at snapshot time; re-imported after Petter's cut.
3. No Expo account yet. Expo Go needs none (M0 and M4 gates). Petter signs up at expo.dev
   before M6's gate.
