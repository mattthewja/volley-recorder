import { useState } from "react";
import type { RecordRemoval } from "../../desktop/contracts";
import type { Player, Role, Season, SeasonMembership } from "../../model/roster";
import { Jersey } from "../../ui/Jersey";
import { PositionBadge } from "../../ui/PositionBadge";
import { PlayerFilterChoices } from "../players/PlayerFilterChoices";
import { searchText } from "../players/playerSearch";
import { ReportControls } from "../players/ReportControls";
import {
  formatReportValue, participationSummary, reportCategories, reportValue, type ReportMetric, type summarizePlayerReport,
} from "../players/playerReport";
import { initialReportSelection, usePlayerReport, type ReportSelection } from "../players/reportSelection";
import { rosterFields } from "../players/rosterCopy";
import { RemoveSeasonMembership } from "../players/RemoveSeasonMembership";
import { RosterRowActions } from "./RosterRowActions";
import { emptyRosterFilters, filterSeasonRoster, rosterFilterFields, rosterFilterOptions, type RosterFilters, type RosterPlayer } from "./seasonRosterFilters";

const noRosterMatches = "No players match the roster filters.";

export function SeasonRoster({ season, seasons, memberships, players, roles, busy, onOpen, onEdit, onRemove }: {
  season: Season;
  seasons: Season[];
  memberships: SeasonMembership[];
  players: Player[];
  roles: Role[];
  busy: boolean;
  onOpen: (playerId: number, selection?: ReportSelection) => void;
  onEdit: (playerId: number) => void;
  onRemove: (removal: RecordRemoval) => Promise<string | null>;
}) {
  const [view, setView] = useState<"details" | "statistics">("details");
  const [selection, setSelection] = useState(() => initialReportSelection(season.id));
  const [seasonFilters, setSeasonFilters] = useState<Partial<Record<number, RosterFilters>>>({});
  const filters = seasonFilters[season.id] ?? emptyRosterFilters;
  const filtering = filters.search.trim() !== "" || Object.values(filters.selected).some((values) => values?.length);
  const setFilters = (next: RosterFilters) => setSeasonFilters((current) => ({ ...current, [season.id]: next }));
  const stats = view === "statistics";
  const { report, error, emptySelection, reload } = usePlayerReport(selection, season.id, stats && memberships.length > 0);
  const byId = new Map(players.map((player) => [player.id, player]));
  const positionColors = new Map(roles.map(({ name, color }) => [searchText(name), color]));
  const counts = new Map<string, number>();
  for (const { name } of players) counts.set(name, (counts.get(name) ?? 0) + 1);
  const roster = memberships.flatMap(({ player_id, details }) => {
    const player = byId.get(player_id);
    return player ? [{ player, details, label: counts.get(player.name)! > 1 ? `${player.name} · Player ${player.id}` : player.name }] : [];
  });
  const visibleRoster = filterSeasonRoster(roster, filters);
  const metrics = reportCategories.find(({ name }) => name === selection.category)!.metrics;

  return <>
    <div className="toolbar roster-view" data-roster-view={view} role="group" aria-label="Season roster view">
      <button aria-pressed={!stats} onClick={() => setView("details")}>Roster details</button>
      <button aria-pressed={stats} onClick={() => setView("statistics")}>Statistics</button>
    </div>
    {roster.length > 0 && <>
      <div className="toolbar player-filters" role="group" aria-label="Season roster filters">
        <label className="inline player-search">Search names or jerseys
          <input type="search" value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} />
        </label>
        {rosterFilterFields.map((filter) => {
          const selected = filters.selected[filter.field] ?? [];
          return <PlayerFilterChoices key={filter.field} title={filter.title} selected={selected}
            options={rosterFilterOptions(roster, filter, selected)}
            onChange={(values) => setFilters({ ...filters, selected: { ...filters.selected, [filter.field]: values } })} />;
        })}
        <button type="button" disabled={!filtering} onClick={() => setFilters(emptyRosterFilters)}>Clear filters</button>
      </div>
      <p className="player-filter-count" role="status">Showing {visibleRoster.length} of {roster.length} players</p>
    </>}
    {!roster.length ? <p>No players on this season roster.</p> : stats ? <>
      <ReportControls selection={selection} season={season} seasons={seasons} onChange={setSelection} />
      {error ? <>
        <p className="error" role="alert">{error}</p><button onClick={reload}>Retry</button>
      </> : emptySelection ? <p>Select at least one season.</p> : report ? <>
        {report.setCount === 0 && <p>No recorded sets match these filters.</p>}
        <RosterStatistics roster={visibleRoster} positionColors={positionColors} report={report} metrics={metrics} mode={selection.countMode} busy={busy}
          onOpen={(id) => onOpen(id, selection)} />
      </> : <p role="status">Loading roster statistics…</p>}
    </> : !visibleRoster.length ? <p>{noRosterMatches}</p> : <div className="grid-scroll roster-table" tabIndex={0} role="region" aria-label="Season roster">
      <table aria-label="Season roster">
        <thead><tr><th scope="col">Player</th>
          {rosterFields.map(([id, label]) => <th key={id} scope="col">{label}</th>)}
          <th scope="col">Actions</th>
        </tr></thead>
        <tbody>{visibleRoster.map((row) => <tr key={row.player.id}>
          <th scope="row"><PlayerLink row={row} busy={busy} onOpen={onOpen} /></th>
          {rosterFields.map(([id]) => <td key={id}>
            {id === "jersey" && row.details.jersey ? <Jersey number={row.details.jersey} /> :
              id === "position" && row.details.position ? <PositionBadge position={row.details.position}
                color={positionColors.get(searchText(row.details.position))} /> : row.details[id] ?? "—"}
          </td>)}
          <td><RemoveSeasonMembership key={season.id} playerId={row.player.id} playerLabel={row.label}
            season={season} busy={busy} onRemove={onRemove}
            renderTrigger={(open) => <RosterRowActions playerLabel={row.label} busy={busy}
              onEdit={() => onEdit(row.player.id)} onRemove={open} />} /></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </>;
}

function PlayerLink({ row, busy, onOpen }: { row: RosterPlayer; busy: boolean; onOpen: (id: number) => void }) {
  return <>
    <button className="text-button" disabled={busy} onClick={() => onOpen(row.player.id)}>{row.label}</button>
    {row.player.archived && <small> · Archived</small>}
  </>;
}

function RosterStatistics({ roster, positionColors, report, metrics, mode, busy, onOpen }: {
  roster: RosterPlayer[];
  positionColors: ReadonlyMap<string, string>;
  report: ReturnType<typeof summarizePlayerReport>;
  metrics: ReportMetric[];
  mode: ReportSelection["countMode"];
  busy: boolean;
  onOpen: (id: number) => void;
}) {
  const [sort, setSort] = useState({ id: "player", descending: false });
  const columns = [
    { id: "matches_played", label: "Matches played" },
    { id: "sets_played", label: "Sets played" },
    ...metrics,
  ];
  const index = columns.findIndex(({ id }) => id === sort.id);
  const sortId = index === -1 ? "player" : sort.id;
  const descending = sortId === sort.id && sort.descending;
  const rows = roster.map((row) => {
    const totals = report.totals.get(row.player.id);
    const participation = participationSummary(report, row.player.id);
    return {
      ...row,
      participation,
      values: [participation.matchesPlayed, participation.setsPlayed, ...metrics.map((metric) => reportValue(totals, metric, mode))],
    };
  }).sort((a, b) => {
    const nameOrder = a.label.localeCompare(b.label) || a.player.id - b.player.id;
    if (sortId === "player") return descending ? -nameOrder : nameOrder;
    const left = a.values[index];
    const right = b.values[index];
    if (left === null) return right === null ? nameOrder : 1;
    if (right === null) return -1;
    return (descending ? right - left : left - right) || nameOrder;
  });

  function sortHeader(id: string, label: string) {
    return <th key={id} scope="col" className={id === "player" ? undefined : "numeric-cell"}
      aria-sort={id === sortId ? descending ? "descending" : "ascending" : undefined}>
      <button onClick={() => setSort({ id, descending: id === sortId ? !descending : id !== "player" })}>
        {label}{id === sortId && <span aria-hidden="true"> {descending ? "↓" : "↑"}</span>}
      </button>
    </th>;
  }

  return <div className="grid-scroll roster-table roster-statistics" tabIndex={0} role="region" aria-label="Roster statistics">
    <table aria-label="Roster statistics">
      <thead><tr>{sortHeader("player", "Player")}{columns.map(({ id, label }) => sortHeader(id, label))}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.player.id}>
        <th scope="row">
          <span className="player-jersey-label">
            {row.details.jersey && <Jersey number={row.details.jersey} />}
            <span><PlayerLink row={row} busy={busy} onOpen={onOpen} />
              {row.details.position && <PositionBadge position={row.details.position}
                color={positionColors.get(searchText(row.details.position))} />}
            </span>
          </span>
        </th>
        <td className="numeric-cell">{row.participation.matchesPlayed} of {row.participation.matchesTotal}</td>
        <td className="numeric-cell">{row.participation.setsPlayed} of {row.participation.setsTotal}</td>
        {metrics.map((metric, index) => <td key={metric.id} className="numeric-cell">{formatReportValue(metric, row.values[index + 2])}</td>)}
      </tr>)}
        {!rows.length && <tr><td colSpan={columns.length + 1}>{noRosterMatches}</td></tr>}
      </tbody>
    </table>
  </div>;
}
