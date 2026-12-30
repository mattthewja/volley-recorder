import { useState } from "react";
import type { DirectoryChange, RecordRemoval } from "../../desktop/contracts";
import type { Player, Role, Season, SeasonMembership, YearOption } from "../../model/roster";
import { Jersey } from "../../ui/Jersey";
import { PositionBadge } from "../../ui/PositionBadge";
import { nextTableSort, RecordActionsHeading, RecordLink, RecordRow, SortHeading } from "../../ui/RecordTable";
import { PlayerFilterChoices } from "../players/PlayerFilterChoices";
import { searchText } from "../players/playerSearch";
import { ReportControls } from "../players/ReportControls";
import {
  formatReportValue, participationSummary, reportCategories, reportValue, type ReportMetric, type summarizePlayerReport,
} from "../players/playerReport";
import { initialReportSelection, usePlayerReport, type ReportSelection } from "../players/reportSelection";
import { RosterDetailsTable } from "./RosterDetailsTable";
import { MembershipRowActions } from "../players/RemoveSeasonMembership";
import { emptyRosterFilters, filterSeasonRoster, rosterFilterFields, rosterFilterOptions, type RosterFilters, type RosterPlayer } from "./seasonRosterFilters";

const noRosterMatches = "No players match the roster filters.";

export function SeasonRoster({ season, seasons, memberships, players, roles, yearOptions, busy, onOpen, onEdit, onRemove, onReorder }: {
  season: Season;
  seasons: Season[];
  memberships: SeasonMembership[];
  players: Player[];
  roles: Role[];
  yearOptions: YearOption[];
  busy: boolean;
  onOpen: (playerId: number, selection?: ReportSelection) => void;
  onEdit: (playerId: number) => void;
  onRemove: (removal: RecordRemoval) => Promise<string | null>;
  onReorder: (change: Extract<DirectoryChange, { kind: "reorder_roster" }>) => Promise<string | null>;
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
        <RosterStatistics roster={visibleRoster} season={season} positionColors={positionColors} report={report}
          metrics={metrics} mode={selection.countMode} busy={busy}
          onOpen={(id) => onOpen(id, selection)} onEdit={onEdit} onRemove={onRemove} />
      </> : <p role="status">Loading roster statistics…</p>}
    </> : <RosterDetailsTable key={season.id} season={season} roster={visibleRoster}
      seasonOrder={memberships.map(({ player_id }) => player_id)} yearOptions={yearOptions}
      positionColors={positionColors} busy={busy} onOpen={onOpen} onEdit={onEdit} onRemove={onRemove} onReorder={onReorder} />}
  </>;
}

function PlayerLink({ row, busy, onOpen }: { row: RosterPlayer; busy: boolean; onOpen: (id: number) => void }) {
  return <>
    <RecordLink label={row.label} busy={busy} onOpen={() => onOpen(row.player.id)} />
    {row.player.archived && <small> · Archived</small>}
  </>;
}

function RosterStatistics({ roster, season, positionColors, report, metrics, mode, busy, onOpen, onEdit, onRemove }: {
  roster: RosterPlayer[];
  season: Season;
  positionColors: ReadonlyMap<string, string>;
  report: ReturnType<typeof summarizePlayerReport>;
  metrics: ReportMetric[];
  mode: ReportSelection["countMode"];
  busy: boolean;
  onOpen: (id: number) => void;
  onEdit: (id: number) => void;
  onRemove: (removal: RecordRemoval) => Promise<string | null>;
}) {
  const [sort, setSort] = useState({ column: "player", descending: false });
  const columns = [
    { id: "matches_played", label: "Matches played" },
    { id: "sets_played", label: "Sets played" },
    ...metrics,
  ];
  const index = columns.findIndex(({ id }) => id === sort.column);
  const sortId = index === -1 ? "player" : sort.column;
  const descending = sortId === sort.column && sort.descending;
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
    return <SortHeading key={id} label={label} numeric={id !== "player"} disabled={busy}
      direction={id === sortId ? descending ? "descending" : "ascending" : undefined}
      onSort={() => setSort(nextTableSort({ column: sortId, descending }, id, id !== "player"))} />;
  }

  return <div className="grid-scroll roster-table roster-statistics" tabIndex={0} role="region" aria-label="Roster statistics">
    <table aria-label="Roster statistics">
      <thead><tr>{sortHeader("player", "Player")}{columns.map(({ id, label }) => sortHeader(id, label))}<RecordActionsHeading /></tr></thead>
      <tbody>{rows.map((row) => <RecordRow key={row.player.id} busy={busy} onOpen={() => onOpen(row.player.id)}>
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
        <td className="roster-row-tools"><MembershipRowActions playerId={row.player.id} playerLabel={row.label}
          season={season} busy={busy} onRemove={onRemove} onEdit={() => onEdit(row.player.id)} /></td>
      </RecordRow>)}
        {!rows.length && <tr><td colSpan={columns.length + 2}>{noRosterMatches}</td></tr>}
      </tbody>
    </table>
  </div>;
}
