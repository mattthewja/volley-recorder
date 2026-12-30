import { formatReportValue, performanceScale, referenceBand, type PlayerReference, type RecordedRange, type ReportMetric } from "./playerReport";

export type ChartPlayer = { id: number; label: string; color: string };
export type ChartMetric = {
  metric: ReportMetric;
  series: { player: ChartPlayer; value: number | null; volume: string | null }[];
  reference: PlayerReference | null;
  range: RecordedRange | null;
};

const unitLabels: Record<ReportMetric["unit"], string> = {
  counts: "Counts", rates: "Rates", ratings: "Ratings", ratios: "Ratios",
};

function domain(values: (number | null)[]) {
  let minimum = 0;
  let maximum = 0;
  for (const value of values) {
    if (value !== null) {
      minimum = Math.min(minimum, value);
      maximum = Math.max(maximum, value);
    }
  }
  return { minimum, span: maximum - minimum || 1 };
}

export function MetricBars({ rows, compare, referenceLabel, perSet }: {
  rows: ChartMetric[];
  compare: boolean;
  referenceLabel?: string;
  perSet: boolean;
}) {
  return <div className="report-charts">
    {(Object.keys(unitLabels) as ReportMetric["unit"][]).map((unit) => {
      const group = rows.filter(({ metric }) => metric.unit === unit);
      if (!group.length) return null;
      return <section className="report-chart" key={unit} aria-label={unitLabels[unit]}>
        <h3>{unit === "counts" && perSet ? "Counts per played set" : unitLabels[unit]}</h3>
        <dl className="chart-measures">
          {group.map(({ metric, series, reference, range }) => {
            const referenceValue = reference?.value ?? null;
            const chartRange = range && referenceValue !== null ? {
              min: Math.min(range.min, referenceValue), max: Math.max(range.max, referenceValue),
            } : range;
            const position = (value: number) => !chartRange || chartRange.min === chartRange.max ? 50 :
              100 * Math.max(0, Math.min(1, (value - chartRange.min) / (chartRange.max - chartRange.min)));
            const band = referenceValue === null ? null : referenceBand(referenceValue);
            return <div key={metric.id}>
            <dt>{metric.label}</dt>
            {series.map(({ player, value, volume }) => {
              const performance = !compare && value !== null && referenceValue !== null && range ?
                performanceScale(metric, value, referenceValue, range) : null;
              const color = compare && series.length > 1 ? player.color : performance?.color ?? "var(--accent)";
              const end = value === null ? 0 : position(value);
              return <dd className="chart-measure" key={compare ? player.id : "featured"}>
                <div className="chart-value">
                  {compare && <span>{series.length > 1 && <span className="player-swatch" style={{ background: color }} />}{player.label} </span>}
                  <strong>{formatReportValue(metric, value)}</strong>
                  {volume && <small> · {volume}</small>}
                  {performance && <small> · {performance.label}</small>}
                </div>
                {range && <div className="chart-track" aria-hidden="true">
                  {value !== null && <span className="chart-fill">
                    <span className="chart-bar" style={{ width: `${end}%`, background: color }} />
                  </span>}
                  {band && <span className="chart-band" style={{
                    left: `${position(band.min)}%`, width: `${position(band.max) - position(band.min)}%`,
                  }} />}
                  {referenceValue !== null && <span className="chart-reference" style={{ left: `${position(referenceValue)}%` }} />}
                </div>}
              </dd>;
            })}
            {chartRange && <dd className="chart-range">
              <small>Low {formatReportValue(metric, chartRange.min)}</small>
              <small>High {formatReportValue(metric, chartRange.max)}</small>
            </dd>}
            {reference && referenceValue !== null && band && <dd className="reference-value"
              title={`Reference band: ${formatReportValue(metric, band.min)} to ${formatReportValue(metric, band.max)}`}>
              {referenceLabel}: {formatReportValue(metric, referenceValue)} · {reference.count} {reference.count === 1 ? "player" : "players"} · ±25% band
            </dd>}
            {reference?.count === 0 && <dd className="reference-value">No eligible reference players</dd>}
          </div>;
          })}
        </dl>
      </section>;
    })}
  </div>;
}

export type TrendPoint = { id: number; label: string; date: string | null; value: number | null; volume: string | null };

export function MatchTrend({ metric, points }: { metric: ReportMetric; points: TrendPoint[] }) {
  const { minimum, span } = domain(points.map(({ value }) => value));
  const x = (index: number) => points.length === 1 ? 220 : 54 + 370 * index / Math.max(1, points.length - 1);
  const y = (value: number) => 116 - 100 * (value - minimum) / span;
  const segments: string[][] = [];
  const markers: { id: number; x: number; y: number; label: string }[] = [];
  let segment: string[] = [];
  for (const [index, point] of points.entries()) {
    if (point.value === null) {
      if (segment.length) segments.push(segment);
      segment = [];
      continue;
    }
    const cx = x(index);
    const cy = y(point.value);
    segment.push(`${cx},${cy}`);
    markers.push({ id: point.id, x: cx, y: cy, label: `${point.label}: ${formatReportValue(metric, point.value)}` });
  }
  if (segment.length) segments.push(segment);

  return <>
    {markers.length ? <svg className="match-trend" viewBox="0 0 440 140" role="img" aria-label={`${metric.label} by match`}>
      <line x1="54" x2="424" y1={y(0)} y2={y(0)} className="trend-axis" />
      {minimum < 0 && <text x="48" y={y(minimum)}>{formatReportValue(metric, minimum)}</text>}
      <text x="48" y={y(0)}>0</text>
      {minimum + span > 0 && <text x="48" y={y(minimum + span)}>{formatReportValue(metric, minimum + span)}</text>}
      {segments.map((coordinates, index) => <polyline key={index} points={coordinates.join(" ")} />)}
      {markers.map((point) => <circle key={point.id} cx={point.x} cy={point.y} r="3.5"><title>{point.label}</title></circle>)}
    </svg> : <p>No match values for this statistic.</p>}
    {points.length > 0 && <details>
      <summary>Match values</summary>
      <div className="grid-scroll" role="region" tabIndex={0} aria-label="Trend match values">
        <table><thead><tr><th scope="col">Match</th><th scope="col">Date</th>
          <th scope="col">{metric.label}</th>{metric.attempts && <th scope="col">Volume</th>}</tr></thead>
          <tbody>{points.map((point) => <tr key={point.id}>
            <th scope="row">{point.label}</th><td>{point.date ?? "–"}</td>
            <td>{formatReportValue(metric, point.value)}</td>{metric.attempts && <td>{point.volume ?? "–"}</td>}
          </tr>)}</tbody>
        </table>
      </div>
    </details>}
  </>;
}
