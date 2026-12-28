# UI specification — desktop workflow
Approved navigation: Matches, Roster, Recorder, Statistics, Settings. Compact clean desktop layout, light/dark themes. Wireframes and key assignments are provisional; usability validation determines final arrangement.

## Matches (default landing)
- Persistent season selector; recent/in-progress set resume, clear status.
- Browse competition groups and standalone matches; expand to encounter and set.
- New match: opponent required; season selected; competition optional; optional date/stage/notes. Use season roster by default, optional exclusions. Create and open Set 1 quickly; add Set N on request. No lineup/match-format setup barrier.
- Open previously completed set for correction. Destructive action confirmations; no unnecessary dashboard.

## Roster
- Player directory and season roster; add/edit/archive, jersey and position optional. Distinguish identity from season membership. Preserve historical records.
- Match-specific availability in match management, not a second player directory. Set position override and optional participation in recorder.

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
- Optional scoreboard separate from player recording. Explicit Our point / Opponent point. Automatic tally indicator and manual correction controls. Unknown score/rotation allowed; disable auto rotation only until required state set. Manual rotation table accessible without automatic mode. Avoid hidden state changes when switching modes.
- Optional starting lineup and simple replacements, players without lineup remain selectable. Participation played/DNP/unknown.
- Undo/redo recent committed operations; signal last operation; edit after completion. Complete set is manual, non-blocking warnings (e.g. score/tally discrepancy), never require completeness.
- Notes available without losing current recorder context. Autosave status responsive and truthful on failure.

## Keyboard shortcuts
Defaults are provisional. Use easily discoverable hints, simple editable mappings, conflict detection, reset to defaults. Native Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or OS-standard redo). Example attack Q/W/E IS kill/continue/error, A/S/D OOS, assign unknown outcomes and other families without collisions; player selection keys must work with jersey duplicates/optional numbers (e.g. roster index bindings). No multi-key macros. Disable recording shortcuts while text input/editing grid/modal, do not steal native text undo or OS shortcuts. Ignore unwanted key-repeat; test on macOS/Windows. Mouse/trackpad equivalents always available.

## Statistics
Reusable page: scope and hierarchical filters, category tabs/full grid, sortable metrics, rows for player/team and separate rotation table. Show underlying attempt counts and participation state; compare ratios with volume context. Charts: selected metric player comparison, trend by match/competition/date, rotation breakpoint/sideout and differential. Undefined values appear dash/ gaps, not zero. Pass effective filter scope to calculations. Rotation view remains team-level; player/position filters only apply to relevant player analysis, label/disable irrelevant filters. Provide export scope selection (set/match/tournament/season) and clear report context.

## Settings / file operations
Theme light/dark, simple shortcut mapping, team name, backup and restore, statistical definitions/help. Native file dialogs; success/error only after operation completes. Restore shows what will be replaced and asks confirmation. Excel export is report, not restore mechanism.

## Layout validation
Use normal laptop resolutions and both OS webviews; compact layout with horizontal scroll for full table, category views for narrow windows, fixed headers and player identity where practical. Maintain contrast, visible focus, accessible labels, tab traversal and readable text. Do not rely on color alone. Test record several actions without mouse; type notes without shortcut leakage; recover from wrong player entry; switch sets; resume after restart. Avoid decorative dashboard work before recorder test.
