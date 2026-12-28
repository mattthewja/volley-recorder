# Architecture — implementation proposal
Approved stack: Tauri 2, React, TypeScript, SQLite; Windows/macOS. Everything below is a proposed implementation of that contract unless explicitly listed in DECISIONS.md.

## Modules
- UI (React): pages and reusable components; state displays committed aggregates, optimistic entry only if rollback and failure visible.
- Domain (pure TypeScript): typed counter definitions, calculation/aggregation, validations, metric labels and formatting. No IO; reuse for reports, recorder, Excel snapshots. Separate display rounding from computation.
- Application services: commands for increment/edit/reclassify, point tracking, roster/competition CRUD, report queries, session command history.
- Persistence: SQLite via narrowly scoped Tauri/Rust commands or supported SQL integration; enforce constraints and atomic write transaction. One authoritative persistent data model.
- Desktop services: file dialogs, backup/restoration, XLSX creation, settings. Proposed Vite, Vitest, ExcelJS, Recharts; confirm platform compatibility, pin dependencies and document setup. Do not add a server or API.
- Tests alongside domain and services; integration tests with temporary database and synthetic identities.

## Proposed relational schema
Stable IDs (integer or UUID, choose one), foreign keys enabled; explicit constraints and migrations. Conceptual, not final DDL.

| Entity | Fields/relationships |
|---|---|
| team | singleton id, name |
| players | id, team_id, display_name, optional notes, archived flag |
| seasons | id, team_id, name, optional dates |
| season_roster | season_id, player_id, jersey, default_position; unique pair |
| competitions | id, season_id, name, optional dates/location/notes |
| matches | id, season_id, nullable competition_id, opponent, optional date/stage/notes |
| match_roster | match_id, player_id, roster availability snapshot, optional jersey/position snapshot; unique pair |
| sets | id, match_id, set_number unique within match, status, nullable scores, optional scoring mode/current serving/current rotation, notes |
| player_set_stats | set_id, player_id unique pair, 27 nonnegative integer counters default 0, participation enum, position_override, notes |
| rotation_set_stats | set_id + rotation_id (1–6) unique, SW/SL/RW/RL nonnegative integer counters |
| optional lineup | set_id + slot, assigned player; current lineup only, no substitution history; may be simple structured set field |
| settings | key/value preferences, shortcuts, theme |
| migrations | durable schema version |

IDs link records, never display name or row index. Snapshot relevant roster/position metadata so earlier season/match/set views do not silently change when defaults change (specific snapshot timing to test). Position filter uses effective historical set position. Match/competition must share season; constrain availability and orphan prevention. Default roster copied/selected at match creation, exclusions do not remove existing stats. Archive players rather than destroy historical references; deletion of match/set etc requires explicit confirmation and transaction. Define cascade/restrict rules clearly.

## Operations and persistence
- Each accepted change writes and commits; UI shows saved only after commit. Related values update in a transaction; failed operation leaves prior committed state, clear error and retry.
- Use single ordered write queue/service; rapid clicks must not drop increments. Use atomic SQL increments or serialized read/modify/write. Avoid concurrent stale read/write.
- Session undo history stores before/after patches or reversible commands for data operations. Undo/redo apply transactions, update dependent views, and only move history on success. New operation clears redo; restoration resets history; no durable event log. Document whether editing form commits per cell or explicit submit; do not create undo steps for uncommitted keystrokes.
- Set completion separate status, editable without mandatory lock. Historical corrections invalidate relevant report cache; simplest recompute.
- Never persist calculated metrics as independently editable fields. No team/season total tables unless profiling proves need (not expected).
- Backup uses SQLite-consistent snapshot (e.g. backup API; not unsafe file copy with WAL). Validate schema/integrity/compatibility before restore, stage and safely swap after confirmation; preserve old DB if swap fails. Store complete user data/settings; no automatic cloud transfer. Manual backups only.
- File IO uses explicit user-chosen destination; XLSX snapshot data, not formula expressions. Treat user text as text (including leading =/+/-/@), avoid formula injection. No source workbook mutations.
- Migrations transactional where supported; test from prior supported schema; reject unsupported newer backups rather than corrupt them.

## Packaging and security
Early smoke builds on supported Windows/macOS hardware or CI runners; document OS prerequisites, versions, artifact type, test status and signing/notarization limitations. Native webview differences matter for shortcuts/grid behavior. Don't claim a platform verified from a different OS. Restrict Tauri privileges to required filesystem locations/actions; no remote web content, telemetry or secrets. Keep database in app data path, user exports/backups elsewhere. Test restart, failure and restore.

## M1 and M2 implementation

- Vite builds the React and TypeScript frontend; Vitest runs the pure
  methodology and correction tests. Rust uses `rusqlite` with bundled SQLite.
  The recorder accesses the database through typed Tauri commands.
- [`001_recorder.sql`](src-tauri/migrations/001_recorder.sql) creates the
  recorder schema in a transaction with `PRAGMA user_version = 1`.
  The prototype uses integer IDs and an implicit single team. A match
  snapshots the season roster, and each set gets one row per match-roster
  member. Counts are sparse rows keyed by set, player and counter; absent
  rows mean zero. Stored counts use an unsigned 32-bit range. Rotation,
  competition and other later tables will be added through migrations.
- The frontend queues changes in input order and displays committed values.
  SQLite uses foreign keys, full synchronization, and immediate write
  transactions for setup and edits. A write compares its prior values with
  the database before replacing the affected player-set row and counts, or
  updating set notes. Reclassification commits both counts together. If an
  edit fails, the queue stops and the recorder reports any skipped edits.
- Undo/redo uses before/after edits held in app memory per set and moves
  history only after a successful commit. Settings persist action shortcut
  overrides in SQLite. No derived metrics or action log are persisted.
