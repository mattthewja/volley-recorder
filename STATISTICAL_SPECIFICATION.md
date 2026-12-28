# Statistical specification — baseline R01
**Authority:** Approved questionnaire decisions, plus source definitions retained unless explicitly changed. Pending ambiguities are identified below; do not claim end-user confirmation. Source locations: SOURCE_COMPARISON.md. Percent formula outputs below are fractions formatted as percentages, not percentage points; export numeric fractions with Excel percentage formats.

## Recorded player-set fields
Each is a nonnegative integer; default 0 means recorded count zero, not proof an action never occurred. No permanent action/rally log. Store participation, optional playing position override and notes separately.

### Attack (9 counters)
| Context | Kill | Continued rally | Error |
|---|---|---|---|
| In-system | is_k | is_c | is_e |
| Out-of-system | oos_k | oos_c | oos_e |
| Unclassified | unk_k | unk_c | unk_e |

In-system/out-of-system refer to attack situation; exact operational boundary needs operator validation. Attempt = deliberate attempt to score, free ball not counted unless it scores (confirm unusual scoring free ball classification). Kill = immediate point from attack; error = attack immediately awards opponent point; continuation = neither. Unknown context is not an unknown outcome: choose observed outcome and unknown context. Exactly one bin per recorded attack. No automatic assist, score, rotation increment.

### Serving (5)
| Field | Definition | Weight |
|---|---|---:|
| ace | Serve directly scores; no playable return | 0 |
| s1 | Only one effective opponent hitting option; includes forced overpass | 1 |
| s2 | Two effective options | 2 |
| s3 | Three effective options | 3 |
| serve_error | Immediate lost point (net, out, foot fault etc.) | 3 |

Exactly one per recorded serve. Lower average is better; error penalty intentionally equals 3, not 4.

### Receiving (4)
r0 (aced/no effective hitters, 0); r1 (one effective hitter or overpass, 1); r2 (two options, 2); r3 (all three effective options, 3). One per recorded reception; higher average is better.

### Setting (2)
assist: set directly leading to kill. setting_error: unhittable set, even if team keeps rally alive via free ball. No total set attempts; record assist separately, never infer from kill.

### Digging (2)
dig_success: defensive play keeps ball playable; includes block covers, excludes free-ball passes and serve reception. dig_error: failed defense including poor positioning preventing contact, when operator assigns responsibility.

### Blocking (5)
block_kill: immediate point from block; block_nonkill: ball returned to opponent court without immediate point; block_assist: successful closure without being actual blocker, no gap; block_touch: slows/deflects ball into own court, excludes touch out; block_error: fault, gap, tooling etc.

Retain five categories and contribution formula. Whether one player may receive multiple credits for one block is unresolved. Do not force exclusivity or infer another player's assist; counters independent; label ratio as positive contribution rate rather than unique attempt rate until clarified.

**Total: 27 stored numerical player counters (9+5+4+2+2+5).** Original source had 22. Notes and participation not numerical performance counters.

## Derived metrics
Let IS, OOS, U be row sums of the attack matrix; A=IS+OOS+U; K=is_k+oos_k+unk_k; E=is_e+oos_e+unk_e; C=A−K−E. S=ace+s1+s2+s3+serve_error; R=r0+r1+r2+r3; D=dig_success+dig_error; Bpos=block_kill+block_nonkill+block_assist+block_touch.

| Metric | Formula | Display |
|---|---|---|
| Attack attempts | A, and IS/OOS/U separately | integer |
| Kills / errors | K / E as separate counts | integer |
| Hitting avg | (K−E)/A | 3 decimals; negative permitted |
| IS hitting | (is_k−is_e)/IS | 3 decimals |
| OOS hitting | (oos_k−oos_e)/OOS | 3 decimals |
| Serve attempts | S | integer |
| Serve avg | (s1+2s2+3s3+3serve_error)/S | 0–3, 2 decimals, lower better |
| Ace % | ace/S | % |
| Service error % | serve_error/S | % |
| Ace/error ratio | ace/serve_error | ratio, 2 decimals |
| Receive attempts | R | integer |
| Receive avg | (r1+2r2+3r3)/R | 0–3, 2 decimals |
| Perfect pass % | r3/R | % |
| Dig % | dig_success/D | % |
| Blocking % | Bpos/(Bpos+block_error) | % |
| Player points | K+ace+block_kill | integer |
| Counts per set played | selected count / known played sets | 2 decimals; withhold if participation uncertain in scope |

Zero denominator = null internally, en dash displayed, blank numeric cell in export (explain in Stat Key). Never produce NaN/infinity/0 as substitute. A known zero numerator with positive denominator is zero. Round only for display; use raw counts across aggregations. Do not average individual or set averages; recompute team totals from summed counts.

## Rotation and score
Rotation IDs 1 Setter, 2 OH1, 3 MB1, 4 OP, 5 OH2, 6 MB2 (source serving-role labels, not physical court positions). Four independent counts per rotation/set: SW (serve win), SL (serve loss), RW (receive win), RL (receive loss). Breakpoint = SW/(SW+SL); sideout = RW/(RW+RL); differential = SW+RW−SL−RL. Sum by corresponding role/rotation across sets, with denominator-weighted calculations; verify role mapping before release.

Optional auto mode: initialize current rotation and serving/receiving state (and current score, default 0–0 for new set); on explicit our/opponent point, update pre-point rotation's appropriate bucket + score, then set serving state to winner. Advance rotation cyclically on receive win only (tentative convention; confirm with operator); otherwise no advance. One atomic operation, undo reverts all. Manual score/state correction must not invent prior rotation statistics. Manual counter editing should not infer score. No auto-end or mandatory score/lineup. Player actions never affect score. Allow unknown/untracked score or rotation; require known state only for automated tally mode. Avoid duplicate point entry when switching modes.

## Corrections and participation
Raw cells editable; derived cells read-only. Reclassify by moving counts between bins via explicit edit (one transaction where possible); never store independent editable attempts/kills that conflict with matrix. Disallow negative/fractional counts; non-blocking warnings for possible inconsistencies (e.g., observed points exceed known score; rotation tally totals differ). Do not adjust missing statistics automatically. DNP with positive counts contradictory: explicitly resolve; zero recorded counts and played valid. Unknown participation must not be treated as DNP. Optional score, lineup and notes do not gate actions.

## Calculation fixtures (independent expected values)
- Attacks IS=(3,1,1), OOS=(2,2,1), unknown=(1,0,1): A=12, K=6,E=3,C=3; overall .250; IS .400, OOS .200. Unknown contributes to overall only.
- Serves (ace,s1,s2,s3,error)=(2,3,2,1,2): S=10, avg 1.6, ace 20%, error 20%, ratio 1.0.
- Reception (1,2,3,4): R=10, avg 2.0, perfect 40%.
- Dig (7,3): 70%; block (kill,nonkill,assist,touch,error)=(2,3,4,1,2): positive 10, ratio 10/12=83.333…%. Points from above K6, ace2, kill block2 =10.
- Rotation (SW,SL,RW,RL)=(3,2,4,1): breakpoint 60%, sideout 80%, differential +4.
- Averages: 3 kills/5 attempts and 6 kills/20 attempts with 4 errors = (9−4)/25=.200, not .350.
- Zero attempts all derived ratios null; 2 aces/0 errors gives ace/error ratio null, ace % valid when S>0. All continued attacks yield .000. Errors only yield −1.000.
