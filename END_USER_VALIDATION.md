# End-user validation checklist
**Status:** Pending. Project requester approved six rounds; operator has not yet confirmed the revised methodology. Use this as a short validation session, not another feature-discovery exercise. Record respondent/date and resolution in DECISIONS and SOURCE_COMPARISON.

## Statistical review — ask first
- [ ] Attack classification: define in-system vs out-of-system precisely; confirm classification of scored free balls and unknown context. Confirm nine bins and context-specific averages; unknown included overall only.
- [ ] Serving/receiving: verify hit-option ratings and overpass classification; 0–3 average, lower serving better/higher receiving better. Confirm serve error same penalty as 3, all serves including ace in denominator, source Stat Key corrections.
- [ ] Blocking: can a single player receive multiple credits for one interaction? Who receives block assist? Confirm distinction touch/nonkill/error and whether coverage/gaps credited without touch. Keep positive contribution ratio; do not call unique-attempt success rate where overlap allowed.
- [ ] Setting: confirm assist attribution and unhittable-set rule; no inferred assists, no total attempts.
- [ ] Digging: confirm block cover inclusion and positioning-error attribution; exclude free balls/receptions.
- [ ] Points: confirm kills+aces+kill blocks; individual points separate from team score.
- [ ] Rotation: confirm numbered role convention (1 S, 2 OH1, 3 MB1, 4 OP, 5 OH2, 6 MB2) and whether labels remain comparable between sets. Verify that manual entry and the show/hide control are useful.
- [ ] Participation: distinguish played zero, DNP, unknown; confirm per-set metrics should be withheld if denominator uncertain.
- [ ] Verify undefined ratio dash (including aces with no errors), percentage presentation and rounding; check sample calculations.

## Usability trial
Observe current process for 5–10 minutes. Ask which stats missed when coaching, keyboard/mouse habits, correction workflow, and actual recording split between live/video. Use early prototype for one real set, then repeat or compare with source workflow where practical.
- [ ] Select player/action quickly; try all statistical families and unknown context.
- [ ] Stop, resume, correct wrong player, undo/redo, edit raw count.
- [ ] Enter partial stats without forced setup or reconciliation.
- [ ] Record a point and verify rotation tallies do not change. Show the rotation details, enter or correct a manual tally, and hide the panel again.
- [ ] Complete set, add set, edit completed set; reopen after restart.
- [ ] Check notes while keyboard shortcuts not active; evaluate key assignments in real environment.
- [ ] Check both platform layouts where available, light/dark, readability.

Record actual times/actions or user observations; no fabricated speed improvement.

## Report and portability review
- [ ] Compare identical synthetic counts with hand-calculated rates (fixtures in spec).
- [ ] View set/match/tournament/season totals and rotation report; filter opponent/player/position; distinguish repeated encounters.
- [ ] Inspect consolidated Excel snapshot (all raw and derived metrics, Stat Key, notes, participation), confirm sharing workflow. No historical import expected.
- [ ] Backup/restore procedure understood; Excel export is not a recoverable backup.

## Resolution log template
| ID | Question | User response / evidence | Outcome | Date |
|---|---|---|---|---|
| EV-01 | Attack context | Pending | Pending | — |
| EV-02 | Serve/receive methodology | Pending | Pending | — |
| EV-03 | Blocking overlap | Pending | Pending | — |
| EV-04 | Rotation convention | Pending | Pending | — |
| EV-05 | Live/video interaction | Pending | Pending | — |
| EV-06 | Exports/analysis | Pending | Pending | — |

Approval changes affecting formula/schema/workflow must update source comparison, requirements, decisions, tests and specification version. Do not delay foundation or initial prototype solely for validation, but do not represent unconfirmed statistical rules as operator-approved.
