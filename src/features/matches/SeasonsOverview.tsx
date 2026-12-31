import { useState } from "react";
import { desktop } from "../../desktop/client";
import type { Overview, RecordRemoval } from "../../desktop/contracts";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";
import { CreateRecordDialog } from "../../ui/CreateRecordDialog";
import { nextTableSort, RecordActions, RecordActionsHeading, RecordLink, RecordRow, SortHeading, type TableSort } from "../../ui/RecordTable";
import { readSeasonFields, SeasonFields } from "./SeasonEditor";

const columns = [
  ["name", "Season"], ["start_date", "Start date"], ["players", "Players"], ["matches", "Matches"],
] as const;
type Column = typeof columns[number][0];

function countBySeason(rows: { season_id: number }[]) {
  const counts = new Map<number, number>();
  for (const { season_id } of rows) counts.set(season_id, (counts.get(season_id) ?? 0) + 1);
  return counts;
}

export function SeasonsOverview({ overview, busy, onOpen, onEdit, onRemove, onCreated }: {
  overview: Overview;
  busy: boolean;
  onOpen: (id: number) => void;
  onEdit: (id: number) => void;
  onRemove: (removal: RecordRemoval) => Promise<string | null>;
  onCreated: (id: number) => void;
}) {
  const [create, setCreate] = useState(false);
  const [sort, setSort] = useState<TableSort<Column>>({ column: "start_date", descending: true });
  const players = countBySeason(overview.memberships);
  const matches = countBySeason(overview.matches);
  const rows = overview.seasons.map((season) => ({
    ...season, players: players.get(season.id) ?? 0, matches: matches.get(season.id) ?? 0,
  })).sort((a, b) => {
    const left = a[sort.column];
    const right = b[sort.column];
    const order = typeof left === "number" && typeof right === "number"
      ? left - right : String(left).localeCompare(String(right), undefined, { numeric: true });
    return (sort.descending ? -order : order) || b.id - a.id;
  });

  return <section className="panel data-panel" aria-labelledby="seasons-heading">
    <div className="section-heading">
      <h2 id="seasons-heading">Seasons</h2>
      <button type="button" className="primary" disabled={busy} onClick={() => setCreate(true)}>New season…</button>
    </div>
    {rows.length === 0 ? <p>No seasons yet.</p> :
      <div className="grid-scroll directory-table seasons-table" role="region" aria-label="Seasons" tabIndex={0}>
        <table aria-label="Seasons">
          <thead><tr>
            {columns.map(([id, label]) => <SortHeading key={id} label={label} disabled={busy}
              numeric={id === "players" || id === "matches"}
              direction={sort.column === id ? sort.descending ? "descending" : "ascending" : undefined}
              onSort={() => setSort(nextTableSort(sort, id))} />)}
            <RecordActionsHeading />
          </tr></thead>
          <tbody>{rows.map((season) => {
            const label = `${season.name} · ${season.start_date}`;
            return <RecordRow key={season.id} busy={busy} onOpen={() => onOpen(season.id)}>
              <th scope="row"><RecordLink label={label} busy={busy} onOpen={() => onOpen(season.id)}>{season.name}</RecordLink></th>
              <td>{season.start_date}</td>
              <td className="numeric-cell">{season.players}</td>
              <td className="numeric-cell">{season.matches}</td>
              <td className="roster-row-tools"><ConfirmRemoval label="Delete season…" title={`Delete ${season.name}?`}
                details={`This permanently removes the season, its ${season.matches} matches, their sets and history, and all season memberships. Player profiles remain in the directory. Undo cannot restore this season.`}
                confirmLabel="Delete season permanently" busy={busy}
                onConfirm={() => onRemove({ kind: "season", season_id: season.id, expected_name: season.name })}
                renderTrigger={(open) => <RecordActions label={label} busy={busy} actions={[
                  { label: "Edit season", run: () => onEdit(season.id) },
                  { label: "Delete season…", run: open, destructive: true },
                ]} />} /></td>
            </RecordRow>;
          })}</tbody>
        </table>
      </div>}
    {create && <CreateRecordDialog title="New season" onClose={() => setCreate(false)} onCreated={onCreated}
      onCreate={(fields) => desktop.setup({ kind: "season", ...readSeasonFields(fields) })}>
      <SeasonFields />
    </CreateRecordDialog>}
  </section>;
}
