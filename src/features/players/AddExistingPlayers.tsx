import { useState } from "react";
import type { DirectoryChange, Overview, RosterCopyRow } from "../../desktop/contracts";
import type { Season } from "../../model/roster";
import { ActionDialog } from "../../ui/ActionDialog";
import { rosterFields, rosterSources } from "./rosterCopy";

export function AddExistingPlayers({ target, overview, onChange, onClose, onAdded }: {
  target: Season;
  overview: Overview;
  onChange: (change: DirectoryChange) => Promise<string | null>;
  onClose: () => void;
  onAdded: (count: number) => void;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const [importDetails, setImportDetails] = useState(false);
  const [sourceIds, setSourceIds] = useState<Partial<Record<number, string>>>({});
  const rows = overview.players.flatMap((player) => {
    const memberships = overview.memberships.filter(({ player_id }) => player_id === player.id);
    if (player.archived || memberships.some(({ season_id }) => season_id === target.id)) return [];
    const sources = rosterSources(target, overview.seasons, memberships)
      .filter(({ details }) => rosterFields.some(([field]) => details[field] !== null));
    return [{ player, sources }];
  });
  const selectedRows = rows.filter(({ player }) => selected.includes(player.id));
  const missingSource = importDetails && selectedRows.some(({ player, sources }) =>
    sourceIds[player.id] && !sources.some(({ season }) => String(season.id) === sourceIds[player.id]));

  return <ActionDialog title={`Add existing players · ${target.name}`} toastErrors
    submitLabel="Add selected players" disabled={!selectedRows.length || missingSource} onClose={onClose}
    onSave={async () => {
      const imports: RosterCopyRow[] = importDetails ? selectedRows.flatMap(({ player, sources }) => {
        const source = sources.find(({ season }) => String(season.id) === sourceIds[player.id]);
        return source ? [{
          player_id: player.id, source_id: source.season.id, expected_source: source.details,
          fields: rosterFields.filter(([field]) => source.details[field] !== null).map(([field]) => field),
        }] : [];
      }) : [];
      const failure = await onChange({
        kind: "add_season_players", season_id: target.id,
        player_ids: selectedRows.map(({ player }) => player.id), imports,
      });
      if (failure) return failure;
      onAdded(selectedRows.length);
      return null;
    }}>
    {rows.length ? <>
      <label className="inline">
        <input type="checkbox" checked={importDetails} onChange={(event) => setImportDetails(event.target.checked)} />
        Import season details
      </label>
      {importDetails && <p>Choose a source season for each player whose jersey, position, team role, or year you want to import.</p>}
      <div className="dialog-picker">
        {rows.map(({ player, sources }) => {
          const name = `${player.name} · Player ${player.id}`;
          const sourceId = sourceIds[player.id] ?? "";
          const source = sources.find(({ season }) => String(season.id) === sourceId);
          const unavailable = sourceId !== "" && !source;
          return <div className="existing-roster-player" key={player.id}>
            <label className="inline">
              <input type="checkbox" checked={selected.includes(player.id)} onChange={(event) => {
                const checked = event.target.checked;
                setSelected((current) => checked ? [...current, player.id] : current.filter((id) => id !== player.id));
              }} />
              {name}{player.preferred_position && ` · ${player.preferred_position}`}
            </label>
            {importDetails && selected.includes(player.id) && <div className="roster-source">
              {sources.length > 0 || unavailable ? <label>Source season
                <select aria-label={`Source season for ${name}`} value={sourceId}
                  onChange={(event) => setSourceIds({ ...sourceIds, [player.id]: event.target.value })}>
                  <option value="">Add without importing</option>
                  {unavailable && <option value={sourceId} disabled>Previous source no longer available</option>}
                  {sources.map(({ season }) => <option key={season.id} value={season.id}>{season.name} · {season.start_date}</option>)}
                </select>
              </label> : <small>No season details to import.</small>}
              {source && <small>{rosterFields.flatMap(([field, label]) =>
                source.details[field] === null ? [] : [`${label}: ${source.details[field]}`]).join(" · ")}</small>}
            </div>}
          </div>;
        })}
      </div>
    </> : <p>No available directory players to add.</p>}
  </ActionDialog>;
}
