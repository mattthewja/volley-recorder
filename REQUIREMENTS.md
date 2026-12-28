# Functional and non-functional requirements
**Status:** Approved baseline from DECISIONS.md; detailed operational defaults are proposed where marked.

## Product and scope
- Windows and macOS installed desktop app; fully usable offline. One team per database; no accounts or network services.
- One flexible workflow for live observation and retrospective external-video review. Operator may have coaching/playing responsibilities; brief interrupted sessions are normal.
- Replace player and rotation spreadsheets, organization, reporting and Excel export in the first complete release. Start fresh; no import of historical spreadsheets.
- Persist aggregate per-player/per-set and per-rotation/per-set records, not individual actions or rally histories.

## F1 — Roster and hierarchy (R4)
- Persistent player directory with stable identity; season membership, optional default jersey/position, notes; historical identity must survive roster changes.
- Season contains competitions (optional grouping) and standalone matches. Match opponent/date, optional stage and notes; separate encounters even against same opponent. Create sets on demand; no required best-of format.
- Default season roster available for match with optional exclusions; optional position override per set.
- Optional participation states: played, DNP, unknown. Record positive stats implies played; resolve contradictory DNP with explicit correction. Unknown must not imply absence.
- Minimal setup; optional dates/location and lineup may be omitted. Keep earlier records accessible when players leave roster.

## F2 — Recording (R2, R6)
- Hybrid: select player, keep selection, visible categorized actions, editable raw totals and derived read-only metrics. Mouse/trackpad and configurable shortcuts.
- Actions increment corresponding raw counters; totals/averages recomputed. An attack outcome updates one context/outcome counter and all dependent derived metrics automatically.
- Direct correction and session undo/redo for player counts, rotation/score and related changes; no permanent event history required.
- Score tracking optional and independent of individual stats. A single explicit point updates score, rotation tally, next serving state and rotation atomically in automatic mode. Manual rotation counters and score/state corrections supported; never double count.
- Optional starting lineup and simple replacements; no enforcement of volleyball substitution rules. Never require a lineup before recording.
- Record whatever is observed; no compulsory rally reconstruction, stats completeness or inferred assists/points. Manual set completion; warnings optional/nonblocking; reopen/edit freely.
- Player-set notes; optional set/match/competition notes. Auto-save each successful change and indicate actual save failures.

## F3 — Statistical methodology (R3)
Implement STATISTICAL_SPECIFICATION.md, including nine attack counters (combined implications of R3.01/R3.08), custom serving/receiving/dig/block definitions and all historical derived statistics plus context-specific hitting and rotation differential. Use 0–3 serve/receive averages; rate denominators include all attempts. Undefined ratios show dash. All counts aggregate from source records and ratios from summed numerators/denominators. Retain source comparison and end-user review record.

## F4 — Reporting (R5)
- One reusable interface with player/team/rotation reports at set/match/tournament/season scopes.
- Filters: season, competition (including standalone), match, set, opponent, player, position. Combine applicable filters without duplicating records; distinguish team rotation reports from player-filtered reports.
- Full table and category views; sortable counts and metrics; team totals; per-set counts only when participation known for relevant scope; show attempts/denominators to contextualize rates.
- Simple comparison bars, historical trends and rotation charts; reuse metric selectors. No predictions or automated coaching guidance.
- Historical edits propagate to all reports; dates and repeated opponents not conflated. Missing observations are not guaranteed zeros in reality; present as recorded totals.

## F5 — Exports and recovery (R1, R5)
- XLSX snapshots for individual set, match, tournament, season. Consolidated, filterable sheets preserve raw and derived info, score/rotation (if known), notes, participation, hierarchy identifiers and statistical definition/version. Values, not external recalculating workbook formulas.
- Manual full-database backup and restore, distinct from report export; restore validates file and explicitly confirms replacement. Preserve complete application state.
- Source workbooks are references only; never overwrite or require Excel installed.

## NFR
- Responsive during live recording on ordinary laptops; no network dependence. No modal on routine entry; immediate feedback. Scrollable/keyboard-accessible grids, visible focus, readable abbreviations and light/dark themes.
- Local durable writes atomic; failed write not shown as saved. Schema migrations versioned. Restore/deletion guarded; no silent data loss.
- One centralized calculation implementation; automated tests for every formula and edge case. Numeric counts nonnegative integers, derived values never separately persisted.
- Keep code modular, dependency-light, and maintainable; no distributed architecture.
- Confirm Windows and macOS builds early; release requires testing both.
- No telemetry by default (proposal consistent with offline scope).

## Explicitly excluded
Cloud/sync/accounts/collaboration, multiple-team admin, mobile/web release, video playback/processing, rally/action history, full rules engine, opponent-player tracking, scheduling/bracket system, custom formula builder, predictive analytics, historical spreadsheet migration, personnel/attendance management.

## Acceptance
See IMPLEMENTATION_PLAN.md for milestone gates and END_USER_VALIDATION.md for statistical/user workflow confirmation. The release is complete only when a real set can be recorded and corrected, reports match independently computed expected values, backups restore, XLSX opens correctly, and both desktop platforms are tested.
