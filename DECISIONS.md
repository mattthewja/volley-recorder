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
