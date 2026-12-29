import type { EntryHistory } from "../../model/recording";
import { effectiveAction, type CorrectionSource } from "../recording/recording";
import { historyChangeLabels, historyCounterLabels, historyKindLabels, historyNameIds, historyPlayerLabel } from "../recording/historyLabels";

export function ReviewHistory({ entries, setNumbers, onCorrect }: {
  entries: EntryHistory[];
  setNumbers: ReadonlyMap<number, number>;
  onCorrect: (setId: number, source: CorrectionSource) => void;
}) {
  const names = historyNameIds(entries);
  return <section className="panel data-panel" aria-labelledby="entry-history">
    <h2 id="entry-history">Entry history</h2>
    <p>Newest saves first. Set numbers are shown as saved. Older totals may have no entries.</p>
    {!entries.length ? <p>No saved history for this selection.</p> :
      <div className="grid-scroll history-scroll" role="region" aria-label="Saved entry history" tabIndex={0}>
        <table aria-label="Saved entry history">
          <thead><tr>
            <th scope="col">Entry</th><th scope="col">Set at save</th><th scope="col">Operation</th>
            <th scope="col">Changes</th><th scope="col">Status</th><th scope="col">Correct</th>
          </tr></thead>
          <tbody>{entries.map((entry) => {
            const source = effectiveAction(entry);
            const setId = entry.set_id;
            const currentNumber = setId === null ? undefined : setNumbers.get(setId);
            const status = entry.undone ? "Undone" : entry.superseded ? "Superseded" : source ? "Effective" :
              entry.kind === "correct" ? "Result player deleted" : "—";
            return <tr key={entry.id}>
              <th scope="row">#{entry.id}<br /><time dateTime={entry.committed_at}>
                {new Date(entry.committed_at).toLocaleString()}
              </time></th>
              <td>Set {entry.set_number}{setId === null && " (deleted)"}
                {currentNumber !== undefined && currentNumber !== entry.set_number && <div>Now Set {currentNumber}</div>}
              </td>
              <td>{historyKindLabels[entry.kind]}{entry.related_id !== null && ` · #${entry.related_id}`}</td>
              <td>{entry.new_number !== null && `Renumbered to Set ${entry.new_number}`}
                {entry.players.map((player, index) => <div key={index}>
                  <strong>{historyPlayerLabel(player, names)}</strong>
                  {historyChangeLabels(player.changes).map((label) => <div key={label}>{label}</div>)}
                </div>)}
              </td>
              <td>{status}{source && <div>{source.name} · {historyCounterLabels.get(source.counter)}</div>}</td>
              <td>{source && setId !== null && <button onClick={() => onCorrect(setId, source)}
                aria-label={`Correct entry #${entry.id}`}>Correct…</button>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
  </section>;
}
