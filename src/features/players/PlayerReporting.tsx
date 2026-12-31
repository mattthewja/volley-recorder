import { useEffect, useMemo, useState } from "react";
import type { Match, Player, Role, Season, SeasonMembership } from "../../model/roster";
import { PositionBadge } from "../../ui/PositionBadge";
import { MatchTrend, MetricBars, type ChartPlayer } from "./ReportCharts";
import { ReportControls } from "./ReportControls";
import { ComparisonPlayersDialog } from "./RosterPlayerPicker";
import { ReferenceDialog } from "./ReferenceDialog";
import { referencePeerLabel, referenceTotals, type ReferenceSelection } from "./referencePeers";
import { searchText } from "./playerSearch";
import { initialReportSelection, usePlayerReport, type ReportSelection } from "./reportSelection";
import {
  attemptVolume, participationSummary, playerReference, recordedRange, reportCategories, reportValue, summarizePlayerReport,
  type CountMode, type ReferenceMode, type ReportMetric,
} from "./playerReport";

type Props = {
  player: Player;
  players: Player[];
  roles: Role[];
  memberships: SeasonMembership[];
  matches: Match[];
  season?: Season;
  seasons: Season[];
  compare: boolean;
  initialSelection?: ReportSelection;
  onCompare: (selection: ReportSelection) => void;
};

export function PlayerReporting({ player, players, roles, memberships, matches, season, seasons, compare, initialSelection, onCompare }: Props) {
  const [selection, setSelection] = useState(() => initialSelection ?? initialReportSelection(season?.id));
  const { category, countMode } = selection;
  const [reference, setReference] = useState<ReferenceSelection>({ mode: "mean", peers: { kind: "all" } });
  const [trendId, setTrendId] = useState<ReportMetric["id"]>("points");
  const [comparison, setComparison] = useState([player.id]);
  const [picker, setPicker] = useState<"players" | "reference">();
  useEffect(() => { if (compare) setComparison([player.id]); }, [compare, player.id]);
  const { report, matches: reportMatches, error, emptySelection, reload } = usePlayerReport(selection, season?.id);
  const names = useMemo(() => chartPlayers(players, roles), [players, roles]);
  const metrics = reportCategories.find(({ name }) => name === category)!.metrics;
  const trendMetric = metrics.find(({ id }) => id === trendId) ?? metrics[0];
  const referenceLabel = `${compare ? "Player" : "Peer"} ${reference.mode === "mean" ? "mean" : "median"}`;
  const scopeSeasons = selection.scope === "all" ? seasons : seasons.filter(({ id }) =>
    selection.scope === "season" ? id === season?.id : selection.seasonIds.includes(id));
  const scopeIds = new Set(scopeSeasons.map(({ id }) => id));
  const scopeMemberships = memberships.filter(({ season_id }) => scopeIds.has(season_id));
  const seasonByMatch = useMemo(() => new Map(matches.map(({ id, season_id }) => [id, season_id])), [matches]);
  const benchmark = useMemo(() => report && reportMatches && reference.mode !== "none"
    ? referenceTotals(report.totals, reportMatches, reference.peers, memberships, seasonByMatch) : undefined,
  [report, reportMatches, reference, memberships, seasonByMatch]);

  return <section className="player-report" aria-labelledby="player-report-heading">
    <div className={compare ? "panel comparison-panel" : undefined}>
      <div className="section-heading">
        <h2 id="player-report-heading">{compare ? "Compare statistics" : "Player statistics"}</h2>
        {!compare && <button type="button" onClick={() => onCompare(selection)}>Compare players</button>}
      </div>
      <ReportControls selection={selection} season={season} seasons={seasons} onChange={setSelection}>
        <div className="toolbar comparison-controls">
          {compare && <button type="button" aria-haspopup="dialog" onClick={() => setPicker("players")}>
            Players to compare · {comparison.length}
          </button>}
          <button type="button" aria-haspopup="dialog" onClick={() => setPicker("reference")}>
            Reference · {{ mean: "Mean", median: "Median", none: "None" }[reference.mode]}
          </button>
        </div>
      </ReportControls>
      {reference.mode !== "none" && <p className="reference-value">
        Reference players: {reference.peers.kind === "all" && !compare ? "All other eligible players" :
          referencePeerLabel(reference.peers, scopeMemberships)}
      </p>}
    </div>
    {compare && picker === "players" && <ComparisonPlayersDialog players={players} roles={roles} memberships={memberships}
      seasons={seasons} initialSeasonId={season?.id} selected={comparison}
      onApply={setComparison} onClose={() => setPicker(undefined)} />}
    {picker === "reference" && <ReferenceDialog players={players} roles={roles} memberships={scopeMemberships}
      seasons={scopeSeasons} initialSeasonId={season?.id} reference={reference}
      onApply={setReference} onClose={() => setPicker(undefined)} />}
    {error ? <div>
      <p className="error" role="alert">{error}</p>
      <button onClick={reload}>Retry</button>
    </div> : emptySelection ? <p>Select at least one season.</p> :
      !report ? <p role="status">Loading statistics…</p> :
      compare ? <Comparison players={names} report={report} metrics={metrics} mode={countMode}
        reference={reference.mode} referenceLabel={referenceLabel} benchmark={benchmark ?? report.totals}
        selected={comparison} /> :
      <>
        <ParticipationSummary report={report} playerId={player.id} />
        {!report.totals.get(player.id)?.participation.includes("played") && <p>No recorded statistics for this player in this scope.</p>}
        <MetricBars compare={false} referenceLabel={referenceLabel} perSet={countMode === "per_set"}
          rows={metrics.map((metric) => ({
            metric,
            series: seriesFor(metric, [names.get(player.id)!], report, countMode),
            range: recordedRange(report.totals, metric, countMode),
            reference: playerReference(benchmark ?? report.totals, metric, countMode, reference.mode, player.id),
          }))} />
        <section aria-labelledby="match-trend-heading">
          <div className="toolbar">
            <h3 id="match-trend-heading">Match trend</h3>
            <label>Trend statistic
              <select value={trendMetric.id} onChange={(event) => {
                const metric = metrics.find(({ id }) => id === event.target.value);
                if (metric) setTrendId(metric.id);
              }}>
                {metrics.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          </div>
          <MatchTrend metric={trendMetric}
            points={report.matches.map(({ id, number, season, opponent, played_on, totals }) => ({
              id, label: `${opponent} · ${season} · Match ${number}`, date: played_on,
              value: reportValue(totals.get(player.id), trendMetric, countMode),
              volume: attemptVolume(totals.get(player.id), trendMetric),
            }))} />
        </section>
      </>}
  </section>;
}

type Report = ReturnType<typeof summarizePlayerReport>;

function ParticipationSummary({ report, playerId }: { report: Report; playerId: number }) {
  const summary = participationSummary(report, playerId);
  return <dl className="report-participation" aria-label="Participation in this report">
    <div><dt>Matches played</dt><dd>{summary.matchesPlayed} of {summary.matchesTotal}</dd></div>
    <div><dt>Sets played</dt><dd>{summary.setsPlayed} of {summary.setsTotal}</dd></div>
  </dl>;
}

function seriesFor(metric: ReportMetric, players: ChartPlayer[], report: Report, mode: CountMode) {
  return players.map((player) => {
    const totals = report.totals.get(player.id);
    return { player, value: reportValue(totals, metric, mode), volume: attemptVolume(totals, metric) };
  });
}

function Comparison({ players, report, metrics, mode, reference, referenceLabel, benchmark, selected }: {
  players: Map<number, ComparisonPlayer>;
  report: Report;
  metrics: ReportMetric[];
  mode: CountMode;
  reference: ReferenceMode;
  referenceLabel: string;
  benchmark: Report["totals"];
  selected: number[];
}) {
  const shown = selected.flatMap((id) => {
    const player = players.get(id);
    return player ? [player] : [];
  });
  return <>
    {shown.length ? <>
      <section className="comparison-players" aria-labelledby="comparison-players-heading">
        <h3 id="comparison-players-heading">Selected players</h3>
        <ul className="comparison-participation">
          {shown.map(({ id, label, color, preferredPosition, positionColor }) => <li className="comparison-player-card" key={id}>
            <div className="comparison-player-heading">
              <h4><span className="player-swatch" style={{ backgroundColor: color }} aria-hidden="true" />{label}</h4>
               {preferredPosition && <span className="comparison-preferred-position">
                 <small>Preferred position</small> <PositionBadge position={preferredPosition} color={positionColor} />
               </span>}
            </div>
            <ParticipationSummary report={report} playerId={id} />
          </li>)}
        </ul>
      </section>
      <MetricBars compare perSet={mode === "per_set"} referenceLabel={referenceLabel}
        rows={metrics.map((metric) => ({
          metric,
          series: seriesFor(metric, shown, report, mode),
          range: recordedRange(report.totals, metric, mode),
          reference: playerReference(benchmark, metric, mode, reference),
        }))} />
    </> :
      <p>Select players to compare.</p>}
  </>;
}

type ComparisonPlayer = ChartPlayer & { preferredPosition: string | null; positionColor?: string };

function chartPlayers(players: Player[], roles: Role[]): Map<number, ComparisonPlayer> {
  const nameCounts = new Map<string, number>();
  for (const { name } of players) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  const positionColors = new Map(roles.map(({ name, color }) => [searchText(name), color]));
  return new Map(players.map(({ id, name, archived, preferred_position }) => [id, {
    id,
    label: `${name}${nameCounts.get(name)! > 1 ? ` · Player ${id}` : ""}${archived ? " · Archived" : ""}`,
    color: `hsl(${id * 137.508 % 360} 63% 48%)`,
    preferredPosition: preferred_position,
    positionColor: positionColors.get(searchText(preferred_position)),
  }]));
}
