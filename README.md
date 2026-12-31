# Volley Recorder

An offline desktop volleyball statistics recorder for one team. The recorder
prototype supports live entry and entry while reviewing video in a separate
app. Start with the [requirements](REQUIREMENTS.md) and
[implementation plan](IMPLEMENTATION_PLAN.md) for the full R01 scope.

## First operator trial

Download [Preview 2 for Windows x64](https://github.com/mattthewja/volley-recorder/releases/tag/v0.1.0-preview.2)
and choose an installer:

- **Volley-Recorder-Setup-x64.exe** installs the regular recorder. On a fresh
  install, it starts with an empty database under `%APPDATA%\app.volleyrecorder.trial`.
  Upgrading from Preview 1 keeps that database.
- **Volley-Recorder-Sandbox-Setup-x64.exe** installs **Volley Recorder Sandbox**
  separately and starts with sample Spring 2027 matches and a blank practice
  scrimmage. It stores its data under `%APPDATA%\app.volleyrecorder.sandbox`.

The installers are unsigned and may trigger SmartScreen. The app needs
WebView2 but does not need development tools. macOS testing is still pending.

Use the [Spring 2027 Demo](#spring-2027-demo) to try recording and reviewing
without setting up a season or touching your own recordings.

Use a clean database for a real set. Record a few actions, correct one,
then close and reopen the app to check that the set and saved totals are
still there. The visual court and bench and optional final scores are available.
Live scoring, manual rotation tallies, Excel export, and in-app backup/restore
are outside this trial. Use the
[operator checklist](END_USER_VALIDATION.md) to record feedback.

## Back up and restore your data

In builds with **Settings → Database backup**, use **Save backup…** to save
all volleyball data, including recordings, rosters, catalogs, and history, to a
new `.sqlite3` file. Backups exclude appearance, audio, animation, interface
size, and shortcuts.
Use **Restore from backup…** to review a validated file before replacing
current volleyball data. Restore keeps your saved preferences and shortcuts.
Save a separate backup first if you need to keep newer
changes. Close other windows using that database before restoring.
Restore currently accepts files that match the app's current database schema.
A database backup is for recovery; it is not an Excel report.

## Develop

Install Node.js (22.12+ on the 22 line, or 24+), npm, stable Rust, and the
[Tauri 2 desktop prerequisites](https://v2.tauri.app/start/prerequisites/).
Windows needs the MSVC C++ build tools, Windows SDK and WebView2. macOS needs
Xcode and the matching Rust target. The npm and Cargo lockfiles pin the
dependency versions.

```sh
npm ci
npm run tauri dev
```

```sh
npm test
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run build
npm run tauri build -- --debug --no-bundle
```

The last command builds a prototype executable with the frontend embedded.
Launch it from `src-tauri/target/debug/` without Vite or Node running. Run
`npm run tauri build -- --no-bundle` for a release-profile executable.

SQLite is bundled with the app. The database is `volley.sqlite3` in the Tauri
app-data directory for `app.volleyrecorder.desktop` (`%APPDATA%` on Windows,
`~/Library/Application Support` on macOS). Development and executable builds
with that identifier share the same data. Keep synthetic trial data separate
from real records by passing `--config` with a JSON config file containing
`{"identifier":"app.volleyrecorder.trial"}` to the Tauri CLI.

The current source build uses schema v14 and upgrades dated databases in place.
Older counts do not get synthetic history. Existing player names are kept
intact in the first-name field for later editing. Earlier test databases
containing undated seasons remain untouched and show a reset message on open.
Use a fresh trial identifier or explicitly reset disposable data.

To reset disposable prototype data, close the app and remove `volley.sqlite3`
and any `volley.sqlite3-wal`, `volley.sqlite3-shm`, or `volley.sqlite3-journal`
files from the chosen app-data directory. The next launch starts empty. This
removes the database's seasons, rosters, recordings, history, and preferences.

### Spring 2027 Demo

Run `npm ci` and `npm run demo:build`, then launch `volley-recorder-demo`
(`volley-recorder-demo.exe` on Windows) from `src-tauri/target/debug/`.
The executable starts without Node or Vite running. It seeds **Spring 2027**
on first launch and keeps changes between launches.

- Open **Creekside Club**, **Lakeview Volleyball**, or **Westfield Club** to
  review 12 completed sets from a 10-player roster. Statistics come from
  simulated rallies saved through the recorder, including corrections,
  Undo and Redo, lineup changes, and participation. From the season roster,
  open a player to try statistics and comparison.
- Open **Intrasquad scrimmage** to enter your own actions in a blank set
  with the roster already in place.

The demo uses its own `app.volleyrecorder.demo` app-data directory. To
return it to its original state, close the demo and rename that directory;
the next launch creates a fresh copy. This also leaves the prior practice
data available in the renamed directory.

### Build the Windows Preview 2 installers

On Windows with the [desktop prerequisites](#develop), run:

```sh
npm ci
npm run preview:build
npm run preview:sandbox:build
```

The Windows x64 installers are written to
`src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`.

- **Volley Recorder** is the regular installer. It uses the Preview 1 trial
  database location and never seeds sample records.
- **Volley Recorder Sandbox** installs and launches separately. On first
  launch, it seeds Spring 2027 in `%APPDATA%\app.volleyrecorder.sandbox`.
  Its practice edits stay in that database. To reset the sandbox, close it
  and rename only its app-data folder; the next launch seeds a fresh copy.

The sandbox separates sample data from regular recordings. It is a separate
installation of the app, not a Windows Sandbox virtual machine.

## Trial a set

1. In **Seasons**, choose **New season…**, open its row, and add two players
   with **Add players → New player…**. Choose **New match…** and select which
   players are available; the full roster is selected by default. Create the
   match to open Set 1.
2. Select a player and click **IS kill**. Press `W` for **IS continued** and
   `1` for **Ace**. Open **Match Review** to verify two attack attempts, one
   kill, a hitting average of `0.500`, two player points, and an undefined
   ace/error ratio (`–`). Choose **Record** to keep entering actions.
3. Select the wrong player and record a dig. Use **Undo** or `Ctrl/Cmd+Z`,
   select the right player, then record the dig. Check that the first player
   (the one you corrected) has no dig recorded.
4. Open **Raw counts** and edit a player's total. Undo and redo the edit.
   Try a fractional count and verify it is rejected. To fix a specific
   recorded action, use **Correct…** in **Recent actions** or **Match Review**.
5. Try **Did not play (DNP)** on a player with zero counts. A positive count
   stays blocked until you explicitly change participation. Enter player and
   set notes; leave each field to save. Action shortcuts are inactive when
   typing in a field.
6. Wait for **Saved**, close and relaunch the app, then open the season
   and choose **Open match**. The last-used set, counts, participation, and notes
   should be intact. Undo history is per set and lasts until the app closes.

Action buttons show their shortcuts. Use Tab and Enter/Space to select a
player, or Up/Down while focused on a player button. Raw count edits save on
Enter or when leaving the cell; Esc cancels. Redo is `Ctrl/Cmd+Shift+Z` or
`Ctrl/Cmd+Y`. Open the **Settings** gear, then choose **Graphics & audio**
for theme, interface size, transitions, and feedback sounds, or **Shortcuts**
for action keys. Graphics & audio changes preview immediately; save to keep
them, or leave and confirm discarding to restore the saved settings.
Manage positions and team roles separately from **Players → Manage roles**.
Positions have colors for court cards and preferred-position badges. Team
roles are optional season assignments, such as **A team starter** or **B team
sub**. Spring 2027 demo builds include examples of all four default team roles.

In **Players**, search names or combine **Name fields** with **Preferred
positions** to narrow the directory. Select a column heading to sort it
and a player's first name to open their details.

In **Season roster**, search by name or exact jersey number and filter by
volleyball position, team role, or year. The same roster filters apply in
**Roster details** and **Statistics** without changing the players' calculated stats.

Open **Recent actions** beside the match views to see the current set's
latest saved entries while recording. Select **Correct…** on an action to
change its player or outcome. For the full match history, use **Match Review**.

For a real-set trial, record what you can observe and note where selecting
players, entering stats, or correcting mistakes interrupts your workflow.
Record findings in the [end-user validation checklist](END_USER_VALIDATION.md).

### Try the visual half-court

1. Open **Record** for a set. Its court starts empty, with available players
   on the bench. Select a bench or court player to record as usual.
2. Choose **Edit lineup**, then drag a player or select a player and a
   destination. An occupied position swaps the players. Drop a court player
   on the bench to move them off court, or on a bench player to swap them.
   Each move saves immediately. Choose **Done** to return to
   recording, or use **Alt+drag** to move a player without entering edit mode.
3. Add another set to start empty again, or copy the previous set's lineup.
   **Hide court** keeps the roster list available.
4. Use the two rotation arrows to turn the court clockwise or
   counterclockwise, including the vacant positions. The bench and the
   selected player stay the same.
5. After a court/bench swap, use **Undo** in the toast or **Undo lineup
   swap** on the court toolbar. Recording another action does not remove
   this option. Making another lineup change does.

Court and bench cards emphasize the jersey number and keep the player's
name and position visible. Set role colors and optional abbreviations in
**Players → Manage roles**. The role color tints both the card and its
position badge. Without an abbreviation, the card uses the full position
name and shortens it visually if it doesn't fit.

### Try set management

1. Use an isolated trial match. Use **+ New set** to create Sets 2 and 3,
   accepting the suggested numbers. Use the tabs to return to Set 2, record
   a sample count, and use **Edit set…** to change its number to 4. The
   count follows the set. Accept the next suggested number to create a
   fresh Set 2.
2. Select the new Set 2 and choose **Delete set…**. Cancel once and verify
   that it is still present. Confirm the second time; Recorder should open
   Set 3. Reopen the app and verify that the match still resumes Set 3.
3. Mark a set complete; it remains editable. Use **Reopen set** to change
   its status. Deleting all sets leaves the match and its roster intact; the
   next set defaults to 1.

### Try match roster changes

1. Uncheck a player when creating a match and verify they aren’t listed in
   Set 1. Record an action for one of the included players.
2. Choose **Edit match roster…**. Uncheck the player who recorded the action
   and add the player you excluded at setup. Change the new player’s jersey
   or position if needed, then save. The player marked **Off roster** still
   has the original count and can be selected for corrections, but cannot
   receive a new action.
3. Add another set. It includes only currently available players. Reopen
   Set 1 and verify the earlier count is still there. Add the player back
   through **Edit match roster…** to enable action entry again.

### Try record removal

Use a disposable trial season. In **Players**, **Remove from season roster…**
removes the selected season membership; old match rosters and stats stay intact.
**Archive player** excludes the player from future selection. Enable
**Show archived players** to find and restore them.

Use **Delete player…**, **Delete match…**, or **Delete season…** only when
you intend to erase the associated records. Review the scope shown in the
dialog before confirming. A season deletion keeps player profiles; a player
deletion removes that player's stats from past matches and leaves the other
players' counts intact.

### Try Match Review

1. Record different numbers of attacks in three sets, then choose
   **Match Review** in the match sidebar. Review opens with **All sets** selected.
2. Toggle Set 2 off. The combined player and team totals and the per-set
   breakdown now cover Sets 1 and 3 only. Use the category buttons to inspect
   raw counts and derived metrics. Select a column heading to sort.
3. Expand a set to see its recorded counts, participation and notes. Choose
   **Record** to return to the set you left, or **Open Set N in Recorder**
   to jump to a specific set. After a correction, reopening Review reloads
   the saved totals and keeps the selection for that match workspace.

4. In **Entry history**, check that the same set selection filters the entries.
   Use **Correct…** on an effective action to open its set in Recorder, then
   choose the player and outcome and save. Correct the new entry again, undo
   the last move, and return to Review to see the previous entry marked
   **Effective** and the last correction **Undone**.
5. Edit a raw count and check its before/after values in Review. Close and
   reopen the app to see the saved entries with an empty Undo/Redo stack.
   Deletion receipts appear under **All sets**.

### Try the player directory and season copy

In **Seasons**, use **Edit season** from the row menu to change its name or start date.
Select a player in the **Season roster** table to open their summary, or
choose **Edit season details** from the row’s ellipsis menu to go straight
to their editor.

1. Create a dated season from **Seasons**, open its row, and choose
   **Add players → New player…**, or choose **Add existing players…** for a profile
   already in the Players directory.
   Enter a first name. Middle name, last name, and preferred position are
   optional.
   Open **Edit season details**, add a jersey, position, team role and academic
   or program year, then save.
2. Create a second season dated on or after the first. From the second
   season’s roster, open **Roster options → Import season roster…**. Include the same player
   and copy only **Jersey number**. Verify the other fields are empty.
3. Change the jersey in the first season. A match created before the change
   still shows the earlier jersey; a new match uses the updated value.

### Try bulk roster copying

1. Give two players season details in different source seasons. Create a
   target season dated on or after both, then choose
   **Roster options → Import season roster…** from its season roster.
2. Choose a preferred source season. The table shows its members with that
   source and uses each other player's latest eligible membership by default.
   Turn off the fallback to leave those players out, or choose a source for
   an individual player. Ties need an explicit choice. Existing members and
   players with no eligible source remain visible but unavailable.
3. Use the Include column to choose players, the field headers to toggle a
   field for all included players, and the checkboxes in each row to refine
   the selection. Choose **Copy selected players** and check the results in
   their season details. A player included without any fields is added with
    blank details; existing members are never overwritten.

### Try player reports

In the season roster, switch from **Roster details** to **Statistics**
for a sortable table. Changing the report scope changes the statistics,
while the rows stay tied to the season roster. Open a player from the
table to see their summary with the same filters.

1. Open a player from the season roster or **Players**. Choose a reporting
   scope: the current season, selected seasons, or all recorded data.
2. Check **Matches played** and **Sets played** in the current scope. Switch
   between total counts and **Per played set**. Try **Mean** and **Median**
   to show a dashed reference with a ±25% band. Bars show the defined player
   range for that statistic and extend it if needed to show the benchmark.
   Choose a trend statistic and expand **Match values** for the exact values.
3. Choose **Compare players** under **Player statistics**. The player and scope carry over. Open **Players to
   compare** to search a season roster and select individuals, or use the
   matching players as a group. **Apply** changes the displayed players;
   changing the dialog's filters alone does not. Selected player cards show
   the chart color, profile preferred position, and matches and sets played.
4. Open **Reference** in Player Summary or Player Comparison to choose
   **Mean**, **Median**, or **None**. The default uses all eligible players
   in the current report (other players only in Player Summary). Narrow the
   reference by season position and team role, or pick individual players.
   The chart shows how many players contribute to each statistic. The
   reference selection is separate from the players shown on the chart.

### Try optional results

1. Leave **Track scores and results** on when creating a match. In Record,
   use **Complete set** to enter both scores, choose a winning side, or
   finish without a result.
2. Use **Complete match…** once you have recorded the sets. Review the
   calculated tally, leave the automatic result, or enter an override.
   The season match list labels the outcome as Won, Lost, or Tied.
3. Open a player report and combine the **Set outcome** and **Match
   outcome** filters. Turn off tracking for a different match to verify
   that it can still be recorded and completed.

## Verification status

On 2026-12-28 the Windows x64 debug executable built with its frontend
embedded. A synthetic WebView2 smoke run verified season and match setup,
mouse and keyboard entry, raw-count edits, undo/redo, input validation,
rapid entry, notes, shortcut collision detection and customization, and
reopening a saved set after stopping and restarting the process. The
TypeScript and SQLite test suites passed on the same host.
The macOS build and the real-set operator trial are pending.

## Project references

- [Statistical specification](STATISTICAL_SPECIFICATION.md) and
  [workbook comparison](SOURCE_COMPARISON.md)
- [Approved decisions and provisional choices](DECISIONS.md)
- [Architecture](ARCHITECTURE.md) and [UI specification](UI_SPECIFICATION.md)
- [Contribution policy](CONTRIBUTING.md) and [changelog](CHANGELOG.md)
