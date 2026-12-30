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

**Gate:** new tournament and standalone match, repeated opponent separate, roster change preserves history; no mandatory lineup/score; manual rotation entry and undo tested without automatic updates from scoring.

### Delivery checkpoints

Follow [M3.01–M3.06](DECISIONS.md#post-r01-match-workspace). Finish and verify each
checkpoint before the next; record changes and actual evidence here.

1. **Recorder workspace:** match resume, stable set identity, numbering, completion
   and deletion. Preserve existing M2 data and record set-management history
   from the start of this checkpoint.
2. **Match Review:** a separate view, any combination of sets, combined totals
   calculated from raw counts and a per-set breakdown. Use the same set selection
   for the history view.
3. **Recording history:** capture committed statistical edits, explicit linked
   corrections and undo/redo. Trial the visual history with interleaved sets,
   a direct totals adjustment, and a correction chain before choosing its layout.
4. **Complete M3:** finish roster and competition management, then optional
   score, manual rotation details and lineup. See the [workspace trial
   stories](REQUIREMENTS.md#stories-from-the-recorder-workspace-trial) for the
   additional removal and player-detail requests.

### 2026-12-28 checkpoint — Recorder workspace

**Delivered:** opening a match resumes its last-used set, including after
restart. Set selection, creation with an optional number, renumbering,
completion/reopening, and confirmed deletion are in Recorder. Raw count
categories now use visible buttons. The set schema is at version 2.

**Verified:** `npm test` (8 tests), `npm run build`, and
`cargo test --locked --manifest-path src-tauri/Cargo.toml` (7 tests) passed.
The Windows x64 embedded-frontend debug build passed a WebView2 smoke test
under an isolated app identifier. The run covered creating and switching
sets, duplicate-number rejection, retaining a count after renumbering,
starting an empty replacement with the old number, canceling and confirming
deletion, completing/reopening a set, and resuming the selected set after
restart. The Rust tests also cover a v1 upgrade, an empty match, and
transaction rollback on a failed deletion receipt. macOS and a real-set trial
remain unverified.

The database currently writes set-management entries; it does not yet
capture statistical edits or display history. For that work, start with the
schema in [Architecture](ARCHITECTURE.md#m3-recorder-workspace) and the
acceptance examples in [Decisions](DECISIONS.md#post-r01-match-workspace).

### Follow-up after the Recorder trial

The requester reported the workspace worked. Code review found two gaps in
continuity: reopening the app defaults to the newest season rather than the
previous selection, and switching sets resets the selected player and count
category. Treat these as Recorder refinements; preserve player selection only
when that player is available on the destination set.

Before expanding set-management code into deletion of matches, seasons or
players, confirm the destructive effects in the [workspace trial
stories](REQUIREMENTS.md#stories-from-the-recorder-workspace-trial) and
[decision register](DECISIONS.md#recorder-workspace-trial-follow-up).
Removing someone from a roster does not delete the player's identity or
historical statistics.

**Resume here:** implement dated seasons, the player directory, and the
season-roster copy preview first. Then add match roster selection and the
confirmed removal flows. Resume Match Review and visual history after
those changes. In Review, derive totals from the current raw counts and
keep set selection separate from the Recorder's last-opened set.

**Test database reset:** at the requester's direction, the old Windows test
database for `app.volleyrecorder.desktop` was deleted while the app was closed.
The next launch creates a fresh database. Isolated trial databases were
left in place. Compatibility with prior test databases is not a gate for
the dated-season checkpoint.

### 2026-12-28 checkpoint — Dated seasons and player directory

**Delivered:** required editable season dates, a separate player directory
with editable name and notes, optional season membership details, and a
preview for adding or updating one player's membership using selected fields
from an eligible source. A same-day season qualifies; tied latest sources
require a choice. Match creation snapshots jersey and position for Recorder.

**Verified:** `npm test` (10 tests), `npm run build`, and
`cargo test --locked --manifest-path src-tauri/Cargo.toml` (8 tests). The
Windows x64 debug build passed a WebView2 smoke test with an isolated database:
season creation and date changes, Player profile and membership editing,
selective same-day copying, and preservation of an earlier match's jersey.
The Rust suite checks the refusal to rewrite old undated data and the
atomic single-player copy, including stale preview and blank-source behavior.
No macOS or real-set operator test was run for this checkpoint.

### 2026-12-28 checkpoint — Bulk season roster copy

**Delivered:** Players → **Copy season roster…** previews the directory as
players and fields. The preferred season uses each player's latest eligible
season as fallback unless disabled. Per-player sources, inclusion, and
row/column/cell field selection can be adjusted before saving. Existing
members and players without a source are shown but not copied. All selected
rows share one transaction and no schema change was needed.

**Verified:** `npm test` (11 tests), `npm run build`, and
`cargo test --locked --manifest-path src-tauri/Cargo.toml` (9 tests). An
isolated Windows x64 WebView2 smoke test covered a same-day shared source,
mixed fallback and manual override, unavailable rows, and persisted
row/column/cell selections. The database tests covered stale-preview
rollback, existing memberships, and copying from different source seasons.
macOS and an operator trial of this screen remain unverified.

### 2026-12-28 checkpoint — Match roster selection and availability

**Delivered:** match setup preselects the season roster. Recorder can add,
remove, and re-enable match players, and correct their match-specific jersey
or position. Off-roster set players retain their counts and notes for
correction while new recording actions are blocked. New sets include only
the currently available players. Schema v4 adds availability without
deleting data from dated databases.

**Verified:** `npm test` (11 tests), `npm run build`, and
`cargo test --locked --manifest-path src-tauri/Cargo.toml` (11 tests). The
isolated Windows x64 WebView2 smoke test covered roster selection, adding and
removing a player in Recorder, preserving and correcting an earlier count,
changing a match jersey, new-set availability, restart, and re-entry after
re-adding a player. Rust tests also cover stale roster edits and transactional
rejection of new recording actions for off-roster players. macOS and an
operator trial of this checkpoint remain unverified.

### 2026-12-28 checkpoint — Record removal

**Delivered:** confirmations for deleting matches, seasons and players, and
for removing a season membership. Reversible player archiving hides players
from new selection without changing existing match rosters and counts.
Schema v5 keeps dated records and adds stable identities that are not reused
after deletion. Other players' aggregates and the reusable directory survive
deletions according to the scope described in the confirmation.

**Verified:** `npm test` (11 tests), `npm run build`, and
`cargo test --locked --manifest-path src-tauri/Cargo.toml` (15 tests).
An isolated Windows x64 WebView2 smoke test covered roster removal, archive
and restore, cancellation and confirmation of permanent deletion, and the
player directory remaining after season deletion. The Rust suite includes
preservation of unrelated player counts, a rollback on failed season
deletion, and a v4 upgrade. macOS remains unverified.

### 2026-12-28 checkpoint — Match Review

**Delivered:** read-only Match Review with all, any combination, or no sets
selected. Combined player and team metrics use the selected raw counts. The
view includes sortable categories and a per-set breakdown with participation
and notes. Returning to Recorder keeps the active set and opening a specific
set is explicit. Review refreshes its saved snapshot on entry without losing
its set selection. No schema change was needed.

**Verified:** `npm test` (13 tests), `npm run build`, and
`cargo test --locked --manifest-path src-tauri/Cargo.toml` (16 tests).
An isolated Windows x64 WebView2 smoke test covered unequal-attempt rates,
Sets 1 and 3 with Set 2 excluded, no selection, sorting and per-set
navigation, unchanged Recorder state, and refreshed totals after a
correction. The Rust test confirms reads are match-scoped and do not change
the resume set. macOS and the operator trial remain unverified.

### 2026-12-28 checkpoint — Workflow structure

**Delivered:** the frontend is grouped by workflow. The match workspace owns
navigation between Recorder and Match Review; app startup, statistics, and the
Tauri client have separate homes. Rust startup now registers the commands
from `src-tauri/src/commands/`. Recording DTOs preserve the existing wire
format, while `recording.rs` contains framework-free validation and
`sqlite/recordings.rs` contains recording queries and transactions.
Schema v5 and workflows are unchanged.

**Verified:** 13 TypeScript tests, 16 Rust tests, and the Windows debug
build. Isolated Windows WebView2 runs covered Recorder and Match Review
navigation and corrections, match-roster management and restart, record
removal, and bulk roster copying through the reorganized screens and IPC
commands. No macOS run was performed.

### 2026-12-28 checkpoint — Durable entry history and linked corrections

**Delivered:** explicit Recorder writes for new actions, raw-count
adjustments and linked corrections. Schema v6 saves each statistical change
and its history in one transaction and preserves older totals as-is. Match
Review shows saved entries using its existing set selection. Correct an
effective entry from Review, then choose the credited player and outcome in
Recorder. Undo/Redo remains a per-set session control; its committed
statistical changes are visible in Review after restart. Permanent player
deletion erases the player's history details and retains the other side of
shared corrections.

**Verified:** 13 TypeScript tests, 18 Rust tests, and the Windows x64 debug
build. An isolated WebView2 smoke run covered interleaved sets, a direct count
adjustment, a two-step correction chain, Undo/Redo and restart. The Recorder
smoke run also passed rapid entry, bulk reclassification, DNP and fractional
count rejection, notes and shortcut settings. SQLite tests covered rollback
on a failed history write, insufficient source counts, v5 migration and
player deletion from a shared correction.

**Resume here:** trial the history layout with an operator before finalizing
it. macOS and the real-set operator trial remain unverified. Optional score,
manual rotation and lineup remain in the Complete M3 checkpoint.

### Season and player workflow backlog

1. **Editing and navigation**
   - [x] Make season settings and player detail edits directly discoverable
     from a roster table and a read-only player summary.
   - [x] Split Record and Raw counts into sidebar views and include Match
      Review in the same navigation. Remove persistent task instructions
      superseded by visible controls.
   - [x] Replace inline season, player, and match creation with dialogs.
      Route both player lists to the same summary and mark unfinished
      reporting destinations as work in progress.
   - [x] Add structured player names and an optional preferred position
      to creation, editing, and the player summary. Preserve legacy names
      and keep preferred position separate from season and match positions.
2. **Player statistics and comparison**
   - [x] Add the visual player summary. Default
      reporting to the selected season, with selected-season and all-data
      scopes. Show trends and mean/median reference values from other players
      in the reporting scope.
   - [x] Add a separate comparison page that carries over the originating
      player and reporting scope and supports any number of players.
   - [x] Add sortable statistics and participation to the season roster.
      Keep membership tied to the current season and carry report
      settings into the player summary.

**Editing/navigation verification:** 13 TypeScript tests, 19 Rust tests and
the Windows x64 debug build passed. An isolated WebView2 smoke run covered
season rename/date edits, player summary and editor navigation, cancel and
save, preservation of a match jersey after editing the season membership,
view switching, raw count Undo/Redo and reclassification, Review selection,
linked correction and restart. macOS and real-set validation remain pending.

**Set-tab refinement:** Record no longer shows derived statistics; Match
Review shows them. Set tabs navigate without inline forms. Creation and
renumbering use separate dialogs. Verified with 13 TypeScript tests, 19 Rust
tests, a Windows debug build, and an isolated WebView2 smoke run covering
keyboard tab navigation, cancel and duplicate-number validation, count
retention after renumbering, completion, set deletion, and restart.

**Legacy UI cleanup:** verified 13 TypeScript tests, 19 Rust tests, the
Windows debug build, and an isolated WebView2 smoke run covering creation
and cancellation, validation inside dialogs, the shared player summary,
comparison placeholder, linked corrections, roster copy, and player removal.

**Player profiles:** 13 TypeScript tests, 19 Rust tests, and the Windows
debug build passed. A WebView2 smoke run covered first-name-only creation,
adding and clearing optional names and preferred position, distinct season
and preferred positions, and restart. SQLite tests verified preservation of
existing names and match roster snapshots.

**Player reporting:** verified 16 TypeScript tests, 20 Rust tests, and the
Windows debug build. An isolated WebView2 run covered all three reporting
scopes, unequal-attempt rate aggregation, mean and median references, trend
gaps, per-played-set counts, and comparison with three players including an
archived player. Comparison kept the originating scope and retained its
player selection when the scope changed. No schema change was needed.

See the [workflow stories](REQUIREMENTS.md#stories-from-the-season-and-player-workflow-follow-up)
and [decisions](DECISIONS.md#season-player-and-match-navigation-follow-up).

### First operator prerelease

Use the existing recorder and reporting workflows for the first real-set
trial. Keep live scoring, rotation, lineup, exports, and in-app
backup/restore in their existing milestones.

- [x] Prepare a [visual overhaul](UI_SPECIFICATION.md#visual-overhaul-for-the-first-operator-prerelease)
      preview for review with the Spring 2027 demo. It covers the match
      workspace, setup, reports, dialogs, and settings.
- [ ] Review and approve the visual preview.
- [x] Add an operator quick start and a [Windows installer download](README.md#first-operator-trial)
      alongside developer setup, build, and test instructions.
- [x] Build a reproducible Spring 2027 demo in an isolated database (#11).
      The three completed matches are generated through the recorder and
      the intrasquad scrimmage is ready for practice.
- [x] Build the Windows x64 installer from a clean checkout of `main` and
      smoke-test a fresh installation with an empty trial database on the
      Windows build host. Verified setup, recording, undo, review, and
      persisted results after restart.
- [ ] Verify installation on a separate clean Windows machine. Verify macOS
      before sharing a macOS build.
- [x] Publish a [GitHub prerelease](https://github.com/mattthewja/volley-recorder/releases/tag/v0.1.0-preview.1)
      with a Windows x64 installer, checksum, platform requirements, and limitations.
- [ ] Observe one real set using the [operator checklist](END_USER_VALIDATION.md).
      Turn findings into prioritized user stories and update the decision
      register as rules are confirmed or revised.

**Visual preview verification:** Windows x64 debug build, 16 TypeScript
tests and 20 Rust tests passed. The WebView2 preview used an isolated copy
of Spring 2027. The smoke run checked light and dark layouts, keyboard
entry and Undo, Raw counts, Match Review, player reports and comparison,
and match creation and settings screens. Operator review and clean-machine
release checks are still pending.

**Visual preview follow-up:**

- [x] Move existing-player addition and roster copy to the season workspace.
      Keep the Players directory independent of season selection.
- [x] Add optional set and match results, automatic tallies, overrides,
      result labels, and independent report filters.
- [x] Add Settings for theme, motion, interface size, keybindings and
      sound feedback, plus standard and custom role management.
- [x] Verify the follow-up: 17 TypeScript tests, 22 Rust tests, Windows
      debug build, and an isolated WebView2 run covering roster placement,
      tied and overridden match results, score opt-out, reports, roles,
      preference persistence, motion toggling, and sound cue generation.
      Operator review remains pending.

**Report refinement:** added directional single-player colors, observed
ranges and a ±25% reference band, scoped participation totals, and
season-local match numbers. Verified 19 TypeScript tests, 23 Rust tests,
the Windows debug build, and a WebView2 run covering migration of match
numbers, peer references, comparison colors, and filtered participation.

**Season roster statistics:** verified 19 TypeScript tests, 23 Rust tests,
and the Windows debug build. An isolated Spring 2027 WebView2 run covered
sorting in both directions, unavailable values, outcome and season scopes,
participation totals, unchanged roster membership, and carrying settings
into the player summary. No schema change was needed.

### Settings and visual lineup follow-up

- [x] [Settings navigation and shared role editor](https://github.com/mattthewja/volley-recorder/issues/12).
      Verified 19 TypeScript tests, 23 Rust tests, and a Windows debug build.
      A WebView2 run covered keyboard entry, draft retention, discard
      confirmation, shortcut save/reset, preference persistence, and
      role rename/removal without losing player or season-roster drafts.
      The visual follow-up also verified immediate previews and rollback,
      a saved theme after restart, sliding navigation and press feedback,
      reduced-motion behavior, and jersey badges and editing with leading zeros.
- [x] [Optional lineup data](https://github.com/mattthewja/volley-recorder/issues/5)
      and [visual half-court recording](https://github.com/mattthewja/volley-recorder/issues/13).
      Verified 25 Rust tests, 19 TypeScript tests, and a Windows v9-to-v10
      preview smoke run covering empty court, keyboard placement, recording
      from bench and court, replacements, separate starting snapshots,
      copying a lineup, roster changes, and restart.
- [x] [Explicit rotation and position changes](https://github.com/mattthewja/volley-recorder/issues/14)
      and [court/bench replacements](https://github.com/mattthewja/volley-recorder/issues/15).
      Verified 27 Rust tests, 19 TypeScript tests, and an isolated Windows
      v10-to-v11 smoke run covering drag, Alt+drag, clockwise rotation,
      shared cards, role label fallback, duplicate dialogs, and restart.
- [x] Simplify the court to visual tracking and player selection. Remove
      inline guides and starting-lineup controls, position the role badge
      outside the circle, and add one-step counter-rotation. Verified in
      WebView2 with keyboard rotation, drag and Alt+drag, and unchanged
      scores, stats, and player selection after turning both ways.
- [x] [Undo a court/bench swap](https://github.com/mattthewja/volley-recorder/issues/18)
      independently of recording Undo. Add a brief toast and persistent
      toolbar action, larger jersey numbers, and editable role colors.
      Verified 28 Rust tests, 19 TypeScript tests, and a Windows v11-to-v12
      smoke run covering toast and toolbar undo, a recorded rally between
      swap and undo, visual hierarchy, and default and custom role colors.
- [x] [Recent actions in Record](https://github.com/mattthewja/volley-recorder/issues/17).
      Verified 29 Rust tests, 19 TypeScript tests, and Windows WebView2
      checks for an unchanged recorder layout, keyboard access and recording,
      live edits and corrections, Undo/Redo, rejected saves, and set switching.
      No database migration was needed.

## Release sequence

### Preview 2 — Windows operator prerelease

Land the [Player Comparison PR](https://github.com/mattthewja/volley-recorder/pull/42)
and freeze features. Build the Windows x64 installer and checksum from
`main`, with a separate Spring 2027 demo. Verify a clean Windows install
([#9](https://github.com/mattthewja/volley-recorder/issues/9)), an upgrade
using a copy of a Preview 1 database, and a real set with recording,
correction, restart, and review ([#2](https://github.com/mattthewja/volley-recorder/issues/2)).
Fix blockers before publishing `v0.1.0-preview.2` as a GitHub prerelease.

**Preview 2 candidate verification:** both Windows x64 installers and
their SHA-256 checksums were built. On the Windows 11 build host (26300),
the sandbox installer seeded Spring 2027, saved a linked correction, and
reopened the saved history without changing the regular trial database.
A separate validation install verified an empty start, recording and
restart, and migration of a Preview 1 database copy from v9 to v14 with
scores, counts, and entry history intact. The existing Preview 1 install
was left in place.

**Clean-machine verification (#9):** the operator reported that the
published Preview 2 installer passed on Windows 11. WebView2 was
installed and the Start menu workflow worked. The exact OS build and
installer prompts were not reported. The real-set trial (#2) remains open.

### First stable GitHub release

After Preview 2, finish the fixed volleyball workflow. Prioritize full
database backup and restore (#8), then add the user-managed year catalog
and match-date filters (#24).

Build match groups (#19) before group review (#20) and the group-scoped
slice of reporting (#6). Finish the remaining report scopes (#6), then
deliver roster and Match Review charts (#21 and #23) and independent
reference scopes (#41) on those controls. Complete live scoring (#4)
and manual rotation tallies (#3), using the real-set trial to prioritize
them. Validate Windows and macOS (#9 and #10) as packaging becomes available.

Implement Excel export (#7) as the last feature, once the recording model,
report scopes, and calculations are stable. Export selected matches, selected
match groups, selected seasons, or all recorded data. Verify each scope against
the reports and test the workbook in Excel and Google Sheets before release.

### Later configurable release

[#26](https://github.com/mattthewja/volley-recorder/issues/26) explores a
modular editor for user-defined statistics and recording actions, with
the existing volleyball workflow as a ready-to-use default. Start with
visual building blocks. Evaluate a small expression language only if it
makes useful rules easier to express without requiring users to write code.
Possible examples are an action that adds `n` to a raw field and a
`Points Lost %` metric computed as `1 - ([Points Won] / [Total Points])`
when total points include both sides and are known and nonzero. These
examples are exploratory; syntax and point definitions are not yet decided.
Keep derived fields read-only and preserve what saved entries and Undo/Redo
mean when definitions change.

## M4 — Reports and data portability
Filters and grouped tables, derived metrics, basic comparison/trend/rotation charts, and full database backup/restore. Build XLSX snapshots at the end of the first stable release's feature work.

**Database backup verification (#8):** Windows native Save/Open dialogs and
the restore confirmation were exercised against an isolated Spring 2027
database. A corrupt file and a cancelled restore left the live data
unchanged. On the updated preview, confirmed restore recovered Match Review
data and kept local preferences and shortcuts after restart. Rust tests
also cover backups that contain old settings, an active WAL database, a
busy restore, incompatible schema, and changes to the selected file after
validation.

**Settings feedback verification (#45, #46):** the Windows preview
confirmed that cancelling a shortcut reset keeps both saved bindings and
draft edits. Confirmed reset and preference saves show toasts. Duplicate
position and team-role names show one error inside the open editor without
clearing the draft.

**Gate:** independently recompute fixtures and compare report/export; open workbook in Excel-compatible reader; ensure data exported as numeric values/percentages, definitions, notes and all raw context bins. Back up, modify, and restore all volleyball data while preserving local preferences and shortcuts. Reject corrupted/incompatible restore; previous DB stays usable.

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
| T05 | Edit raw counts | Reject negative/fraction; dependent calculations reflect saved values |
| T06 | Rapid sequential entries, failure injection | No dropped increments; failure leaves consistent saved state |
| T07 | Undo/redo across player edit, explicit point and manual rotation edit | Restore the affected fields; a new edit clears redo; restart retains saved totals and entry history, with an empty undo stack |
| T08 | Enter a point while rotation details are shown | Only the score changes; rotation tallies and player counts stay as entered |
| T09 | Edit rotation tallies and show or hide the rotation details | The edited counts drive rotation rates, without changing score or individual statistics |
| T10 | Score/state correction or manual rotation tally | No inferred rally/player stats; no duplicate points |
| T11 | Optional lineup/score absent | Can enter and complete set, edit later despite warnings |
| T12 | DNP, played zero, unknown, nonzero | Distinct states; per-set counts use known played denominator; unknown withheld; conflict resolved explicitly |
| T13 | Seasons and roster mutations, duplicate names | Stable identity; historical context retained; no row-based contamination |
| T14 | Repeated opponent, standalone match, multiple sets | Separate matches; correct hierarchy and filters; no double count |
| T15 | Two sets unequal attempts | Weighted aggregate from sums, not mean of averages |
| T16 | Filters + chart missing/zero | Correct slice; null gaps; team rotation unaffected by irrelevant player filters |
| T17 | Selected matches, groups, seasons, and all data | Complete filterable numeric snapshots without duplicate records, definition/version, notes/participation; no formulas; report matches UI |
| T18 | Export strings beginning = | Stored as literal text |
| T19 | Backup/restore volleyball data | Data is restored; local preferences and shortcuts are retained; invalid/incompatible files are safely rejected; confirmation is required |
| T20 | Crash/restart and migration | All committed changes recovered, no partial operations, historical data maintained |
| T21 | Keyboard collision and text focus | Custom mapping conflict reported; text entry not recorded actions; native undo works |
| T22 | Windows/macOS light/dark laptop smoke | All operations accessible and readable, native save dialogs and shortcuts work |
| T23 | End-user records live/video using real workflow | Trial observations and acceptance in END_USER_VALIDATION; no completeness barrier |

## Definition of done
Function works, tests reproduce outcomes, no unresolved regression, docs updated with source/decision traceability, demo and actual test results recorded. Maintain distinction between approved product requirements, working assumptions and user-confirmed methodology. If requirements conflict, ask rather than invent rule.
