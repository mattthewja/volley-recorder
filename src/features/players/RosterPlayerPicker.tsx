import { useState } from "react";
import type { Player, Role, RosterDetails, Season, SeasonMembership } from "../../model/roster";
import { Jersey } from "../../ui/Jersey";
import { PositionBadge } from "../../ui/PositionBadge";
import { ActionDialog } from "../../ui/ActionDialog";
import {
  emptyRosterFilters, filterSeasonRoster, rosterFilterFields, rosterFilterOptions,
} from "../matches/seasonRosterFilters";
import { PlayerFilterChoices } from "./PlayerFilterChoices";
import { searchText } from "./playerSearch";

export type RosterPickerData = {
  players: Player[];
  memberships: SeasonMembership[];
  seasons: Season[];
  roles: Role[];
  initialSeasonId?: number;
};

const noSeasonDetails: RosterDetails = { jersey: null, position: null, team_role: null, year: null };

export function ComparisonPlayersDialog({ selected, onApply, onClose, ...data }: RosterPickerData & {
  selected: number[];
  onApply: (ids: number[]) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(selected);
  return <ActionDialog title="Players to compare" className="player-picker-dialog" submitLabel="Apply"
    onClose={onClose} onSave={async () => { onApply(draft); return null; }}>
    <RosterPlayerPicker {...data} autoFocus selected={draft} onChange={setDraft} />
  </ActionDialog>;
}

export function RosterPlayerPicker({ players, memberships, seasons, roles, initialSeasonId, selected, onChange, autoFocus }: RosterPickerData & {
  selected: number[];
  onChange: (ids: number[]) => void;
  autoFocus?: boolean;
}) {
  const [rosterId, setRosterId] = useState(initialSeasonId !== undefined && seasons.some((season) => season.id === initialSeasonId)
    ? String(initialSeasonId) : "all");
  const [filters, setFilters] = useState(emptyRosterFilters);
  const roster = new Map(memberships.filter(({ season_id }) => String(season_id) === rosterId)
    .map(({ player_id, details }) => [player_id, details]));
  const nameCounts = new Map<string, number>();
  for (const { name } of players) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  const rows = players.filter(({ id }) => rosterId === "all" || roster.has(id)).map((player) => ({
    player, details: roster.get(player.id) ?? noSeasonDetails,
    label: `${player.name}${nameCounts.get(player.name)! > 1 ? ` · Player ${player.id}` : ""}`,
  })).sort((a, b) => a.player.name.localeCompare(b.player.name) || a.player.id - b.player.id);
  const visible = filterSeasonRoster(rows, filters);
  const selectedIds = new Set(selected);
  const positionColors = new Map(roles.map(({ name, color }) => [searchText(name), color]));

  return <>
    <label>Roster
      <select value={rosterId} onChange={(event) => {
        setRosterId(event.target.value);
        setFilters({ ...emptyRosterFilters, search: filters.search });
      }}>
        <option value="all">All players · no season roster</option>
        {seasons.map((season) => <option key={season.id} value={season.id}>{season.name}</option>)}
      </select>
    </label>
    <div className="toolbar player-filters" role="group" aria-label="Player picker filters">
      <label className="inline player-search">{rosterId === "all" ? "Search names" : "Search names or jerseys"}
        <input type="search" autoFocus={autoFocus} value={filters.search} onChange={(event) =>
          setFilters({ ...filters, search: event.target.value })} onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }} />
      </label>
      {rosterId !== "all" && rosterFilterFields.filter(({ field }) => field !== "year").map((filter) => {
        const choices = filters.selected[filter.field] ?? [];
        return <PlayerFilterChoices key={filter.field} title={filter.title} selected={choices}
          options={rosterFilterOptions(rows, filter, choices)}
          onChange={(values) => setFilters({ ...filters, selected: { ...filters.selected, [filter.field]: values } })} />;
      })}
    </div>
    <div className="toolbar picker-selection">
      <p role="status">{visible.length} matching · {selected.length} selected</p>
      <button type="button" title="Replace the selection with all matching players" disabled={!visible.length} onClick={() =>
        onChange(visible.map(({ player }) => player.id))}>Use matching players</button>
      <button type="button" disabled={!selected.length} onClick={() => onChange([])}>Clear selection</button>
    </div>
    <div className="grid-scroll picker-table" tabIndex={0} role="region" aria-label="Selectable players">
      <table aria-label="Selectable players">
        <thead><tr>
          <th scope="col">Select</th><th scope="col">Player</th>
          {rosterId !== "all" && <>
            <th scope="col">Jersey</th><th scope="col">Volleyball position</th><th scope="col">Team role</th>
          </>}
        </tr></thead>
        <tbody>
          {visible.map(({ player, details, label }) => <tr key={player.id}>
            <td><input type="checkbox" aria-label={`Select ${label}`} checked={selectedIds.has(player.id)}
              onChange={(event) => onChange(event.target.checked ? [...selected, player.id] : selected.filter((id) => id !== player.id))} /></td>
            <th scope="row">{label}{player.archived && <small> · Archived</small>}</th>
            {rosterId !== "all" && <>
              <td>{details.jersey ? <Jersey number={details.jersey} /> : "—"}</td>
              <td>{details.position ? <PositionBadge position={details.position}
                color={positionColors.get(searchText(details.position))} /> : "—"}</td>
              <td>{details.team_role ?? "—"}</td>
            </>}
          </tr>)}
          {!visible.length && <tr><td colSpan={rosterId === "all" ? 2 : 5}>No players match.</td></tr>}
        </tbody>
      </table>
    </div>
  </>;
}
