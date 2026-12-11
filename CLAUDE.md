# On Leg Day

Goofy gym tracker (Expo + TypeScript; Supabase from Run 2). Routing table, not a record.

| File | Holds | Read when |
| --- | --- | --- |
| STATUS.md | `Next:` milestone + the log | every session |
| PLAN.md | milestones, Done-when lists, standing technical calls | orchestrating, or your chunk's milestone |
| docs/design-snapshot.md | frozen design (Run 1 sections) | building a screen or rule: read only the sections named in your task (grep the `##` headings) |
| data/oath-catalog-raw.json | Oath catalog rows, verbatim, 3 tables; filter rule in PLAN "Run 1 design calls" | oath/shop work (app reads `src/data/oaths.json`, built from it in M5) |
| orchestrator/ | milestone prompt, chunk lists | orchestrating |

The live design is a Claude Doc. Builders never read it; only the snapshot.

## Rules for code
- `src/domain/`: pure TypeScript game rules. No React, no storage, no `Date.now()`: take a
  clock argument. Every rule has unit tests including the local-midnight boundary.
- Every tunable number (points, prices, thresholds, decay, N) lives in `src/config/tuning.ts`.
  An assumed value gets `// ASSUMED: <what>`.
- Storage only through the repository interface; Run 2 swaps it for Supabase.
- UI copy follows the Tone section of the snapshot. Companion is pick-your-own (Bro, Sis,
  neutral): never hardcode "bro" in shared copy.
- Only Catalog-table oaths reach app data (a test enforces it from M5). The red list of living
  people is not in git and never will be.
- Tests first. Never weaken or skip a test to get green.

## Commands
- `npm run verify`: tsc, eslint, jest, playwright on the web build. The only gate that counts.
- This is Windows 10, PowerShell 5.1: never pipe a native exe through `2>&1`; `.ps1` files ASCII only.
