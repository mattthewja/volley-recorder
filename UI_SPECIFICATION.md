# UI specification — desktop workflow
Approved navigation: Matches, Roster, Recorder, Statistics, Settings. Compact clean desktop layout, light/dark themes. Wireframes and key assignments are provisional; usability validation determines final arrangement.

## Matches (default landing)
- Persistent season selector; recent/in-progress set resume, clear status.
- Browse competition groups and standalone matches; expand to encounter and set.
- New match: opponent required; season selected; competition optional; optional date/stage/notes. Use season roster by default, optional exclusions. Open Set 1 on creation and resume the last-used set on later visits. No lineup/match-format setup barrier.
- In match setup, preselect the full season roster and allow quick exclusions.
- Open the match to correct an earlier set. Set creation, renumbering, completion, reopening and deletion belong in Recorder.

## Roster
- Player directory and season roster; add/edit/archive, jersey and position optional. Distinguish identity from season membership. Preserve historical records.
- Distinguish **Remove from season roster**, **Archive player** and
  **Delete player permanently**. Confirm removal of season details or
  permanent deletion and describe the scope. Archived players can be
  found and restored with **Show archived players**.
- Match-specific availability in match management, not a second player directory. Set position override and optional participation in recorder.
- In the Players screen, preview a season-roster copy before applying it.
  Show the target, each player's source season and the source field values.
  Keep existing target members and players without a valid source visible
  with the reason they are unavailable. Allow selection by player, field
  column and individual cell.

## Recorder — highest usability priority
```
Match / Set | score controls (optional) | rotation / serving state | save status
Player list (selected stays) | visible categorical action buttons
Optional lineup/replacement | attack matrix: IS / OOS / unknown × kill / continue / error
                            | serve 0/1/2/3/error; receive 0/1/2/3
                            | setting, digging, blocking controls
Editable set stats table (full or category) | derived metrics read-only
Set notes | player notes | rotation totals / manual entry | Undo / Redo | Complete set
```
- No action category dropdown required before recording. Show selected player prominently; choose a player via mouse or keyboard then one action activation. Keep selected player until explicitly changed; if no valid selected player, block action with clear inline cue.
- Record visual feedback (e.g. last action + player and changed count); do not use blocking dialogs for routine entry. Action buttons identify actual outcome; do not confuse ace with receive 0.
- Grid raw counts editable, derived totals visually differentiated; attack matrix accessible for correction. Commit nonnegative integers; cancel invalid edits; support clear reset to 0 explicitly. Do not edit derived totals directly.
- Optional scoreboard separate from player recording. Explicit Our point / Opponent point. Use a labeled show/hide control for the manual rotation table. Unknown score/rotation is allowed; recording a point must not change rotation tallies.
- Optional visual lineup and simple replacements; players without a court
  position remain selectable. Participation is Played, DNP, or Unknown.
- Record shows an overhead half-court by default, with six numbered positions,
  court markings, and a bench. Court and bench share circular cards with the
  jersey number as the largest text, the player's name underneath, and a
  position badge attached outside the circle. The role's color tints both
  the card and badge; the text still identifies the position.
  Click to select for recording. **Edit lineup** supports drag-and-drop and
  select-and-place. **Alt+drag** moves a player without entering edit mode.
  The rotation arrows turn all six positions clockwise or counterclockwise,
  including vacancies. The court shows the current arrangement without
  inline usage instructions or a separate starting-lineup workflow.
- A saved court/bench swap shows a brief **Undo** toast without moving the
  recording controls. The court toolbar keeps a separate **Undo lineup
  swap** action until another lineup change. Recorded actions do not use
  or clear it.
- Edit match availability from Recorder. Adding a player makes them
  available to the open set and new sets. Mark a removed player with prior
  set data as off roster: direct corrections remain available, but new
  recording actions and their shortcuts are blocked. Match jersey and
  position edits do not change season defaults.
- Undo/redo recent committed operations; signal last operation; edit after completion. Complete set is manual, non-blocking warnings (e.g. score/tally discrepancy), never require completeness.
- Show the match's sets as visible choices with their completion status. Use the lowest unused set number as the default for a new set. Confirm deletion and explain that Undo cannot restore it.
- Notes available without losing current recorder context. Autosave status responsive and truthful on failure.

## Keyboard shortcuts
Defaults are provisional. Use easily discoverable hints, simple editable mappings, conflict detection, reset to defaults. Native Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or OS-standard redo). Example attack Q/W/E IS kill/continue/error, A/S/D OOS, assign unknown outcomes and other families without collisions; player selection keys must work with jersey duplicates/optional numbers (e.g. roster index bindings). No multi-key macros. Disable recording shortcuts while text input/editing grid/modal, do not steal native text undo or OS shortcuts. Ignore unwanted key-repeat; test on macOS/Windows. Mouse/trackpad equivalents always available.

## Statistics
Reusable page: scope and hierarchical filters, category tabs/full grid, sortable metrics, rows for player/team and separate rotation table. Show underlying attempt counts and participation state; compare ratios with volume context. Charts: selected metric player comparison, trend by match/competition/date, rotation breakpoint/sideout and differential. Undefined values appear dash/ gaps, not zero. Pass effective filter scope to calculations. Rotation view remains team-level; player/position filters only apply to relevant player analysis, label/disable irrelevant filters.

When Excel export is added, let the operator choose selected matches,
selected match groups, selected seasons, or all recorded data. Show the
effective export scope and included records before writing the workbook.

Within a match, Review is separate from Recorder. Start with all sets selected;
use the same set selection for combined totals, per-set breakdown and visual
entry history. Show committed entry order, set, player and action, with active,
corrected and undone entries distinguishable without color alone. Changing the
review selection should not change the active recording set.

The match sidebar separates **Record**, **Raw counts**, and **Match Review**.
Record and Raw counts share the active set and session Undo/Redo. Action
shortcuts only record new actions in Record; derived statistics are in Match
Review. Set tabs switch the active set. **+ New set** opens a creation dialog
and **Edit set…** opens a separate editing dialog, so viewing a set does not
put you in an edit form. Season settings open from the Seasons row action
menu; player details open from the player summary and roster row actions.

The trial layout uses a scrollable **Entry history** table in Review.

**Recent actions** in Record shows the active set's latest 12 saved stat
entries, newest first. It uses the match sidebar on wider screens and a
non-modal panel on narrow screens, so it does not move the recording
controls. Color and labels identify action categories and edit types.
Corrections reuse the existing correction dialog; opening the log does not
change player selection or suspend recording shortcuts.
**Correct…** on an effective entry opens its set and a correction dialog.
Raw cell edits adjust totals without selecting an earlier action.

Start on **Seasons** with a sortable table of season names, start dates,
roster sizes, and match counts. Select a row to open that season’s workspace
or use its action menu to edit or delete it. **New season…** lives on this
overview and creating a season leaves the overview open. The season
workspace has a **Back to seasons** action.

Place full-page Back buttons at the top-left, before the page title. Use the
same arrow, focus behavior, and spacing in the season and match workspaces,
Player details and comparison, and roster options. Name the destination.
Dialogs keep their own Cancel or Close actions.

Below the season table, **All players** is the same directory used by the
Players navigation entry. It is a table with sortable first, middle, and
last names and preferred positions. Search across the full name, filter
individual name fields by their beginning, and combine those filters with
one or more preferred positions, including no preferred position. Show each
preferred position as a text badge with its role-color swatch when available.
Keep archived players hidden until requested. New preferred-position assignments
must use labels of 40 characters or fewer; existing longer labels remain
visible and do not block unrelated edits.

The Players directory and season roster use the same row activation, keyboard
links, sort headings and action-menu behavior. Both open the same player
summary. Keep profile details and Archive/Delete in the top player card,
with season assignments and membership actions in a separate section below.
**Edit details** opens one editor with a choice between Player profile and
the player’s season memberships. **Edit season details** preselects that
membership in the same editor. Saving one scope does not write to the other.

Open **Compare players** from **Player statistics**. The category charts and
match trend share a reporting scope
with the separate **Player comparison** page. Show reference values as
dashed marks in a ±25% band on each metric's observed range. Player Summary
uses other players as its reference. Player Comparison offers **Mean**,
**Median**, or **None** and uses one benchmark per metric from eligible
players in the filtered report, regardless of who is displayed. Show a
player's profile position next to their name, labeled **Preferred position**
to distinguish it from the position actually played.
Use directional red-to-green performance feedback in the single-player
report and distinct player colors when comparing players. Display attempt
volume with rates, matches and sets played out of the report totals, and
gaps in trends.

Group the Player Comparison scope, outcome filters, count display, and
statistic categories in one bordered panel. Put **Players to compare** and
**Reference** at the right of the controls and let them wrap as needed.
Give the category buttons their own row. Below the panel, show selected
players in a responsive grid of equal-width cards with name, preferred
position when set, chart color swatch, and matches and sets played. Keep a
single card compact and show the statistic charts below the cards.

The Players to compare dialog lists players in a scrollable table,
with season jersey, volleyball position, and team role when browsing a
roster. Search and filters change which rows are visible; they do not
discard selections. Show matching and selected counts and provide an
explicit action to replace the draft with all matching players. Apply
commits the draft; Cancel keeps the existing selection.

Place **Reference** beside **Players to compare**, with a separate dialog
and draft. The default is all eligible players in scope (excluding the
featured player in Player Summary). Let operators narrow the reference by
season volleyball position and team role or choose individuals using the
same player table. Show the cohort, reference value, and contributor count
per statistic; show when no eligible value exists. A benchmark outside the
otherwise observed range should extend the labeled chart scale.

The season roster switches between membership details and a sortable
statistics table. Search names and exact season jersey numbers, and combine
volleyball position, team role, and year filters. Display the season’s
volleyball position with the same role-color badge in both views; in
Statistics, place it below the player’s name. Show the number of visible
players, allow clearing the filters, and keep each season’s filters when
switching views. Roster filters change which rows appear; the report’s
scope and calculations are independent. The statistics view shares the
player report filters and keeps each player visible while its wider columns scroll.

Click a roster row to open the player summary. In Roster details, drag the
handle or use Up/Down while focused on it in **Custom order** to save a
season-specific order. A dragged row follows the pointer, the surrounding
rows slide to open one gap, and the row settles into it on drop. Escape
cancels the move. Reduced motion disables the animation. With filters active, only visible players
change places. Click a column heading to sort by that field without
changing the saved order. New memberships appear at the end of custom order.

Each Roster details row has an ellipsis menu with **Edit season details** and
**Remove from season roster…**. Confirm the
player and season before removing the membership. Keep the directory profile,
other memberships, existing match rosters, and recorded statistics.

**Add players** opens a choice between **New player…** and **Add existing players…**.
The latter lets operators select directory players and
optionally import jersey, position, team role, and year from a different
source season for each selected player. Preview the selected details.
Players without a selected source are added with blank season details.
**Roster options** contains **Manage year options…** and **Import season roster…**,
which retains automatic source selection and field choices.

Use **Manage year options…** in **Roster options** or in a season member’s edit form
to add, rename, or remove choices. Start with **First year**, **Second year**,
**Third year**, **Fourth year**, and **4+**. Normalize clear legacy equivalents;
retain other existing labels as assignments without adding them to the catalog.
Renames update assignments that use that choice. Removal keeps existing
assignments visible and removes the option for new selections.

## Settings / file operations
Open **Settings** with the gear in the workspace navigation. Its **Graphics
& audio** section contains theme (system, light, or dark), interface size,
view animation, and feedback sounds. **Shortcuts** contains action
keybindings. Switching sections preserves drafts; leaving Settings with
unsaved changes asks before discarding them. Graphics & audio preferences
preview as they change. Show **Unsaved changes** next to the save button,
and show a toast after a successful save. **Restore defaults…** asks before
replacing saved shortcuts and discarding shortcut drafts.

**Players → Manage roles** opens separate **Volleyball positions**,
**Team roles**, and **Year options** catalogs. Settings links to the same editor.
Player forms can manage positions and a season member's form can open team roles or year options
directly without losing unfinished changes.
Volleyball positions have an editable color and an optional short name.
Show the full name with ellipsis when no short name is set and space runs
out. Position names and nonblank short names must each be unique, ignoring
case. A duplicate position name, short name, team-role name, or year option shows one
error toast inside the editor and leaves the draft intact. Successful
catalog changes show a toast after the editor closes.
Team roles are optional season assignments with an editable name and no
color. Start with **A team starter**, **A team sub**, **B team starter**, and
**B team sub**. Renaming a team role updates season assignments; removing it
from the choices keeps existing assignment labels.
**Settings → Database backup** uses native dialogs to save or choose a
backup. Before restore, show the validated file name and its season, player,
match, and set counts. Confirm replacement of current volleyball data.
Saved preferences and shortcuts are excluded from backups and retained on
restore. Warn before discarding any unsaved Settings edits. Excel export
is a report, not a restore mechanism.

For action feedback, use the player-swap toast style. Keep useful state in
place, including filter counts, unsaved changes, recording save status, and
errors with a Retry action. Keep confirmations and field-specific validation
in the form where the user can act on them.

Workspace navigation combines icons and labels, with a moving highlight
for the active workspace. Controls give brief hover and press feedback.
Motion follows both the app's motion option and the system's reduced-motion
setting. Show player jersey numbers in a consistent jersey silhouette in
rosters, recording, review, and jersey number fields.

## Optional match results

Set and match completion open dedicated result forms where scores are
tracked. No result is required to finish recording. The match list shows
Won, Lost, or Tied as text with a result color. Player summary and comparison
can filter by set outcome and match outcome independently.

## Layout validation
In every visual that represents a value on a bounded bar, make the full
track visible from start to end in light and dark themes, even when the
bar is empty, partially filled, or full. Keep the value fill, reference
marks, and bands distinguishable from the track. End the value fill with
a straight edge clipped to the track's shape; it must never extend beyond
the track. The track shows the displayed range; a reference mark can sit
anywhere within it.

Use visible, mutually exclusive buttons for short lists of frequent choices,
such as stat categories. Show the selected choice and support keyboard
navigation. Use dropdowns for longer or changing lists, such as matches.

Group and align related controls with the data they affect. On the recorder,
keep player selection, actions, and save status in predictable places. Wide
tables scroll within their own region without shifting unrelated controls.

Use normal laptop resolutions and both OS webviews; compact layout with horizontal scroll for full table, category views for narrow windows, fixed headers and player identity where practical. Maintain contrast, visible focus, accessible labels, tab traversal and readable text. Do not rely on color alone. Test record several actions without mouse; type notes without shortcut leakage; recover from wrong player entry; switch sets; resume after restart.

## Visual overhaul for the first operator prerelease

- Establish a consistent palette, typography, spacing, and numeric styles.
  Apply them across season and roster views, the match workspace, reports,
  dialogs, and settings.
- Prioritize the active set, selected player, recording actions, and save
  status in Record. Keep the action grid compact enough for laptop screens.
  Keep navigation and edit actions visible.
- Use consistent table, chart, focus, selection, empty, and error states.
  Check light and dark themes, keyboard navigation, and reduced-motion
  behavior. Keep animation away from rapid-entry feedback where it could make
  that feedback harder to read.
