# Architecture — implementation proposal
Approved stack: Tauri 2, React, TypeScript, SQLite; Windows/macOS. Everything below is a proposed implementation of that contract unless explicitly listed in DECISIONS.md.

## Modules
- UI (React): pages and reusable components; state displays committed aggregates, optimistic entry only if rollback and failure visible.
- Domain (pure TypeScript): typed counter definitions, calculation/aggregation, validations, metric labels and formatting. No IO; reuse for reports, recorder, Excel snapshots. Separate display rounding from computation.
- Application services: commands for increments, raw-count edits, linked corrections, point tracking, roster/competition CRUD, report queries, and session command history.
- Persistence: SQLite via narrowly scoped Tauri/Rust commands or supported SQL integration; enforce constraints and atomic write transaction. One authoritative persistent data model.
- Desktop services: file dialogs, backup/restoration, XLSX creation, settings. Proposed Vite, Vitest, ExcelJS, Recharts; confirm platform compatibility, pin dependencies and document setup. Do not add a server or API.
- Tests alongside domain and services; integration tests with temporary database and synthetic identities.

### Current source layout

| Location | Responsibility |
|---|---|
| `src/app/` | React entry point, top-level navigation, and shared task state. |
| `src/features/` | Match workspace and set controls, Recorder, Match Review, Players, and shortcut settings. The match workspace owns Recorder/Review switching and set navigation. |
| `src/model/`, `src/statistics/` | Shared recording and roster shapes, and the formulas used by Recorder and Review. Pure recording, review, and roster-copy logic lives with its feature and does not import Tauri. |
| `src/desktop/` | Typed Tauri client and IPC request/response contracts. Views use this client; they do not access SQLite. |
| `src/ui/` | UI shared across workflows, currently removal confirmation. |
| `src-tauri/src/main.rs`, `src-tauri/src/commands/` | Tauri startup and command handlers. |
| `src-tauri/src/recording.rs`, `src-tauri/src/sqlite/recordings.rs`, `src-tauri/src/sqlite/history.rs` | Recording operations and count validation, atomic SQLite edits, and entry history. Other SQLite operations still share `sqlite/mod.rs`. |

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
- Session undo history stores before/after patches or reversible commands for data operations. Undo/redo apply transactions, update dependent views, and only move history on success. New operation clears redo; restoration resets history. Durable entry history is for review and does not replace session undo or the aggregate records. Document whether editing form commits per cell or explicit submit; do not create undo steps for uncommitted keystrokes.
- Set completion separate status, editable without mandatory lock. Historical corrections invalidate relevant report cache; simplest recompute.
- Never persist calculated metrics as independently editable fields. No team/season total tables unless profiling proves need (not expected).
- Backup uses SQLite's online backup API and publishes a completed snapshot
  without overwriting existing files. Restore validates a private snapshot's
  schema and integrity before confirmation, then uses SQLite's backup
  transaction to replace the active database in one commit. Session Undo/Redo
  is cleared after restore. Backups contain saved volleyball data and catalogs.
  Preference and shortcut rows are removed before publication, and restore
  carries forward the receiving database's saved preferences and shortcuts.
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
  transactions for setup and edits. If an edit fails, the queue stops and
  Recorder reports any skipped edits. Settings persist shortcut overrides
  in SQLite. Derived metrics are calculated on read.

## M3 Recorder workspace

[`002_set_workspace.sql`](src-tauri/migrations/002_set_workspace.sql) upgrades
v1 in place. Existing sets, counts, notes and shortcuts are preserved. The
set-ID sequence starts at the largest existing ID and never rewinds after
deletion; a set's number is the editable label within its match. Last-opened
set pointers are scoped to a match and use the stable set ID.

Set management and its history writes share one SQLite transaction. Creation
stores the new number; renumbering stores the old and new numbers. Deletion
removes the set, player-set counts and set-specific history, then writes a
match-level receipt with no set ID. If the deleted set was the active one,
the same transaction records the next or previous set as the resume target.
The match and its roster survive an empty set list.

Set identity scopes links and filtering; history retains the number at the
time of each entry as display context. The API exposes history changes only
through the operation they describe.

## Dated seasons and player directory

[`003_player_directory.sql`](src-tauri/migrations/003_player_directory.sql)
requires an ISO start date for each season. The app reports a reset message
for old prototype data with undated seasons and leaves it untouched.
[`007_player_profiles.sql`](src-tauri/migrations/007_player_profiles.sql)
stores name parts and preferred position on the player profile alongside
general notes. SQLite derives the display name used by roster, recording
and history queries. The migration keeps each existing name intact as the
first name. Jersey, assigned position, team role and year still live on the
season membership. Creating a match snapshots jersey and position to its
match roster; preferred position is independent of both assignments.

`DirectoryChange::CopyDetails` applies one player's selected fields in a
transaction. It rechecks source eligibility, source values and the target
membership against the preview; blanks never erase a target value. The
frontend uses `eligibleSources` and `defaultSourceId` in `src/features/players/rosterCopy.ts`
to handle latest-source selection and ties. `BulkRosterCopy` previews the
directory and its source rows without writing data. `DirectoryChange::CopyRoster`
submits the included rows in one transaction using the same row validation and
field-copy logic as the single-player command. Existing members are excluded
from the preview's selection. If the source or target membership changes
before confirmation, the transaction aborts and the copy dialog refreshes
the preview. Empty field selections add a membership with blank season
details.

## Match roster selection and availability

[`004_match_availability.sql`](src-tauri/migrations/004_match_availability.sql)
adds an availability flag to match-roster rows. Existing dated databases
upgrade in place; existing match-roster members start available. Match
creation validates the submitted player IDs against the season roster and
captures their jersey and position before creating Set 1.

The roster editor compares its starting snapshot with current data and
updates availability and match-specific details in one transaction. Removing
a player keeps their roster row and any existing player-set rows. Adding
or re-enabling a player assigns them to the open set if needed; new sets
are seeded with the available players only. Earlier player-set membership
is not backfilled. A match roster is independent of lineup and participation.

Recorder displays off-roster set players for direct correction. Routine
actions also check availability in the database write transaction so a
stale window cannot record a new action after removal. The availability
check is not applied to direct corrections or session Undo/Redo.

## Record removal and archiving

[`005_record_removal.sql`](src-tauri/migrations/005_record_removal.sql) adds
the player archive flag and monotonic IDs for seasons, matches and players.
The sequences start from the existing IDs during migration so stale controls
and history references cannot point to a replacement record after deletion.

`remove_record` runs in one transaction. Match deletion removes its set and
match data, including resume pointers and history. Season deletion applies
the same match cleanup within the transaction and removes only that season's
memberships; it retains player profiles. Player deletion removes that
player's counts, notes and memberships without changing the other players'
rows. Removing a season membership affects only that association and its
season details. Archiving changes selection eligibility, not existing match
rosters or recorded stats.

Permanent player deletion erases individual entries and removes the player's
identity and changes from any shared row. The other side remains visible;
the erased side is labeled **Deleted player**.

## Match Review

`review_match` reads one match's sets and raw recordings in a single SQLite
read transaction. It does not change the last-opened recording set. Recorder
and Review share the same recording query and statistical formulas. Review
keeps its selection by set ID, reloads the snapshot when opened, and uses the
selected sets for combined and per-set views. `src/features/review/reviewStats.ts` groups
players by stable ID and sums counts before calculating any rate. No totals or
rates are saved. Entry history is read in the same snapshot and uses the same
set selection, with match-level deletion receipts under **All sets** only.

## Recording entry history

[`006_entry_history.sql`](src-tauri/migrations/006_entry_history.sql) preserves
existing counts and set-management history. New entries have stable IDs,
operation types and per-player changes. Counts remain authoritative; no
entries are synthesized for older counts.

New actions increment one counter. Raw-count edits compare the previous cell
value and record the replacement without linking it to an earlier action.
A linked correction targets an effective action or correction in
the same set and moves one count from the current source to a new player,
outcome or both. Both sides and the link commit in the same immediate SQLite
transaction. The active end of the correction chain can change when a
correction is undone or redone.

Schema v13 removes the retired bulk reclassification entries and their
associated Undo/Redo entries. Saved counts are unchanged.

Undo/Redo stacks are in app memory per set. For statistical changes, they
hold entry IDs and move only after the database compares the affected values
and commits both the edit and the Undo or Redo history entry. Notes remain
undoable in memory and are outside entry history, along with set completion.

`recent_history` reads up to 12 saved statistical entries for the active set.
It uses the same entry and player-change reader as Match Review, limiting
the entries before joining player details. Record fetches it when the log
opens or the set changes, and refreshes it only after a save returns a
history entry ID. Failed saves and unsaved changes never enter the log.

## Player reporting

`player_report` reads saved counts and participation for all matches or the
requested seasons in one SQLite statement. It does not load entry history
or change the active recording set. `src/features/players/playerReport.ts`
groups observations by player and match, then uses the shared statistics
formulas for scope totals and trends. A peer reference averages or takes
the median of defined player values after each player's statistics have
been calculated. The summary and comparison share the report and chart code.

[`008_results_and_preferences.sql`](src-tauri/migrations/008_results_and_preferences.sql)
stores optional results, preferences, and the selectable role catalog. SQLite
views derive set and match results from completion status, score data, and
overrides. The reporting query uses those same views, so changing a result
updates report filters without changing recorded counts.

[`009_season_match_numbers.sql`](src-tauri/migrations/009_season_match_numbers.sql)
assigns display numbers in original creation order within each season and
keeps a per-season counter for new matches. Internal match IDs remain stable
for links and recorded data. The player-report read includes set identities
even where there is no player-set row, so participation totals use the
team's complete in-scope set list.

[`010_set_lineups.sql`](src-tauri/migrations/010_set_lineups.sql) adds
per-set lineup snapshots and their occupied court positions. The court
reads the latest arrangement, skipping starting snapshots from older
previews. Lineup writes compare the current revision and save positions
in one transaction. Roster changes append a vacancy when an assigned player
becomes unavailable. Court changes do not create statistical observations;
an available bench player without a set row is included in Record and
gets a row when an actual statistical edit requires it.

[`011_role_abbreviations_and_rotation.sql`](src-tauri/migrations/011_role_abbreviations_and_rotation.sql)
adds optional unique role abbreviations and marks rotation snapshots.
Both rotation directions derive the new positions from the persisted
lineup after checking the revision. The card resolves abbreviations against
the match position label without changing the match snapshot.

[`012_lineup_swap_undo_and_role_colors.sql`](src-tauri/migrations/012_lineup_swap_undo_and_role_colors.sql)
adds role colors and a reference from a court/bench swap to the preceding
lineup snapshot. Undo checks the current lineup revision and the availability
of players before restoring the positions in a new snapshot. Recorded
actions never update the lineup revision.
