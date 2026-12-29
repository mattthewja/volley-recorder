# Source comparison and workbook audit — R01
**Audit date:** 2026-12-24. All five exact supplied workbook revisions reopened read-only. No spreadsheet modified. This is a methodology, structure and formula-reference audit, not historical migration or validation against video.

## Inventory and traceability
| Source workbook | Worksheets | Player set sheets | Rotation set sheets | Player summaries | Rotation summaries | Stat Key |
|---|---|---|---|---|---|---|
| Billikin Bash 2026 Stats.xlsx | 41 | 13 | 13 | 7 | 7 | 1 |
| Bear Classic Stats 2026.xlsx | 33 | 10 | 10 | 6 | 6 | 1 |
| Boilermaker Classic 26-27.xlsx | 39 | 13 | 13 | 6 | 6 | 1 |
| 2026 Cougar Clash.xlsx | 38 | 13 | 13 | 6 | 6 | 0 |
| Season Stats.xlsx | 5 | 0 | 0 | 5 | 0 | 0 |
| Total | 156 | 49 | 49 | 30 | 25 | 3 |

Source file SHA-256 (identifies audited bytes):
- Billikin Bash: `48900872480339447ec7276cd8c2e9e7f84c927439fd3bb93ba39ac08b939e68`
- Bear Classic: `1eb8ac30bde400384eb6b9a45bc4143c7bf639aa778327230720fd76f3480970`
- Boilermaker: `855fb04c96c456cb2409930f280a12dbee52395582fd689f1ae315f2eaf11795`
- Cougar Clash: `3bc9bfc910ce32ce4c99cb4ceabe27d946de36115de95320790fe99013124c9e`
- Season: `723218960bb836ba5d3e704bdab38367b1b826245d0fa71bb67a29f615abfeb8`

## Audit procedure and limits
Read XLSX ZIP/XML worksheet relationships, shared strings, cell references, formula text and cached values; expand shared-formula templates for relative references. Classified every sheet and inspected Stat Key definitions (three copies), player headers, named player rows, formula patterns Y:AH, team totals rows, rotation labels and rates, aggregation target references B:W (player) and B:E (rotation), leaf sheet coverage using summary B2 references, and compared saved season tournament tabs with respective tournament-summary cached counts across B2:W33. Formula cell counts (including shared formula fills): Cougar 121,579; Bear 103,050; Billikin 128,476; Boilermaker 121,351; Season 13,986. Large numbers primarily come from filled template cells. No literal cached Excel error cells observed; no missing quoted source sheet or mismatched row/column identities detected in inspected cross-sheet references. This is not a full Excel recalculation or a proof all observed data are correct; no video, hidden business rules, external-link behavior or completeness of real rallies verified. Historical counts were not imported. Cached comparison is snapshot evidence only.

## Sheet hierarchy / cross-sheet aggregation
All four tournament books use a pair of sheets for each recorded set (player stats + sideout), plus opponent-level and tournament-level paired summaries. Names vary in capitalization, and Boilermaker uses 'Tournament Total Stats'/'Tournament Total Sideout' instead of 'Tournament Stat Totals'/'Tournament Sideout Totals'.

| Workbook | Tournament summary references at B2 (opponent groups) | Recorded set counts per group |
|---|---|---|
| Billikin Bash | SLU A, S&T C, SIUE B, Indiana State A, S&T B, MOST A — each Stat Totals/Sideout Totals | 2,2,2,2,2,3 |
| Bear Classic | Maryville, UMSL, C, S&T, Maryville Alum | 2,2,2,2,2 |
| Boilermaker | IU A, Cedarville, Hope, Farris, PD Indy | 3,2,2,3,3 |
| Cougar Clash | SLU B, S&T C, UMSL, SLU A, SIUE A | 3,2,2,3,3 |

Every named set sheet was referenced once in the corresponding opponent summary's B2 formulas (both player and rotation); this does not prove complete match capture. All inspected summary player/rotation cross-sheet sum target lists consistent across their actual player/rotation rows. Boilermaker row 33 is a local team SUM, not an inconsistent player aggregation. Evidence:
- Billikin Bash, 'S&T C Stat Totals'!B2 = `SUM('S&T C Set 1 Stats'!B2,'S&T C Set 2 Stats'!B2)`; tournament summary then sums opponent summary B2 cells. Same-row references continue for each stat.
- Cougar Clash, 'SLU B Stat Totals'!B2 = `SUM('SLU B Pool Set 2 Stats'!B2,'SLU B Bracket Set 1 Stats'!B2,'SLU B Bracket Set 2 Stats'!B2)`; 'SLU B Sideout Totals'!B2 similarly combines three corresponding sideout sheets. The pool Set 1 is not present; do not infer it occurred or was omitted deliberately. Approved app uses separate encounters by stage/date, grouping by opponent only in reporting.
- Season Stats, 'Season Total'!B2 = `SUM('Bear Classic'!B2,'Boilermaker Classic'!B2,'Billikin Bash'!B2,'Cougar Clash'!B2)`. Four tournament tabs constitute season snapshot, no rotation tab. On saved cached counts B2:W33, Cougar/Bear/Billikin match corresponding tournament summaries. Boilermaker has 22 differences all in row 33, because its 'Tournament Total Stats' A33 is Total, B33=SUM(B2:B32), while Season Stats 'Boilermaker Classic'!A33 is a player with zero/blank cached counts. Comparable player rows 2–32 match; do not label row 33 differences as lost player statistics. This is evidence that positional copying is fragile.
- Team totals row 34 generally sums rows 2–33 (e.g. Billikin Bash 'Tournament Stat Totals'!B34=SUM(B2:B33)); Boilermaker totals row 33 sums rows 2–32. Team rates calculated from aggregate row counts, e.g. Cougar 'Tournament Stat Totals'!Y34 = IFERROR((D34−E34)/(B34+C34),""). Preserve weighted-by-volume methodology, not average of player averages.

## Exact source column-to-counter mapping
Common player sheets A1:AH1; representative references below use Billikin Bash 'S&T C Set 1 Stats' headers, and Stat Key rows in Billikin Bash/Bear/Boilermaker. (Position is documented but no dedicated position column in the common header.)
| Column | Source header | Stat Key row | Application disposition |
|---|---|---:|---|
| A | Player Name | 2 | Persistent identity + display name |
| — | Position | 3 | Season default / optional set override |
| B | In System Attack Attempts | 4 | Derived sum of IS outcome counters |
| C | Out Of System Attack Attempts | 5 | Derived sum of OOS outcome counters |
| D | Kills | 6 | Derived sum of kill outcomes across contexts |
| E | Attack Errors | 7 | Derived sum of error outcomes across contexts |
| F | Aces | 8 | ace |
| G | 1 Serves | 10 | s1 |
| H | 2 Serves | 11 | s2 |
| I | 3 Serves | 12 | s3 |
| J | Service Errors | 9 | serve_error |
| K | Assists | 13 | assist |
| L | Setting Errors | 14 | setting_error |
| M | Successful Digs | 15 | dig_success |
| N | Unsuccessful Digs | 16 | dig_error |
| O | Kill Blocks | 17 | block_kill |
| P | Non-kill Blocks | 18 | block_nonkill |
| Q | Block Assists | 19 | block_assist |
| R | Block Touches | 20 | block_touch |
| S | Block Errors | 21 | block_error |
| T | 0 Receives (Aced) | 22 | r0 |
| U | 1 Receives | 23 | r1 |
| V | 2 Receives | 24 | r2 |
| W | 3 Receives | 25 | r3 |
| X | Notes | 26 | actual player-set notes (source X2 often repeats player name as template/display aid) |

Source keys preserve team-specific judgments: free balls excluded unless scoring, one-option overpass grades, unhittable set can be error without lost rally, block covers count as digs but free balls/receptions do not, block assist requires closure, defending errors may include positioning. See STATISTICAL_SPECIFICATION for complete operational definitions and pending ambiguities.

## Formula comparison
Actual formulas shown at representative player row 2 in Billikin Bash 'Tournament Stat Totals'!Y2:AH2; also inspected each other workbook's named player formulas, including Season 'Season Total'!Y2:AH2. In the table omit repeated IFERROR wrapper for readability; source percent cells sometimes multiply by 100 numerically while block ratio is a fraction. App standardizes internal fractions and formatting. Stat Key formula locations are column C; all three keys agree on the definitions listed here.

| Metric / cell | Actual Excel inner formula | Stat Key reference | Approved app |
|---|---|---|---|
| Hitting Avg Y2 | (D2-E2)/(B2+C2) | C27 same | (K-E)/(all classified + unknown attempts); context-specific also |
| Dig % Z2 | M2/(M2+N2)*100 | C28 ratio | Retain ratio; format % |
| Blocking Avg AA2 | (O2+P2+R2+Q2)/(O2+P2+R2+S2+Q2) | C29 positive contribution | Retain all positives; format % |
| Receive Avg AB2 | (U2+2*V2+3*W2)/(T2+U2+V2+W2) | C30 divides additionally by 3 | 0–3 actual scale, not key's normalized 0–1 |
| Perfect Pass % AC2 | W2/(T2+U2+V2+W2)*100 | C31 same | Retain |
| Serve Avg AD2 | (G2+2*H2+3*I2+3*J2)/(F2+G2+H2+I2+J2) | C32 divides additionally by 3 | 0–3 actual scale; aces weight 0, errors weight 3 |
| Ace % AE2 | F2/(F2+G2+H2+I2+J2)*100 | C33 denominator omits F/aces | Include all serve attempts; matches actual |
| Service Error % AF2 | J2/(F2+G2+H2+I2+J2)*100 | C34 denominator omits F/aces | Include all serve attempts; matches actual |
| Ace/Error Ratio AG2 | F2/J2 | C35 same | Retain; null if no errors |
| Points AH2 | D2+F2+O2 | C36 same | Retain kills+aces+kill blocks; distinct from scoreboard |

Source formula examples include `=IFERROR((D2-E2)/(B2+C2),"")` and `=IFERROR((F2)/(F2+G2+H2+I2+J2)*100,"")`. App displays dash for undefined; exports blank numeric field, not formula suppression. Key row 37 describes weighted team averages; app recomputes from aggregate counts.

### Template anomaly
Cougar Clash 'S&T C Set 1 Stats'!Y35, Z35, AA35 are legacy formulas below actual roster/total (row 34):
- Y35 = IFERROR((D35-E35)/B35,"") — ignores OOS attempts.
- Z35 = IFERROR(M35/(M35+N35),"") — fraction rather than *100.
- AA35 = IFERROR((O35+P35+Q35)/((O35+P35+Q35)+R35+S35),"") — excludes touches from positives.

Y35 anchors a shared fill extending to Y1001. A35 is not a named roster player (cached numeric-like text/value, not a normal player label); treat this as template residue, not an alternate statistical definition. Standard named player rows use approved baseline formulas. Do not copy fill-down formulas blindly. Boilermaker 'Cedarville Stat Totals'!A1 and several subsequent player sheets use 'o' rather than Player Name; structural naming/header noise, not new field.

## Rotation source
All rotation sheets A1:G8; e.g. Billikin Bash 'S&T C Set 1 Sideout':
- A2:A7 labels: 1 (Setter), 2 (OH 1), 3 (MB 1), 4 (OP), 5 (OH 2), 6 (MB 2).
- B=Points won in serve (SW), C=Points won in receive (RW), D=Points lost in serve (SL), E=Points lost in receive (RL).
- F2 = IFERROR((B2)/(B2+D2)*100,""); G2 = IFERROR((C2)/(C2+E2)*100,""). Rates repeated for 6 rotations and row 8 team Total. B8=SUM(B2:B7). App keeps same counters/rates and adds differential (B+C-D-E).
- App adds independent optional score/rotation-state tracking, not present as full rally log in source. Record pre-point rotation; advance on receive win subject to operator confirmation. Individual points scored not scoreboard.
- Season Stats has no rotation summary; app derives season rotation totals from same set records.

## Change register (approved unless marked interpretation/provisional)
| ID | Source departure | Reason | Validation status |
|---|---|---|---|
| SC01 | 4 attack counts -> 9 outcome/context bins | Related actions and context-specific efficiency; R3.01/R3.08 combined | Interpretation; ask operator |
| SC02 | Receive/serve averages 0–3 vs normalized written key | Match actual formula; R3.02 | Approved; operator pending |
| SC03 | Ace/error percentage denominator includes aces vs written key | All attempts; R3.04 | Approved; operator pending |
| SC04 | Error penalty 3 | No source formula change; retain intentional weighting | Approved; operator pending |
| SC05 | Uniform % fraction storage, display format, dash for zero denominator | Avoid source scale inconsistency | Approved dash; format convention proposed |
| SC06 | Block positives include touches/assists | Retain real formula; avoid unused legacy formula | Approved; overlap question pending |
| SC07 | Context-specific hitting, rotation differential, per-set counts | Derived from observed counts, no extra action data except participation/context | Approved; validate utility |
| SC08 | Stable player identity, position/roster history instead of row | Prevent fragile cross-sheet aggregation | Approved |
| SC09 | Separate matches even against same opponent | Avoid merging pool/bracket encounters | Approved |
| SC10 | Participation and unknown distinction | Avoid invalid per-set denominator | Approved; tri-state proposal |
| SC11 | Optional score/rotation auto, lineup/substitutions | Reduce manual tally, no rule engine | Approved; rotation progression provisional |
| SC12 | One SQLite data source; automatic season rotation and all summary reports | Remove duplicate sheets/copying | Approved |
| SC13 | Consolidated Excel snapshot with Stat Key/version; no live formulas | Report portability, no duplicated calculation authority | Approved; sheet names provisional |
| SC14 | Notes at set/match/tournament plus player-set | Preserve source notes, add useful context | Approved |
| SC15 | Backups, undo/redo, local autosave | Data reliability; no persistent event log | Approved |
| SC16 | Historical migration not supported | Start fresh; no invented actions or reconstructed unavailable detail | Approved |

Review comparisons with end user using END_USER_VALIDATION.md. For changes after R01, add source reference, old/new methodology, rationale, approval and test impact.
