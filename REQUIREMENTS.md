# Functional and non-functional requirements
**Status:** Approved baseline from DECISIONS.md; detailed operational defaults are proposed where marked.

## Product and scope
- Windows and macOS installed desktop app; fully usable offline. One team per database; no accounts or network services.
- One flexible workflow for live observation and retrospective external-video review. Operator may have coaching/playing responsibilities; brief interrupted sessions are normal.
- Replace player and rotation spreadsheets, organization, reporting and Excel export in the first complete release. Stabilize recording and reporting before implementing export. Start fresh; no import of historical spreadsheets.
- Persist per-player/per-set and per-rotation/per-set aggregates as the source of truth. Keep a separate history of committed entries and corrections for review; it is not a rally log.

## F1 — Roster and hierarchy (R4)
- Persistent player directory with stable identity; season membership, optional default jersey/position, notes; historical identity must survive roster changes.
- A season requires an editable start date and contains competitions (optional grouping) and standalone matches. Match opponent/date, optional stage and notes; separate encounters even against same opponent. Create sets on demand; no required best-of format.
- Default season roster available for match with optional exclusions; optional position override per set.
- Optional participation states: played, DNP, unknown. Record positive stats implies played; resolve contradictory DNP with explicit correction. Unknown must not imply absence.
- Minimal setup; optional dates/location and lineup may be omitted. Keep earlier records accessible when players leave roster.

## F2 — Recording (R2, R6)
- Hybrid: select player, keep selection, visible categorized actions, editable raw totals and derived read-only metrics. Mouse/trackpad and configurable shortcuts.
- Actions increment corresponding raw counters; totals/averages recomputed. An attack outcome updates one context/outcome counter and all dependent derived metrics automatically.
- Direct correction and session undo/redo for player counts, rotation/score and related changes. Entry history survives restart; undo/redo does not.
- Score tracking is optional and independent of player statistics. Rotation details are optional and edited manually. A score change must not advance a rotation or change its tallies.
- Optional visual lineup and simple replacements; no enforcement of volleyball substitution rules. Never require a lineup before recording.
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
- XLSX snapshots for selected matches, selected match groups, selected seasons, or all recorded data. Include each qualifying record once. Consolidated, filterable sheets preserve raw and derived info, score/rotation (if known), notes, participation, hierarchy identifiers and statistical definition/version. Values, not external recalculating workbook formulas.
- Manual backup and restore of all saved volleyball data, distinct from report export. Validate the file and explicitly confirm replacement. Exclude local preferences and shortcuts from backups and preserve them on restore.
- Source workbooks are references only; never overwrite or require Excel installed.

## NFR
- Responsive during live recording on ordinary laptops; no network dependence. No modal on routine entry; immediate feedback. Scrollable/keyboard-accessible grids, visible focus, readable abbreviations and light/dark themes.
- Local durable writes atomic; failed write not shown as saved. Restore/deletion guarded; no silent data loss. Until the prototype rules settle, existing test databases may be reset for breaking schema changes; compatibility with those databases is not a prototype gate.
- One centralized calculation implementation; automated tests for every formula and edge case. Numeric counts nonnegative integers, derived values never separately persisted.
- Keep code modular, dependency-light, and maintainable; no distributed architecture.
- Confirm Windows and macOS builds early; release requires testing both.
- No telemetry by default (proposal consistent with offline scope).

## Explicitly excluded
Cloud/sync/accounts/collaboration, multiple-team admin, mobile/web release, video playback/processing, rally reconstruction, full rules engine, opponent-player tracking, scheduling/bracket system, predictive analytics, historical spreadsheet migration, personnel/attendance management. Configurable statistics and recording actions, including a possible formula editor, are deferred until after the first complete release; see [#26](https://github.com/mattthewja/volley-recorder/issues/26).

## Acceptance
See IMPLEMENTATION_PLAN.md for milestone gates and END_USER_VALIDATION.md for statistical/user workflow confirmation. The release is complete only when a real set can be recorded and corrected, reports match independently computed expected values, backups restore, XLSX opens correctly, and both desktop platforms are tested.

## Stories from the Recorder workspace trial

The requester confirmed the current Recorder workspace works in their trial
and raised the following needs. See the [decision register](DECISIONS.md#recorder-workspace-trial-follow-up)
for the approved rules and remaining choices.

| Story | Rule or acceptance example |
|---|---|
| **Manage records:** As an operator, I want to remove a player, season, match or set that was created by mistake, so unwanted records don't clutter the app or distort reports. | Distinguish removing roster membership, archiving a player and permanent deletion. Confirm permanent deletion and identify what will be removed. Deleting a season removes its matches, competitions and memberships while preserving reusable player profiles. |
| **Identify players:** As an operator, I want a player directory screen where I can review and edit a player's profile and season details, so I can tell players apart and know their role in the team. | Keep name and general notes on the stable player profile. Store optional jersey, volleyball position, team role and academic or program year on season membership. Position and team role are separate. |
| **Copy roster details from prior seasons:** As an operator setting up a season, I want to reuse all or selected details from existing season memberships for one player or a group, so I don't have to enter the same information again. | For one player, offer the copy dialog only when there is an eligible source. For a bulk copy, show a preview table with players as rows and fields as columns. Allow all, row, column and individual selections. Show players without an eligible source as unavailable. Default each player to their most recent eligible membership in a different season dated on or before the target's start date. Allow a shared source season and let unavailable-from-source players use their latest, another eligible season, or be skipped. |
| **Choose a match roster:** As an operator, I want to choose which players are available for a match, so Recorder offers the players I can actually record. | Preselect the full season roster in match setup and let the operator remove unavailable players from the selection. Allow later edits without removing previously recorded stats. A match roster and a lineup are separate; recording does not require a lineup. |
| **Show rotation details on demand:** As an operator, I want to reveal rotation details when I need them, so I can enter rotation observations without crowding basic recording. | Hide manual rotation details by default and remember the visibility setting per match. Hiding preserves the saved tallies. Recording points or player actions must not advance rotations or change those tallies. |

## Stories from the season and player workflow follow-up

| Story | Acceptance example |
|---|---|
| **Edit season information:** As an operator, I want to fix the name or start date of an existing season from its visible edit action. | Open **Edit season**, rename a season and change its date, then return to the same season with its roster and matches intact. |
| **Browse the roster and edit a player:** As an operator, I want to browse a table of the season's players and statistics, then open a player summary or explicitly edit their details. | Both the roster row and the player summary offer an edit action. Change a player's jersey and year for the chosen season; an existing match keeps its recorded jersey. |
| **Compare the season roster's statistics at a glance:** As an operator, I want a sortable table of my season roster's recorded stats and participation. | Switch from **Roster details** to **Statistics**, filter the scope and outcomes, and sort by a measure. The roster membership stays the same; unavailable stats show a dash. Opening a player carries the table's reporting settings into their summary. |
| **Record a known player name and preferred position:** As an operator, I want to add a player using the name I know and record their preferred position when available. | Save a first name alone, then add or clear middle and last names in **Edit details**. Set a preferred position that differs from the player's season position; both are visible in the player summary and existing match positions stay the same. |
| **Review a player's statistics:** As an operator, I want a detailed visual summary so I can see a player's performance and reference it against a mean or median. | View one season, selected seasons, or all recorded data. Toggle between equally weighted peer mean and median. A match without a defined value leaves a gap in the trend. Show attempt volume and smooth transitions when switching players. |
| **Compare players:** As an operator, I want a separate comparison page where I can compare as many players as needed. | Choose **Compare** from a player summary, carry that player and reporting scope over, and add more players without a fixed cap. Include eligible archived players, keep selections when changing scope, and distinguish players by name and color on the same scale. |
| **Switch between recording and raw counts:** As an operator, I want separate views so I don't have to scroll past recording controls to edit a total. | Open **Raw counts** from the sidebar and return to **Record** at the same set. **Match Review** retains its separate set filters. |
| **Switch and manage sets:** As an operator, I want set tabs for navigation and separate create and edit actions. | Switch tabs without seeing editing fields. **+ New set** opens a dialog with the next available number suggested. **Edit set…** opens a separate dialog; renumbering keeps the set's recording and history. |
| **Review derived statistics:** As an operator, I want derived statistics in the review workspace so the Record page remains focused on entry. | Open **Match Review** for derived metrics and switch back to **Record** at the same set. |

See [approved workflow decisions](DECISIONS.md#season-player-and-match-navigation-follow-up).

## First operator prerelease

| Story | Acceptance example |
|---|---|
| **Recognize where I am and what I can do:** As a first-time operator, I want a cohesive, readable interface so I can start recording and review results without hunting for controls. | From the season and roster screens, open a match, identify the active set and selected player, record with mouse or keyboard, and switch to Match Review. Navigation, selected states, focus, charts, and save feedback are clear in both themes at laptop sizes. |

## Stories from the visual preview review

| Story | Acceptance example |
|---|---|
| **Choose a season from the start page:** As an operator, I want to see my seasons and all players before opening a season workspace. | Start on **Seasons** with a sortable season list and the shared **All players** directory. Open a row to work in that season. Create a season from the overview only. |
| **Manage membership from the season:** As an operator, I want to add existing players or import a roster without leaving the season. | Use **Add players → Add existing players…** to select players and optionally import season details from a source chosen for each player. Use **Roster options → Import season roster…** for automatic source selection and bulk field choices. The Players directory has no current-season selector. |
| **Record optional results:** As an operator, I want to complete a set or match with as much result information as I know. | Complete a set without results or enter scores and a winner. Complete the match to calculate a win, loss, or tie from known set winners, or override it. Opt out for a match without blocking recording. |
| **Review by result:** As an operator, I want to compare player performance in won and lost sets or matches. | Set and match result filters can be combined. Changing a result updates subsequent reports without changing recorded statistics. |
| **Adapt the interface:** As an operator, I want one Settings destination for appearance, motion, interface size, sound feedback and keybindings. | Change preferences, restart, and see them still applied. Switch match views with motion on or off; sound feedback can be muted. |
| **Reuse roles:** As an operator, I want to select standard and custom roles rather than retype them. | Add “Serve Substitute,” select it for a player, then rename or remove it. Standard roles can be managed the same way. |
| **Interpret performance against peers:** As an operator, I want to tell which player statistics are favorable relative to peers. | A lower serving average and a higher hitting average than the peer reference both show favorable feedback. Each bar uses its observed range and shows a ±25% reference band. Multi-player comparison still distinguishes players by name and color. |
| **Identify matches within a season:** As an operator, I want match numbers that make sense for the season I’m viewing. | The first match in each season is Match 1. Deleting Match 2 does not change the number of Match 3. |
| **See player participation:** As an operator, I want to see how many matches and sets a player played out of the selected totals. | A player who played one set in a three-set match shows 1 of 1 matches and 1 of 3 sets played. Filters change both the count and the team total; DNP and unassigned sets never count as played. |

## Settings and visual lineup follow-up

| Story | Acceptance example |
|---|---|
| **Find settings and manage roles:** As an operator, I want clearly separated settings and role management where I work with players. | Preview Graphics & audio changes immediately, then save or discard them. Switch between sections without losing drafts and use the shared role editor without losing unfinished player edits. |
| **Recognize jersey numbers at a glance:** As an operator, I want jersey numbers shown inside a jersey so I can distinguish them from names, IDs, and stats. | A saved jersey `02` appears inside a jersey in the season roster, Record, and Match Review. Editing shows the value inside the same shape and preserves the leading zero. |
| **Record from a visual lineup:** As an operator, I want to see and select players on an overhead half-court or bench without being required to enter a lineup. | An empty set shows the court and available bench players. Selecting a player highlights them and routes existing recorder actions to them. |
| **Rotate and correct the lineup:** As an operator, I want to rotate, swap positions, and bring players in and out visually. | Rotate turns occupied and vacant positions clockwise, and Counter-rotate reverses it in one step. Court and bench changes are visual only, leave saved stats intact, and the current positions survive reopening. |
| **Identify players from the lineup:** As an operator, I want court and bench cards to show who's there and what position they play. | Both cards show jersey and name inside a circle, with the position at its edge. A blank abbreviation uses the full position name with ellipsis where necessary. Saving a duplicate role name or abbreviation shows an explanation while retaining the draft. |
| **Undo a mistaken court/bench swap:** As an operator, I want to correct the displayed lineup even after recording another action. | Swap players, record a stat, and undo the swap from the court after the toast expires. Player positions are restored while the recorded stat, player credit, and recording history stay intact. |
| **See recent actions while recording:** As an operator, I want to confirm the last few saves without leaving Record. | Open the log without moving or replacing the court or recorder controls. Saved actions, corrections, and undo/redo appear newest first with labels and colors, and keyboard recording still works. |

See the [approved visual lineup decisions](DECISIONS.md#visual-lineups-approved-for-development).
