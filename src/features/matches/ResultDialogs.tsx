import { useState } from "react";
import type { MatchResultChange, SetChange } from "../../desktop/contracts";
import type { Outcome, Score, SetSummary } from "../../model/recording";
import type { Match } from "../../model/roster";
import { ActionDialog } from "../../ui/ActionDialog";

export const outcomeLabel = { won: "Won", lost: "Lost", tied: "Tied" } as const;

function scorePair(fields: FormData): Score | null {
  const team = fields.get("team");
  const opponent = fields.get("opponent");
  if (!team && !opponent) return null;
  if (!team || !opponent) throw new Error("Enter both values or leave both blank.");
  return [Number(team), Number(opponent)];
}

function ScoreFields({ labels, values, placeholder }: { labels: [string, string]; values: Score | null; placeholder?: Score | null }) {
  return <div className="score-inputs">
    <label>{labels[0]} <input name="team" type="number" min="0" max="4294967295"
      defaultValue={values?.[0] ?? ""} placeholder={placeholder?.[0]?.toString()} /></label>
    <label>{labels[1]} <input name="opponent" type="number" min="0" max="4294967295"
      defaultValue={values?.[1] ?? ""} placeholder={placeholder?.[1]?.toString()} /></label>
  </div>;
}

export function SetResultDialog({ set, opponent, onClose, onSave }: {
  set: SetSummary;
  opponent: string;
  onClose: () => void;
  onSave: (change: SetChange) => Promise<string | null>;
}) {
  return <ActionDialog title={`${set.completed ? "Edit result for" : "Complete"} Set ${set.number}`}
    submitLabel={set.completed ? "Save result" : "Complete set"} onClose={onClose}
    onSave={(fields) => {
      const winner = fields.get("outcome");
      return onSave({kind: "result", set_id: set.id, score: scorePair(fields),
        outcome: winner === "won" || winner === "lost" ? winner : null });
    }}>
    <ScoreFields labels={["Our points", `${opponent} points`]} values={set.score} />
    <label>Winning side <select name="outcome" defaultValue={set.outcome_override ?? ""}>
      <option value="">Use score if entered</option><option value="won">Our team</option><option value="lost">{opponent}</option>
    </select></label>
    <p className="unavailable">A score and winning side are optional.</p>
  </ActionDialog>;
}

export function MatchResultDialog({ match, onSave, onClose }: {
  match: Match;
  onSave: (change: MatchResultChange) => Promise<string | null>;
  onClose: () => void;
}) {
  const [tracking, setTracking] = useState(match.track_results);
  return <ActionDialog title={match.completed ? "Edit match result" : "Complete match"} submitLabel="Save match status" onClose={onClose}
    onSave={(fields) => {
      const outcome = fields.get("outcome");
      return onSave({ match_id: match.id, completed: fields.has("completed"), track_results: tracking,
        tally: tracking ? scorePair(fields) : null,
        outcome: outcome === "won" || outcome === "lost" || outcome === "tied" ? outcome : null });
    }}>
    <label className="inline"><input type="checkbox" name="completed" defaultChecked />Mark match complete</label>
    <label className="inline"><input type="checkbox" checked={tracking} onChange={(event) => setTracking(event.target.checked)} />
      Track scores and results for this match
    </label>
    <fieldset className="dialog-fields" hidden={!tracking} disabled={!tracking}>
      <p>{match.calculated_tally ? `From completed sets: ${match.calculated_tally.join("–")}.` : "A complete set tally is unavailable."}</p>
      <ScoreFields labels={["Our sets won (override)", `${match.opponent} sets won (override)`]}
        values={match.tally_override} placeholder={match.calculated_tally} />
      <label>Match result <select name="outcome" defaultValue={match.outcome_override ?? ""}>
        <option value="">Calculate from set tally</option>
        {Object.entries(outcomeLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </fieldset>
  </ActionDialog>;
}
