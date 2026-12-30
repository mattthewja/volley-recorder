import { useEffect, useMemo, useState } from "react";
import type { Player, Role, Season } from "../../model/roster";
import { PositionBadge } from "../../ui/PositionBadge";
import { MatchTrend, MetricBars, type ChartPlayer } from "./ReportCharts";
import { ReportControls } from "./ReportControls";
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
  season?: Season;
  seasons: Season[];
  compare: boolean;
  initialSelection?: ReportSelection;
};

export function PlayerReporting({ player, players, roles, season, seasons, compare, initialSelection }: Props) {
  const [selection, setSelection] = useState(() => initialSelection ?? initialReportSelection(season?.id));
  const { category, countMode } = selection;
  const [reference, setReference] = useState<ReferenceMode>("mean");
  const [trendId, setTrendId] = useState<ReportMetric["id"]>("points");
  const [comparison, setComparison] = useState([player.id]);
  useEffect(() => { if (compare) setComparison([player.id]); }, [compare, player.id]);
  const { report, error, emptySelection, reload } = usePlayerReport(selection, season?.id);
  const names = useMemo(() => chartPlayers(players, roles), [players, roles]);
  const metrics = reportCategories.find(({ name }) => name === category)!.metrics;
  const trendMetric = metrics.find(({ id }) => id === trendId) ?? metrics[0];
  const referenceLabel = `${compare ? "Player" : "Peer"} ${reference === "mean" ? "mean" : "median"}`;

  return <section className="player-report" aria-labelledby="player-report-heading">
    <h2 id="player-report-heading">{compare ? "Compare statistics" : "Player statistics"}</h2>
    <ReportControls selection={selection} season={season} seasons={seasons} onChange={setSelection}>
      <label>{compare ? "Comparison reference" : "Peer reference"}
        <select value={reference} onChange={(event) => {
          const value = event.target.value;
          if (value === "mean" || value === "median" || value === "none") setReference(value);
        }}>
          <option value="mean">Mean</option><option value="median">Median</option><option value="none">None</option>
        </select>
      </label>
    </ReportControls>
    {error ? <div>
      <p className="error" role="alert">{error}</p>
      <button onClick={reload}>Retry</button>
    </div> : emptySelection ? <p>Select at least one season.</p> :
      !report ? <p role="status">Loading statistics…</p> :
      compare ? <Comparison featured={player.id} players={names} report={report} metrics={metrics} mode={countMode}
        reference={reference} referenceLabel={referenceLabel}
        selected={comparison} onToggle={(id, checked) => setComparison((current) =>
          checked ? [...current, id] : current.filter((value) => value !== id),
        )} /> :
      <>
        <ParticipationSummary report={report} playerId={player.id} />
        {!report.totals.get(player.id)?.participation.includes("played") && <p>No recorded statistics for this player in this scope.</p>}
        <MetricBars compare={false} referenceLabel={referenceLabel} perSet={countMode === "per_set"}
          rows={metrics.map((metric) => ({
            metric,
            series: seriesFor(metric, [names.get(player.id)!], report, countMode),
            range: recordedRange(report.totals, metric, countMode),
            reference: playerReference(report.totals, metric, countMode, reference, player.id),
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

function Comparison({ featured, players, report, metrics, mode, reference, referenceLabel, selected, onToggle }: {
  featured: number;
  players: Map<number, ComparisonPlayer>;
  report: Report;
  metrics: ReportMetric[];
  mode: CountMode;
  reference: ReferenceMode;
  referenceLabel: string;
  selected: number[];
  onToggle: (id: number, checked: boolean) => void;
}) {
  const candidates = Array.from(players.values()).filter(({ id }) =>
    id === featured || selected.includes(id) || report.totals.get(id)?.participation.includes("played"),
  );
  const shown = selected.flatMap((id) => {
    const player = players.get(id);
    return player ? [player] : [];
  });
  return <>
    <fieldset className="report-options">
      <legend>Players to compare</legend>
      {candidates.map(({ id, label, color, preferredPosition, positionColor }) => <label key={id} className="inline">
        <input type="checkbox" checked={selected.includes(id)} onChange={(event) => onToggle(id, event.target.checked)} />
        <span className="player-swatch" style={{ background: color }} />{label}
        {preferredPosition && <PositionBadge position={preferredPosition} color={positionColor} />}
      </label>)}
    </fieldset>
    {shown.length ? <>
      <div className="comparison-participation">
        {shown.map(({ id, label, preferredPosition, positionColor }) => <section key={id}>
          <div className="comparison-player-heading">
            <h3>{label}</h3>
            {preferredPosition && <PositionBadge position={preferredPosition} color={positionColor} />}
          </div>
          <ParticipationSummary report={report} playerId={id} />
        </section>)}
      </div>
      <MetricBars compare perSet={mode === "per_set"} referenceLabel={referenceLabel}
        rows={metrics.map((metric) => ({
          metric,
          series: seriesFor(metric, shown, report, mode),
          range: recordedRange(report.totals, metric, mode),
          reference: playerReference(report.totals, metric, mode, reference),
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
