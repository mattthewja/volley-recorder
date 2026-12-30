import type { Outcome, ReportMatch, ReportObservation, SetOutcome } from "../../model/recording";
import { countsPerSet, playerMetrics, statGroups, sumCounts, type Counter, type Counts } from "../../statistics/stats";
import { metricDisplay, type Metric } from "../../statistics/statDisplay";

export type CountMode = "total" | "per_set";
export type ReferenceMode = "none" | "mean" | "median";
type Unit = "counts" | "rates" | "ratings" | "ratios";
type Attempts = "attackAttempts" | "is" | "oos" | "serveAttempts" | "receiveAttempts" | "digAttempts" | "blockAttempts" | "serveErrors";
export type ReportMetric = {
  id: Metric | Counter;
  label: string;
  unit: Unit;
  format: (value: number) => string;
  attempts?: Attempts;
};

const lowerIsBetter = new Set<ReportMetric["id"]>([
  "attackErrors", "serveAverage", "serveErrorRate", "serve_error", "is_e", "oos_e", "unk_e",
  "r0", "setting_error", "dig_error", "block_error",
]);
const higherIsBetter = new Set<ReportMetric["id"]>([
  "kills", "hitting", "isHitting", "oosHitting", "aceRate", "aceErrorRatio", "receiveAverage",
  "perfectPassRate", "digRate", "blockPositive", "blockRate", "points", "is_k", "oos_k", "unk_k",
  "ace", "r3", "assist", "dig_success", "block_kill", "block_nonkill", "block_assist", "block_touch",
]);

const derivedByCategory: Partial<Record<(typeof statGroups)[number]["name"], Metric[]>> = {
  Attack: ["attackAttempts", "kills", "attackErrors", "hitting", "isHitting", "oosHitting", "is", "oos", "unknown", "continued"],
  Serving: ["serveAttempts", "serveAverage", "aceRate", "serveErrorRate", "aceErrorRatio"],
  Receiving: ["receiveAttempts", "receiveAverage", "perfectPassRate"],
  Digging: ["digAttempts", "digRate"],
  Blocking: ["blockPositive", "blockRate"],
};

const rateAttempts: Partial<Record<Metric, Attempts>> = {
  hitting: "attackAttempts", isHitting: "is", oosHitting: "oos", serveAverage: "serveAttempts",
  aceRate: "serveAttempts", serveErrorRate: "serveAttempts", aceErrorRatio: "serveErrors",
  receiveAverage: "receiveAttempts", perfectPassRate: "receiveAttempts", digRate: "digAttempts",
  blockRate: "blockAttempts",
};

function derivedMetric(id: Metric, label: string, format: ReportMetric["format"]): ReportMetric {
  const attempts = rateAttempts[id];
  const unit = !attempts ? "counts" : id === "serveAverage" || id === "receiveAverage" ? "ratings" :
    id === "aceErrorRatio" ? "ratios" : "rates";
  return { id, label, format, unit, attempts };
}

const derived = new Map(metricDisplay.map(([id, label, format]) => [id, derivedMetric(id, label, format)]));

export const reportCategories = [
  { name: "Summary", metrics: ["points", "kills", "attackAttempts", "serveAttempts", "receiveAttempts", "hitting",
    "aceRate", "perfectPassRate", "serveAverage", "receiveAverage"].map((id) => derived.get(id as Metric)!) },
  ...statGroups.map(({ name, actions }) => ({
    name,
    metrics: [
      ...(derivedByCategory[name] ?? []).map((id) => derived.get(id)!),
      ...actions.map(([id, label]): ReportMetric => ({ id, label, unit: "counts", format: String })),
    ],
  })),
];

type CountSummary = {
  counts: Counts;
  metrics: ReturnType<typeof playerMetrics>;
};

type Totals = CountSummary & {
  played: CountSummary;
  participation: ReportObservation["participation"][];
};

function summarizeCounts(observations: ReportObservation[]): CountSummary {
  const counts = sumCounts(observations.map(({ counts }) => counts));
  return { counts, metrics: playerMetrics(counts) };
}

export function summarizeObservations(observations: ReportObservation[]): Totals {
  return {
    ...summarizeCounts(observations),
    played: summarizeCounts(observations.filter(({ participation }) => participation === "played")),
    participation: observations.map(({ participation }) => participation),
  };
}

export function summarizePlayers(observations: ReportObservation[]) {
  const groups = new Map<number, ReportObservation[]>();
  for (const row of observations) {
    const group = groups.get(row.player_id);
    if (group) group.push(row);
    else groups.set(row.player_id, [row]);
  }
  return new Map(Array.from(groups, ([id, rows]) => [id, summarizeObservations(rows)]));
}

export function summarizePlayerReport(matches: ReportMatch[]) {
  return {
    totals: summarizePlayers(matches.flatMap(({ observations }) => observations)),
    setCount: matches.reduce((total, match) => total + match.sets.length, 0),
    matches: matches.map(({ observations, ...match }) => ({ ...match, totals: summarizePlayers(observations) })),
  };
}

export function participationSummary(report: ReturnType<typeof summarizePlayerReport>, playerId: number) {
  return {
    matchesPlayed: report.matches.filter(({ totals }) => totals.get(playerId)?.participation.includes("played")).length,
    matchesTotal: report.matches.length,
    setsPlayed: report.totals.get(playerId)?.participation.filter((state) => state === "played").length ?? 0,
    setsTotal: report.setCount,
  };
}

export function filterReport(matches: ReportMatch[], setOutcome: SetOutcome | "all" | "unknown", matchOutcome: Outcome | "all" | "unknown") {
  return matches.flatMap((match) => {
    if (matchOutcome !== "all" && (match.outcome ?? "unknown") !== matchOutcome) return [];
    if (setOutcome === "all") return [match];
    const sets = match.sets.filter(({ outcome }) => (outcome ?? "unknown") === setOutcome);
    if (!sets.length) return [];
    const ids = new Set(sets.map(({ id }) => id));
    return [{ ...match, sets, observations: match.observations.filter(({ set_id }) => ids.has(set_id)) }];
  });
}

export function reportValue(totals: Totals | undefined, metric: ReportMetric, mode: CountMode): number | null {
  if (!totals?.participation.includes("played")) return null;
  if (metric.unit !== "counts") return totals.metrics[metric.id as Metric];
  const { counts, metrics } = mode === "per_set" ? totals.played : totals;
  const count = metrics[metric.id as Metric] ?? counts[metric.id as Counter] ?? 0;
  return mode === "per_set" ? countsPerSet(count, totals.participation) : count;
}

export function attemptVolume(totals: Totals | undefined, metric: ReportMetric): string | null {
  if (!totals?.participation.includes("played") || !metric.attempts) return null;
  if (metric.attempts === "serveErrors") return `${totals.counts.serve_error ?? 0} service errors`;
  if (metric.attempts === "blockAttempts") {
    return `${totals.metrics.blockPositive + (totals.counts.block_error ?? 0)} block contributions`;
  }
  return `${totals.metrics[metric.attempts]} attempts`;
}

export type PlayerReference = { value: number | null; count: number };

export function playerReference(totals: Map<number, Totals>, metric: ReportMetric,
  mode: CountMode, reference: ReferenceMode, excludedPlayerId?: number,
): PlayerReference | null {
  if (reference === "none") return null;
  const values = [];
  for (const [id, row] of totals) {
    if (id === excludedPlayerId) continue;
    const value = reportValue(row, metric, mode);
    if (value !== null) values.push(value);
  }
  const count = values.length;
  if (!count) return { value: null, count };
  if (reference === "mean") return { value: values.reduce((sum, value) => sum + value, 0) / count, count };
  values.sort((a, b) => a - b);
  const middle = Math.floor(count / 2);
  return { value: count % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2, count };
}

export type RecordedRange = { min: number; max: number };

export function recordedRange(totals: Map<number, Totals>, metric: ReportMetric, mode: CountMode): RecordedRange | null {
  let range: RecordedRange | null = null;
  for (const row of totals.values()) {
    const value = reportValue(row, metric, mode);
    if (value === null) continue;
    range = range ? { min: Math.min(range.min, value), max: Math.max(range.max, value) } : { min: value, max: value };
  }
  return range;
}

export function referenceBand(reference: number): RecordedRange {
  const margin = Math.abs(reference) * 0.25;
  return { min: reference - margin, max: reference + margin };
}

export function performanceScale(metric: ReportMetric, value: number, reference: number, range: RecordedRange) {
  const direction = lowerIsBetter.has(metric.id) ? -1 : higherIsBetter.has(metric.id) ? 1 : 0;
  if (!direction) return null;
  if (Math.abs(value - reference) <= Number.EPSILON * Math.max(1, Math.abs(value), Math.abs(reference))) {
    return { color: "var(--muted)", label: "At reference" };
  }
  const favorable = direction * (value - reference) > 0;
  const extent = Math.abs((value > reference ? range.max : range.min) - reference);
  const intensity = Math.min(1, Math.abs(value - reference) / extent);
  const color = favorable ? "var(--chart-favorable)" : "var(--chart-unfavorable)";
  return {
    color: `color-mix(in oklab, ${color} ${Math.round(48 + intensity * 52)}%, var(--chart-midpoint))`,
    label: favorable ? "Favorable vs reference" : "Unfavorable vs reference",
  };
}

const roundedCount = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export function formatReportValue(metric: ReportMetric, value: number | null) {
  return value === null ? "–" : metric.unit === "counts" ? roundedCount.format(value) : metric.format(value);
}
