# Decision register — R01
All 58 questionnaire answers below were explicitly approved by the project requester. End-user validation is separate. IDs are stable references; the wording is condensed without changing intent.

## Round 1 — Initial requirements (10)
| ID | Approved option |
|---|---|
| R1.01 | C — Record live and from video |
| R1.02 | B — Coach/player with other responsibilities |
| R1.03 | D — Improve recording, organization and analysis equally |
| R1.04 | A — Persist per-player totals per set |
| R1.05 | A — Specific end user and team |
| R1.06 | C — Windows and macOS |
| R1.07 | A — Local data, manual exports/backups |
| R1.08 | C — Start fresh, Excel export compatible |
| R1.09 | C — Review/redesign statistical definitions with end user |
| R1.10 | A — Full spreadsheet replacement in first usable release |

## Round 2 — Recording workflow (10)
| ID | Approved option |
|---|---|
| R2.01 | C — Hybrid action controls and editable statistics grid |
| R2.02 | C — Mouse, trackpad, keyboard shortcuts |
| R2.03 | B — Meaningful actions update related counters automatically |
| R2.04 | C — Automatic score/rotation tracking and separate manual entry |
| R2.05 | B — Optional starting lineup/substitutions |
| R2.06 | A — Incomplete observation allowed |
| R2.07 | C — Direct editing plus undo/redo |
| R2.08 | A — One flexible live/video interface |
| R2.09 | A — Manually complete sets; optional warnings |
| R2.10 | A — Completed sets freely editable |

## Round 3 — Statistical specification (10)
| ID | Approved option |
|---|---|
| R3.01 | B — Six counters separating IS/OOS attack outcomes |
| R3.02 | A — Serve and receive averages on 0–3 scale |
| R3.03 | A — Serve error weight 3 |
| R3.04 | A — All serves, including aces/errors, in percentage denominators |
| R3.05 | A — Assists and setting errors only |
| R3.06 | A — Preserve dig definitions/formula |
| R3.07 | A — Preserve five block categories and positive contribution formula |
| R3.08 | B — Allow unclassified attack outcome |
| R3.09 | A — Dash when denominator zero |
| R3.10 | A — Existing metrics plus inexpensive useful derived metrics (rotation differential, context-specific hitting) |

R3.01 + R3.08 imply nine attack counters (three outcomes × three contexts), not six. This is a necessary interpretation of approved requirements, flagged for end-user confirmation.

## Round 4 — Team/competition (8)
| ID | Approved option |
|---|---|
| R4.01 | A — One team per database |
| R4.02 | A — Persistent player directory, season rosters |
| R4.03 | A — Default position, optional set-specific override |
| R4.04 | A — Tournament or standalone match in season |
| R4.05 | A — Separate repeated encounters; combine only in reporting |
| R4.06 | A — Use season roster by default; optional exclusions |
| R4.07 | A — Create sets as needed; no predetermined match format |
| R4.08 | A — Optional participation; distinguish DNP from recorded zero |

## Round 5 — Reporting/export (10)
| ID | Approved option |
|---|---|
| R5.01 | A — Reusable statistics interface with scope/category filters |
| R5.02 | A — Season, tournament, match, set, opponent, player, position filters |
| R5.03 | A — Full table and focused category views |
| R5.04 | A — Totals, derived metrics, per-set counts when participation known |
| R5.05 | A — Simple comparisons, trends, rotation charts |
| R5.06 | A — Consolidated filtered Excel sheets retaining information |
| R5.07 | A — Calculated value snapshots and definitions |
| R5.08 | A — Set, match, tournament and season exports |
| R5.09 | A — Player-set notes plus optional set/match/tournament notes |
| R5.10 | A — Manual full-database backup and restoration via app |

## Round 6 — Architecture/UI (10)
| ID | Approved option |
|---|---|
| R6.01 | A — Tauri 2, React, TypeScript, SQLite |
| R6.02 | A — Matches, Roster, Recorder, Statistics, Settings |
| R6.03 | A — Player selector, visible actions, editable grid, optional match state |
| R6.04 | A — Default shortcuts with simple customization |
| R6.05 | A — Keep selected player until explicitly changed |
| R6.06 | A — Score independent of player statistics |
| R6.07 | A — Simple optional lineup/replacements, no substitution-rule enforcement |
| R6.08 | A — Session undo/redo; editable totals persist |
| R6.09 | A — Compact desktop UI, light/dark themes |
| R6.10 | A — Incremental delivery; early recorder testing |

## Cross-cutting user instructions
- R2 notes: avoid unnecessary expansion; simple and straightforward.
- R3 notes: document every decision/change differing from source material for checking with end users.
- No implementation in this documentation task.

## Provisional implementation choices
| Topic | Proposal / disposition |
|---|---|
| Database schema | See ARCHITECTURE; names/types subject to implementation review |
| Supporting libraries | Vite, Vitest, ExcelJS, Recharts are proposed, not separately approved |
| Shortcut mapping/theme/layout | Test with operator; defaults provisional |
| Player participation | Three states; recording positive counts implies played; unknowns not silently counted as DNP |
| Rotation | Preserve source six numbered serving-role labels; verify progression and lineup convention |
| Points | Preserve K + ace + kill block (verified source); distinct from team score |
| Blocking overlaps | Keep contribution ratio; clarify credit policy with operator |
| Missing coverage | No guessed stats; simple optional warning/annotation, no completeness requirement |
| Export sheet set | Consolidated proposal; verify with end user |
| Distribution | Build/test both platforms; signing and distribution arrangements TBD |

For any change, append date, decision ID, old/new behavior, source evidence if relevant, rationale, approval state, test impact, and end-user confirmation. Never silently substitute a different formula.

## Post-R01 match workspace

Approved by the requester on 2026-12-28. Operator validation is pending.
These decisions supersede R01's prohibition on durable entry history (including
SC15 in the original workbook comparison). The statistical formulas are unchanged.

| ID | Decision | Acceptance |
|---|---|---|
| M3.01 | A match opens in Recorder at its last-used set, across restarts. Review is separate, defaults to **All sets**, and does not change the active recording set unless the operator opens a set in Recorder. | Return from reviewing Sets 1 and 3 to the same recording set. |
| M3.02 | Manage sets in Recorder. Set numbers are unique positive integers within a match, editable without changing identity. Add defaults to the lowest unused number with an override. Completion is reversible and does not lock counts. | Renumber a set, reuse its old number, and confirm neither operation moves the original counts. |
| M3.03 | Confirm permanent deletion of a set. Remove its data and entry history, keeping only a match-level deletion receipt. Open the next set by number or the previous if no next set; an empty match remains usable. Set management is outside Undo. | Deleting Set 2 from Sets 1–3 opens Set 3; a replacement Set 2 neither inherits data nor shows the old receipt. |
| M3.04 | Keep a durable, visual history of committed recording changes and set creation/renumbering. Keep per-set aggregates authoritative and Undo/Redo session-only. Notes and completion changes are outside entry history. Do not invent entries for older totals or imply rally/video order. | Refresh or restart and see committed entries; rejected writes leave no entry. Set selection filters totals, breakdown and history together. |
| M3.05 | Keep explicit correction links. Show superseded and undone entries and the latest effective result. Direct totals edits have before/after values without assigning them to earlier entries. A linked transfer uses current counts and commits both players' changes together. | Correct Alex → Jordan → Casey, undo the last move, and see Jordan active. Reject a transfer without enough source count and leave both totals and history intact. |
| M3.06 | Use visible controls for short choices and a scrollable table region. Keep history recognizable without relying on color; choose its layout after testing realistic examples. | An operator can identify which attribution is current, why a total changed, and which sets contribute, using keyboard as well as pointer controls. |

### Recorder workspace trial follow-up

The requester confirmed the workspace worked in their trial. The
[follow-up stories](REQUIREMENTS.md#stories-from-the-recorder-workspace-trial)
cover these decisions:

- Removing a player from a roster, archiving a player, and permanently
  deleting a player are distinct actions. Destructive deletion requires
  confirmation. Deleting a match removes its sets and their data and
  history; deleting a season also removes its competitions and memberships,
  while keeping reusable player profiles. Permanently deleting a player
  removes their recorded statistics and changes historical team totals;
  the confirmation must explain this. Other players' recorded counts stay
  intact. Retain the surviving side of shared history entries, using a
  neutral **Deleted player** label wherever the removed player was involved.
- Provide a player directory screen. Keep name and general notes on the
  player profile. Optional jersey, volleyball position, team role, and
  academic or program year are season details.
- Support copying all or selected season details within the same database:
  for one player, a group from one source season, or a group using different
  per-player source seasons. Require an editable start date when creating a
  season. A different season with a start date on or before the target's
  is eligible if the player belongs to it. Default to the most recent
  eligible season per player. If several sources tie for latest, use an
  explicitly selected shared source when the player belongs to it; otherwise
  ask for a source for that player without blocking the other rows.
  A bulk table previews the proposed source and values, supports selection by
  player and field, and shows players with no eligible prior season as
  unavailable. When using a shared source season, someone with no entry
  in that season defaults to their latest eligible source and can use
  another eligible source or be excluded. Bulk adding skips existing target
  members. Copying selected fields into an existing membership is a separate
  action with an explicit replacement preview. Copy the year value as
  shown; do not auto-increment it or clear an existing value with a blank
  source field. Later date edits change copy eligibility for future operations
  without changing details already copied. This is not spreadsheet import
  or a copy of recorded match statistics.
- Existing prototype data is test data. Breaking changes may require a fresh
  database; maintaining compatibility or preserving undated seasons is not
  required until the prototype rules settle. Do not invent season dates or
  silently erase test data on startup; document the explicit reset.
- Preselect the full season roster during match setup and let the operator
  exclude players before recording. After recording starts, removing a
  player from the match roster removes them from new entry choices, but
  earlier records remain visible and correctable. The player can be added
  back. Snapshot jersey and position when a player is added to a match,
  with an explicit way to correct a match's details. Editing or copying the
  season roster does not rewrite earlier matches.
- Rotation tallies are manual, superseding the automatic rotation portion
  of R2.04. Hide rotation details by default and remember visibility per
  match. Hiding doesn't change saved data. Score and player-stat entry
  don't change rotation tallies. No formula changes are proposed.

### Season, player and match navigation follow-up

- Make the season name and start date directly editable through a visible
  **Edit season** action. Provide a visible **Edit details** action on each
  season-roster row and on the player's summary. Name and general notes
  belong to the player profile; jersey number, volleyball position, team role
  and year belong to the selected season membership. Editing season details
  preserves existing match snapshots.
- A player profile requires a first name; middle and last names are optional.
  This supports players with one name and players whose full name is
  unknown. Preferred position is an optional profile field. It is
  independent of the position on a season membership or match roster.
- Separate viewing, creating, and editing. Keep roster and player summary
  views read-only, with explicit actions opening dedicated edit screens
  with Save and Cancel. Create seasons, players, matches and sets through
  explicit actions that open their own forms. Return to the originating
  view and distinguish player profile fields from season-specific
  fields in the editor. Make stored fields editable through their relevant
  workflow; calculated statistics change through their source records.
  Use visible actions and clear labels for routine tasks. Remove persistent
  task instructions where the controls already communicate the action. Show
  dialogs, warnings and errors in response to actions. Remove superseded
  interfaces and label their destinations as work in progress if the
  replacement functionality is still pending.
- The season roster is a table with player information and statistics.
  Selecting a player opens a detailed summary that uses charts and other
  visual indicators where appropriate. The summary offers a mean or median
  reference using other players with recorded data in the same scope, with
  each player weighted equally. Compute each player's rate from their summed
  counts before calculating the reference. This does not change team rates.
  Exclude missing and undefined values and include genuine zeros. Display a
  dash for unavailable values; omit a reference line when there are no
  defined peer values. Default to counts per played set and offer count
  totals. For counts per played set, sum and divide using only that
  player's sets marked played; show a dash if none is marked played. A
  missing row implies neither played nor DNP.
  Show category-based charts and a match-by-match trend for a selected
  statistic. Keep unlike units on separate scales and show attempt volume
  alongside rates.
- Reporting defaults to the selected season and also supports a selection of
  seasons or all recorded data. Combine selected seasons by player identity
  before calculating metrics. The roster still represents membership in the
  season being managed; the reporting scope changes the statistics shown.
- The season roster opens in **Roster details**. Its **Statistics** view
  uses the same season scope, category, count display, outcome filters,
  and participation rules as player reports. Keep current roster members
  in the table even if they have no data for the filter. Opening a player
  from the statistics table carries those report settings into the summary.
- **Compare** opens a separate page with the originating player preselected
  and carries over the reporting scope. Allow any number of players, using
  the same metric definitions and scales, with distinct player colors where
  appropriate. Eligible players include former or archived players with
  recorded data in scope. By default the comparison mean or median includes
  every eligible player with a defined value, including displayed players.
  The reference uses its own dialog and selection. For position or team-role
  references, qualify observations against the player's assignment in each
  match's season before aggregating, then weight each defined player value
  equally. Changing the players shown does not change the benchmark.
- Use a coherent color scheme and smooth visual transitions for changes
  such as switching the player shown in the summary. Honor reduced-motion
  settings and identify players by name as well as color in both themes.
- Use visible match-sidebar options for **Record**, **Raw counts**, and
  **Match Review**. Record and Raw counts share the active set, set controls,
  save status and Undo/Redo. Record contains action entry, action shortcuts
   and notes; Raw counts contains the editable grid.
  Show derived statistics in Match Review. Use tabs to switch sets and
  separate dialogs to create or renumber a set.
  Match Review keeps its own set selection and changes the
  active set only when the user explicitly opens a set in Recorder.

### First operator prerelease

- Include a visual overhaul before sharing the GitHub prerelease with the
  operator. Give the app a consistent visual identity across setup,
  recording, review, and reporting. Preserve the separation between viewing,
  creating, and editing.
- Keep the first trial focused on recording and reviewing a real set. The
  visual pass should improve hierarchy and readability without adding
  steps to common recording tasks.

### Season rosters, results, and preferences

- **Matches** is the season workspace. Its roster can add existing players,
  create a new player, and copy a season roster through separate actions.
  **Players** is the season-independent directory.
- Track scores and results by default for new matches, with a match-level
  opt-out. A set can be completed without a score or winner. Enter a score
  to calculate the set winner, or choose the side explicitly. A completed
  match calculates sets won and the result from completed sets with known
  winners. An equal tally is a tie. If some set results are unknown, the
  automatic match result stays unknown. The operator can override the set
  tally or the resulting winner. Results use text as well as color.
- Player reports can filter by our team's set and match outcomes. These are
  independent filters; an unknown outcome is distinct from a tie or loss.
- **Settings** groups theme, interface size, animation, sound, keybindings
  and roles. Respect the system's reduced-motion setting. Sound feedback is
  optional and silent by default.
- Volleyball positions and custom assignments use an editable role list.
  Standard entries are suggestions, with the same add, rename and remove
  controls as custom entries. Renaming updates current player and season
  assignments; removing a choice preserves existing assignments. Match
  position snapshots stay unchanged.

### Report visualization and season match numbers

- In single-player reports, use a red-to-green assessment relative to the
  selected peer reference only for measures with a defined favorable
  direction. Lower serving averages and error measures are favorable;
  higher hitting, receiving, and success measures are favorable. Workload
  measures are neutral. Use player-specific colors for multi-player
  comparison, not as an assessment of performance.
- For each statistic, the bar scale runs from the lowest to highest defined
  player value in the current scope. Center a reference box on the mean or
  median, extending 25% of the reference's absolute value in each direction
  and clipping at the scale edges. A zero reference has a marker at zero.
- Display stable match numbers starting at 1 in each season. Number
  existing matches in their original creation order within each season;
  deleting a match does not renumber other matches or reuse its number.
- Player participation summaries count matches and sets marked played out
  of the team's matches and sets in the current reporting scope. A match
  counts as played when the player played at least one included set.

### Settings navigation and role management

- The Settings gear opens **Graphics & audio** by default. Its preferences
  preview immediately and persist only on Save. Switching sections preserves
  drafts, and leaving Settings without saving asks before restoring the
  previously saved preferences.
- **Players → Manage roles** is the primary entry. Settings links to the
  same editor, and player creation and editing can open it without dropping
  their drafts. A renamed selection follows its new label; a removed
  choice keeps its last selected label. Volleyball positions and team roles
  have separate catalogs. Team roles describe a player's season assignment
  and have a name only; they do not change the court lineup or participation.
- A volleyball position may have an optional short name. The default position abbreviations
  are S (Setter), OH (Outside hitter), OPP (Opposite hitter), MB (Middle
  blocker), and L (Libero). Full names and nonblank short names must each
  be unique, ignoring case. A duplicate attempt is rejected and explained
  in a dialog without clearing the draft.
- Default position colors are blue for Setter, purple for Opposite hitter,
  orange for Outside hitter, red for Libero, and green for Middle blocker.
  The position editor can change the color independently of the position name.
- Use motion to show control feedback and the active workspace. Follow both
  the app's motion preference and the system's reduced-motion preference.
- Display jersey numbers inside a jersey silhouette, including in editable
  jersey fields. Use graphics alongside readable names and labels.

### Visual lineups (approved for development)

- Record shows an overhead half-court by default, even with all positions
  empty. Show the net, court markings, named player circles, and a clear
  selected-player highlight. Hiding the court leaves roster-based recording
  available. Clicking an available player, on court or on the bench,
  selects them without moving them or changing participation.
- Court and bench players use the same card: jersey and name inside, with
  the role badge attached outside the bottom edge. Court positions keep their numbers. An omitted
  short role name falls back to the full name with overflow ellipsis.
- A set's current lineup allows vacancies. A new set starts empty and may
  copy the previous set's final positions, skipping unavailable players.
  The court is a visual aid for tracking positions and selecting players.
  There is no separate starting-lineup workflow (supersedes that part of R2.05).
- The bench contains available match-roster players without a court
  position. When a player becomes unavailable, vacate their current
  position without changing historical lineup entries or stats. Restoring
  availability puts them on the bench.
- **Edit lineup** allows drag or select-and-place, including by keyboard.
  Alt+drag is a shortcut. An occupied slot swaps players; a vacant slot
  accepts a player; moving to the bench leaves a vacancy. Invalid drops do
  not save. Each valid move saves immediately; **Done** exits edit mode.
- Clockwise and counterclockwise controls turn all six positions, including
  vacancies, and keep the same player selected. The current arrangement
  reopens with the set. Moving or turning cards does not edit scores,
  player counts, participation, or manual rotation tallies.
- The latest court/bench swap can be reversed from a toast or the court
  toolbar. Recording and reopening the set do not clear that option.
  Another lineup change supersedes it; lineup undo never changes the
  player credited for a recorded action.
