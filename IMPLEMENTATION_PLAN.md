# Implementation plan and acceptance criteria
Use synthetic records, not source player names, in tests. Milestone status
depends on the acceptance gates below. See the [README](README.md) for
repeatable build and smoke-test commands.

## Requirement coverage by milestone

| Milestone | Requirements | Scope |
|---|---|---|
| M1 | F1, F3, NFR | Desktop scaffold, SQLite migration, repeatable builds, pure statistical calculations |
| M2 | F1–F3, NFR | Minimal setup, recording and corrections with durable saves, notes, participation and shortcuts |
| M3 | F1–F3 | Complete management, score and rotation, lineup, set completion |
| M4 | F4–F5 | Reporting, XLSX, backup and restore |
| M5 | F1–F5, NFR | Cross-platform release verification and operator acceptance |

## M1 — Foundation
Scaffold approved stack, local schema/migrations, pure stats module, fixture tests, minimal data creation. Validate development/build path on both platforms early; where unavailable report blocker. Update README with actual reproducible commands.

**Gate:** app launches, database created/reopened offline, tests cover every metric and zero denominator; source comparison and methodology version checked in. No server or event log.

## M2 — Usable recorder prototype
Minimal season/match/set/roster setup sufficient to record real set; player selection, all 27 counters, meaningful action controls, grid editing, shortcuts, atomic saves, session undo/redo, participation and notes. Prioritize low-friction UX over polish.

**Gate:** operator can record sample set with mouse and keyboard, correct wrong player/outcome, stop/resume, and inspect derived stats. Collect direct end-user feedback before major UI investment. Do not wait for all reporting to test recorder.

## M3 — Complete recording and management
Complete season/roster/competition/match/set screens, optional score/rotation/manual entry, lineup and replacements, set completion and historical corrections.

**Gate:** new tournament and standalone match, repeated opponent separate, roster change preserves history; no mandatory lineup/score; automated rotation transitions and undo tested.

## M4 — Reports and data portability
Filters and grouped tables, derived metrics, basic comparison/trend/rotation charts, XLSX report snapshots at all approved scopes, full database backup/restore.

**Gate:** independently recompute fixtures and compare report/export; open workbook in Excel-compatible reader; ensure data exported as numeric values/percentages, definitions, notes and all raw context bins. Back up, modify, restore and verify all data/settings. Reject corrupted/incompatible restore; previous DB stays usable.

## M5 — Release preparation
Resolve end-user validation items (or document accepted provisional behavior explicitly), polish high-impact issues, package Windows and macOS, test installer/launch/recording/restart/export/restore offline. Document signing/notarization and distribution status. Verify no data loss when upgrading.

**Gate:** real-set trial and user acceptance, complete scope checklist, tests pass, both platforms verified or honestly identify unverified release blocker. No claims of benchmark improvement without measuring.

## Test matrix
| ID | Test | Expected |
|---|---|---|
| T01 | Each of nine attack bins + unknown context | Exactly corresponding counter increment; derived A/K/E correct; no score or assist change |
| T02 | Fixtures in statistical specification and all-zero dataset | Exact unrounded expectations; null on zero denominators, zero where valid |
| T03 | Serve ace, 1/2/3, error; receive 0/1/2/3 | One corresponding increment; denominators include ace/error; direction/scale correct |
| T04 | Dig, set, block each category | Independent correct increment; block ratio correct; no automatic paired credit |
| T05 | Edit counts / reclassify | Reject negative/fraction; dependent calculations reflect values and transaction |
| T06 | Rapid sequential entries, failure injection | No dropped increments; failure leaves consistent saved state |
| T07 | Undo/redo across player edit/action and point | Restore all affected fields; new action clears redo; restart preserves totals not history |
| T08 | Receive win from rotation 6 | Pre-point RW increments, score +1, rotation 1, now serving; undo restores state (verify role convention) |
| T09 | Serve win, serve loss, receive loss | SW/SL/RL respectively; correct serving state; rotation unchanged |
| T10 | Score/state correction or manual rotation tally | No inferred rally/player stats; no duplicate points |
| T11 | Optional lineup/score absent | Can enter and complete set, edit later despite warnings |
| T12 | DNP, played zero, unknown, nonzero | Distinct states; per-set counts use known played denominator; unknown withheld; conflict resolved explicitly |
| T13 | Seasons and roster mutations, duplicate names | Stable identity; historical context retained; no row-based contamination |
| T14 | Repeated opponent, standalone match, multiple sets | Separate matches; correct hierarchy and filters; no double count |
| T15 | Two sets unequal attempts | Weighted aggregate from sums, not mean of averages |
| T16 | Filters + chart missing/zero | Correct slice; null gaps; team rotation unaffected by irrelevant player filters |
| T17 | All four export scopes | Complete filterable numeric snapshots, definition/version, notes/participation; no formulas; report matches UI |
| T18 | Export strings beginning = | Stored as literal text |
| T19 | Backup/restore with data plus settings | Full consistent restoration; invalid/incompatible file safe rejection; confirmation |
| T20 | Crash/restart and migration | All committed changes recovered, no partial operations, historical data maintained |
| T21 | Keyboard collision and text focus | Custom mapping conflict reported; text entry not recorded actions; native undo works |
| T22 | Windows/macOS light/dark laptop smoke | All operations accessible and readable, native save dialogs and shortcuts work |
| T23 | End-user records live/video using real workflow | Trial observations and acceptance in END_USER_VALIDATION; no completeness barrier |

## Definition of done
Function works, tests reproduce outcomes, no unresolved regression, docs updated with source/decision traceability, demo and actual test results recorded. Maintain distinction between approved product requirements, working assumptions and user-confirmed methodology. If requirements conflict, ask rather than invent rule.
