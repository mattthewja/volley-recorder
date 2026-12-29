import { useState } from "react";
import type { EntryHistory, SetRecording } from "../../model/recording";
import { Jersey } from "../../ui/Jersey";
import { selectedHistory, selectedSets, summarizeMatch, toggleSet, type ReviewPlayer, type SetSelection } from "./reviewStats";
import { displayStat, metricDisplay } from "../../statistics/statDisplay";
import { actions, playerMetrics, statGroups, sumCounts, type Counts, type Participation } from "../../statistics/stats";
import type { CorrectionSource } from "../recording/recording";
import { ReviewHistory } from "./ReviewHistory";
import { outcomeLabel } from "../matches/ResultDialogs";

type Category = "Summary" | "All" | (typeof statGroups)[number]["name"];
type Metric = keyof ReturnType<typeof playerMetrics>;
type Column = {
  id: string;
  label: string;
  value: (counts: Counts, metrics: ReturnType<typeof playerMetrics>) => number | null;
  format: (value: number) => string;
};

const metricGroups: Record<Exclude<Category, "All">, Metric[]> = {
  Summary: ["attackAttempts", "kills", "attackErrors", "hitting", "serveAttempts", "serveAverage", "receiveAttempts", "receiveAverage", "points"],
  Attack: ["attackAttempts", "is", "oos", "unknown", "kills", "continued", "attackErrors", "hitting", "isHitting", "oosHitting"],
  Serving: ["serveAttempts", "serveAverage", "aceRate", "serveErrorRate", "aceErrorRatio"],
  Receiving: ["receiveAttempts", "receiveAverage", "perfectPassRate"],
  Setting: [],
  Digging: ["digAttempts", "digRate"],
  Blocking: ["blockPositive", "blockRate"],
};

function columnsFor(category: Category): Column[] {
  const raw = category === "All" ? actions : statGroups.find(({ name }) => name === category)?.actions ?? [];
  const metrics = metricDisplay.filter(([id]) => category === "All" || metricGroups[category].includes(id));
  return [
    ...raw.map(([id, label]): Column => ({ id, label, value: (counts) => counts[id] ?? 0, format: String })),
    ...metrics.map(([id, label, format]): Column => ({ id, label, value: (_, values) => values[id], format })),
  ];
}

export function MatchReview({ snapshots, history, trackResults, onOpenSet }: {
  snapshots: SetRecording[];
  history: EntryHistory[];
  trackResults: boolean;
  onOpenSet: (id: number, source?: CorrectionSource) => void;
}) {
  const [selection, setSelection] = useState<SetSelection>("all");
  const [category, setCategory] = useState<Category>("Summary");
  const sets = selectedSets(snapshots, selection);
  const summary = summarizeMatch(sets);
  const columns = columnsFor(category);
  const selectedIds = new Set(sets.map(({ set }) => set.id));
  return <>
    <section className="review-filter panel">
      <header className="section-heading">
        <h2>Match Review</h2>
        <p className="count-chip" role="status">{sets.length} of {snapshots.length} sets selected</p>
      </header>
      <div className="toolbar" role="group" aria-label="Sets in review">
        <button aria-pressed={selection === "all"} onClick={() => setSelection("all")}>All sets</button>
        {snapshots.map(({ set }) => <button key={set.id} aria-pressed={selectedIds.has(set.id)}
          onClick={() => setSelection(toggleSet(snapshots, selection, set.id))}>Set {set.number}</button>)}
        <button className="quiet" onClick={() => setSelection([])} disabled={!sets.length}>Clear set selection</button>
      </div>
    </section>
    {sets.length === 0 ? <p>{snapshots.length ? "Select at least one set to see recorded totals." : "This match has no sets to review."}</p> : <>
      <section className="panel data-panel">
      <h2>Combined recorded totals</h2>
      <div className="toolbar stat-filter" role="group" aria-label="Review stat category">
        {(["Summary", ...statGroups.map(({ name }) => name), "All"] as const).map((name) =>
          <button key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>)}
      </div>
      <ReviewTable label="Combined recorded totals" {...summary} columns={columns} />
      </section>
      <h2>Set breakdown</h2>
      {sets.map(({ set, recording }) => <details className="review-set" key={set.id}>
        <summary>Set {set.number} · {set.completed ? "Complete" : "In progress"}
          {set.outcome && ` · ${outcomeLabel[set.outcome]}`}
          {trackResults && set.score && ` · ${set.score.join("–")}`}
        </summary>
        <button onClick={() => onOpenSet(set.id)}>Open Set {set.number} in Recorder</button>
        <ReviewTable label={`Set ${set.number} recorded totals`} columns={columns}
          players={recording.players.map((player) => ({ ...player, counts: player.stats.counts, participation: player.stats.participation }))}
          team={sumCounts(recording.players.map(({ stats }) => stats.counts))} showParticipation />
        {recording.notes && <p className="review-note"><strong>Set notes:</strong> {recording.notes}</p>}
        {recording.players.filter(({ stats }) => stats.notes).map((player) =>
          <p className="review-note" key={player.id}><strong>{player.name} · Player {player.id}:</strong> {player.stats.notes}</p>)}
      </details>)}
    </>}
    <ReviewHistory entries={selectedHistory(history, selectedIds, selection === "all")}
      setNumbers={new Map(snapshots.map(({ set }) => [set.id, set.number]))} onCorrect={onOpenSet} />
  </>;
}

const participantLabel: Record<Participation, string> = { played: "Played", dnp: "Did not play", unknown: "Unknown" };

function ReviewTable({ label, columns, players, team, showParticipation }: {
  label: string;
  columns: Column[];
  players: (ReviewPlayer & { participation?: Participation })[];
  team: Counts;
  showParticipation?: boolean;
}) {
  const [sort, setSort] = useState({ id: "player", descending: false });
  const index = columns.findIndex(({ id }) => id === sort.id);
  const sortId = index < 0 ? "player" : sort.id;
  const descending = sortId === sort.id && sort.descending;
  function changeSort(id: string) {
    setSort({ id, descending: id === sortId ? !descending : id !== "player" });
  }
  function cells(counts: Counts) {
    const metrics = playerMetrics(counts);
    return columns.map(({ value }) => value(counts, metrics));
  }
  const rows = players.map((player) => ({ ...player, cells: cells(player.counts) })).sort((a, b) => {
    const alphabetic = a.name.localeCompare(b.name) || a.id - b.id;
    if (sortId === "player") return descending ? -alphabetic : alphabetic;
    const left = a.cells[index];
    const right = b.cells[index];
    if (left === null) return right === null ? alphabetic : 1;
    if (right === null) return -1;
    return (descending ? right - left : left - right) || alphabetic;
  });
  const teamCells = cells(team);
  const ariaSort = (id: string) => id === sortId ? (descending ? "descending" : "ascending") : undefined;
  const sortIndicator = (id: string) => id === sortId && <span aria-hidden="true"> {descending ? "↓" : "↑"}</span>;

  return <div className="grid-scroll" role="region" tabIndex={0} aria-label={label}>
    <table aria-label={label}>
      <thead><tr>
        <th scope="col" aria-sort={ariaSort("player")}><button onClick={() => changeSort("player")}>Player{sortIndicator("player")}</button></th>
        {showParticipation && <th scope="col">Participation</th>}
        {columns.map(({ id, label }) => <th key={id} className="numeric-cell" scope="col" aria-sort={ariaSort(id)}>
          <button onClick={() => changeSort(id)}>{label}{sortIndicator(id)}</button>
        </th>)}
      </tr></thead>
      <tbody>
        {rows.map((row) => <tr key={row.id}>
          <th scope="row">
            <span className="player-jersey-label">
              {row.jersey && <Jersey number={row.jersey} />}
              <span>
                {row.name}{rows.some((other) => other.id !== row.id && other.name === row.name) && ` · Player ${row.id}`}
                {row.position && <small className="table-player-position">{row.position}</small>}
              </span>
            </span>
          </th>
          {showParticipation && <td>{participantLabel[row.participation ?? "unknown"]}</td>}
          {columns.map(({ id, format }, index) => <td key={id} className="numeric-cell">{displayStat(row.cells[index], format)}</td>)}
        </tr>)}
      </tbody>
      <tfoot><tr><th scope="row">Team recorded total</th>
        {showParticipation && <td>–</td>}
        {columns.map(({ id, format }, index) => <td key={id} className="numeric-cell">{displayStat(teamCells[index], format)}</td>)}
      </tr></tfoot>
    </table>
  </div>;
}
