# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Settings can back up saved volleyball data and restore a validated backup
  after confirmation. Saved preferences and shortcuts stay local.
- Resetting shortcuts now asks for confirmation. Settings and role management
  use toasts for action feedback, including duplicate role names.
- Season rosters offer an editable catalog of academic or program year options.

### Changed
- Remove a season membership from the Roster details row menu. Removal leaves the
  player profile, existing match rosters, and recorded statistics intact.
- Add existing players with optional season details from a different source
  season for each player. **Import season roster** retains automatic source selection.
- Roster add, import, and removal use toasts for successful actions.
- Roster details supports saved custom row order, field sorting, and click-to-open
  rows. While reordering, the row follows the pointer and settles into an
  animated insertion gap. The action menu reveals its options from the row’s
  ellipsis. The roster toolbar groups creation and roster options separately.
- Players and roster views share row navigation, sortable headings and action
  menus. Player details separates profile actions, season details and comparison.
  The same editor opens for the profile or a chosen season membership.
- The app opens to a Seasons overview with the shared All players directory.
  Create seasons there and select a season to open its roster and matches.
- Full-page Back buttons use a shared top-left position and name where they
  return.

## [0.1.0-preview.2] - 2026-12-30

### Fixed
- The full statistics bar range is easier to see in Player Summary and
  Player Comparison in both themes.

### Removed
- Bulk attack reclassification and its history entries. Edit raw counts
  directly or correct a saved action.

### Added
- A separate Windows sandbox installer that starts with the Spring 2027
  sample season and keeps practice edits out of the regular trial database.
- Player Comparison shows an optional shared mean or median for the report
  scope and preferred-position badges beside player names. Separate dialogs
  let operators bulk-select comparison players and choose reference peers
  by season position, team role, or player. Grouped controls and player
  participation cards keep the comparison page easy to scan.
- Season roster search by name or jersey number and filters for volleyball
  position, team role, and year, shared across Roster details and Statistics.
- A standalone Spring 2027 demo build with a 10-player roster, three
  replayed matches, and a blank practice match in a separate database.
- A color-coded recent action log in Record with live saved entries and
  direct access to linked corrections.
- An optional visual half-court for player selection and bench replacements.
  The current arrangement reopens with the set.
- Drag court and bench cards, or turn the six positions clockwise or
  counterclockwise. Cards show jersey and name with a position badge on the edge.
- Reversible court/bench swaps, jersey-first cards, and editable role colors
  on the cards and badges.

### Changed
- Volleyball positions and team roles have separate catalogs. Season team
  roles have their own defaults and no colors. Schema v14 clears old team
  assignments that were recorded as volleyball positions.
- The Players directory is a searchable, sortable table with name and
  preferred-position filters.
- Player Summary, Player Comparison, and season roster statistics default
  to counts per played set. Unknown participation no longer hides counts
  from confirmed played sets; Totals remains available.
- Settings now opens from a gear and separates Graphics & audio from
  Shortcuts. Player roles can be managed from Players, Settings, or an
  unfinished player form.
- Graphics & audio changes preview immediately. Workspace navigation and
  buttons use motion feedback when enabled, and jersey numbers appear in
  jersey-shaped badges and fields.

## [0.1.0-preview.1] - 2026-12-29

### Added
- Sortable season roster statistics with participation, shared report filters,
  and a link to each player's summary in the same scope.
- Direct player addition and roster copying from the season workspace.
- Optional set scores and match results, with overrides and report filters.
- Settings for appearance, animation, interface size, sound, and editable
  standard and custom roles.
- Player summary charts and match trends with season scopes, peer mean and
  median, and a separate multi-player comparison page.
- Player profiles show first, middle and last names and preferred position.
  Only the first name is required.
- Dedicated season and player editors, with direct roster actions and a
  read-only player summary.
- A separate Players screen, editable season start dates, and optional jersey,
  position, team role, and year on each player's season membership.
- A preview for copying selected fields from another season for one player.
  Matches keep the jersey and position captured when their roster was created.
- Bulk season roster copying with shared and per-player sources, row and
  field selection, and a preview that leaves existing target members untouched.
- Match roster selection at setup and editing in Recorder. Availability
  changes preserve historical counts, and jersey or position can be
  corrected for a particular match.
- Confirmed permanent deletion of matches, seasons and players, plus
  separate season-roster removal and reversible player archiving.
- Separate Match Review with multi-set selection, sortable player and team
  totals, and a per-set breakdown calculated from the saved raw counts.
- Open a match at its last-used set after restart. Add, renumber, complete,
  reopen, and delete sets from the Recorder. New sets default to the lowest
  unused number.
- Durable set creation, renumbering, and deletion records as the foundation
  for Match Review.
- Saved action and count history in Match Review, with linked player and
  outcome corrections and visible Undo/Redo results.
- Offline desktop recorder prototype with local seasons, rosters, matches
  and sets; all 27 R01 counters, derived player statistics, keyboard shortcuts,
  raw-count correction, attack reclassification, notes, and session undo/redo.
- Versioned local SQLite storage and automated checks for the R01 formulas,
  durable writes, rollback, and set recovery.
- R01 baseline documentation: HANDOFF, REQUIREMENTS, STATISTICAL_SPECIFICATION,
  SOURCE_COMPARISON, DECISIONS, ARCHITECTURE, UI_SPECIFICATION,
  IMPLEMENTATION_PLAN, and END_USER_VALIDATION.
- Contribution policy: CONTRIBUTING.md (Conventional Commits, PR descriptions,
  AI attribution, merging), AGENTS.md, and .github/pull_request_template.md.

### Changed
- Single-player charts now show directional performance colors and peer
  reference bands. Match numbers are season-local, and player reports show
  matches and sets played out of the selected totals.
- Updated the visual identity and layout across the season workspace,
  Recorder, Match Review, player reporting, dialogs, and settings.
- Moved Record, Raw counts, and Match Review into a match sidebar. Removed
  repeated instructions from the roster and recording screens. Derived
  statistics are in Match Review; set tabs have separate create and edit dialogs.
- Grouped the frontend by workflow and separated native Tauri commands,
  recording validation, and SQLite recording queries. Existing data and
  workflows are unaffected.
- Replaced inline creation forms and the directory preview with dedicated
  dialogs and a shared player summary. Unfinished reporting destinations
  are marked as work in progress.
