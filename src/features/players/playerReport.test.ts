import { expect, it } from "vitest";
import type { ReportMatch, ReportObservation } from "../../model/recording";
import {
  attemptVolume, filterReport, participationSummary, performanceScale, playerReference, recordedRange,
  referenceBand, reportCategories, reportValue, summarizePlayerReport,
} from "./playerReport";

const attack = reportCategories.find(({ name }) => name === "Attack")!;
const hitting = attack.metrics.find(({ id }) => id === "hitting")!;
const kills = attack.metrics.find(({ id }) => id === "kills")!;

function match(id: number, observations: (Omit<ReportObservation, "set_id"> & { outcome?: ReportMatch["sets"][number]["outcome"] })[],
  outcome: ReportMatch["outcome"] = null): ReportMatch {
  return { id, number: id, season: "Fall trial", opponent: "Visitors", played_on: null, outcome,
    sets: observations.map(({ outcome }, index) => ({ id: index + 1, outcome: outcome ?? null })),
    observations: observations.map(({ outcome: _, ...row }, index) => ({ ...row, set_id: index + 1 })),
  };
}

it("pools count totals before calculating rates, while preserving match values and genuine zeros", () => {
  const report = summarizePlayerReport([
    match(1, [{ player_id: 1, participation: "played", counts: { is_k: 1 } }]),
    match(2, [{ player_id: 1, participation: "played", counts: { is_c: 4 } },
      { player_id: 2, participation: "played", counts: {} }]),
  ]);
  expect(reportValue(report.totals.get(1), hitting, "total")).toBe(0.2);
  expect(attemptVolume(report.totals.get(1), hitting)).toBe("5 attempts");
  expect(reportValue(report.matches[0].totals.get(1), hitting, "total")).toBe(1);
  expect(reportValue(report.matches[1].totals.get(1), hitting, "total")).toBe(0);
  expect(reportValue(report.matches[0].totals.get(2), kills, "total")).toBeNull();
  expect(reportValue(report.totals.get(2), kills, "total")).toBe(0);
  expect(reportValue(report.totals.get(2), hitting, "total")).toBeNull();
});

it("filters match and set outcomes independently without treating unknown results as losses", () => {
  const matches = [
    match(1, [
      { player_id: 1, participation: "played", counts: { is_k: 3 }, outcome: "won" },
      { player_id: 1, participation: "played", counts: { is_k: 2 }, outcome: "lost" },
    ], "lost"),
    match(2, [{ player_id: 1, participation: "played", counts: { is_k: 6 }, outcome: "won" }], "tied"),
    match(3, [{ player_id: 1, participation: "played", counts: { is_k: 4 } }]),
  ];
  const totals = (sets: Parameters<typeof filterReport>[1], result: Parameters<typeof filterReport>[2]) =>
    reportValue(summarizePlayerReport(filterReport(matches, sets, result)).totals.get(1), kills, "total");
  expect(totals("won", "lost")).toBe(3);
  expect(totals("all", "lost")).toBe(5);
  expect(totals("all", "tied")).toBe(6);
  expect(totals("unknown", "all")).toBe(4);
});

it("uses observed ranges and rates good low values and good high values in opposite directions", () => {
  const summary = reportCategories[0].metrics;
  const serve = summary.find(({ id }) => id === "serveAverage")!;
  const attempts = summary.find(({ id }) => id === "attackAttempts")!;
  const report = summarizePlayerReport([match(1, [
    { player_id: 1, participation: "played", counts: { s1: 4 } },
    { player_id: 2, participation: "played", counts: { s2: 4 } },
    { player_id: 3, participation: "played", counts: { s3: 4 } },
    { player_id: 4, participation: "unknown", counts: {} },
  ])]);
  const range = recordedRange(report.totals, serve, "total")!;
  expect(range).toEqual({ min: 1, max: 3 });
  expect(performanceScale(serve, 1, 2, range)?.label).toMatch(/^Favorable/);
  expect(performanceScale(serve, 3, 2, range)?.label).toMatch(/^Unfavorable/);
  expect(performanceScale(kills, 3, 2, range)?.label).toMatch(/^Favorable/);
  expect(performanceScale(attempts, 3, 2, range)).toBeNull();
  expect(performanceScale(serve, 2, 2, range)?.label).toBe("At reference");
  expect(referenceBand(-0.4)).toEqual({ min: -0.5, max: -0.30000000000000004 });
});

it("counts matches once and includes unassigned sets in the filtered team total", () => {
  const first = match(1, [
    { player_id: 1, participation: "played", counts: {}, outcome: "won" },
    { player_id: 1, participation: "played", counts: {}, outcome: "lost" },
  ], "won");
  const second = match(2, [
    { player_id: 1, participation: "dnp", counts: {}, outcome: "won" },
  ], "won");
  second.sets.push({ id: 2, outcome: "won" });
  const report = summarizePlayerReport(filterReport([first, second], "won", "won"));
  expect(participationSummary(report, 1)).toEqual({ matchesPlayed: 1, matchesTotal: 2, setsPlayed: 1, setsTotal: 3 });
});

it("uses each defined peer rate once and excludes the featured player", () => {
  const report = summarizePlayerReport([match(1, [
    { player_id: 1, participation: "played", counts: { is_e: 1 } },
    { player_id: 2, participation: "played", counts: { is_c: 9 } },
    { player_id: 3, participation: "played", counts: { is_k: 1 } },
    { player_id: 4, participation: "played", counts: { is_k: 1, is_c: 2 } },
    { player_id: 5, participation: "played", counts: {} },
    { player_id: 6, participation: "dnp", counts: {} },
  ])]);
  expect(playerReference(report.totals, hitting, "total", "mean", 1)?.value).toBeCloseTo((0 + 1 + 1 / 3) / 3);
  expect(playerReference(report.totals, hitting, "total", "median", 1)).toEqual({ value: 1 / 3, count: 3 });
  expect(playerReference(report.totals, hitting, "total", "none", 1)).toBeNull();
  expect(playerReference(report.totals, hitting, "total", "mean")?.value).toBeCloseTo((-1 + 0 + 1 + 1 / 3) / 4);
});

it("benchmarks comparison counts over the whole filtered scope and uses the chart's count mode", () => {
  const matches = [
    match(1, [
      { player_id: 1, participation: "played", counts: { is_k: 4 }, outcome: "won" },
      { player_id: 2, participation: "played", counts: {}, outcome: "won" },
      { player_id: 3, participation: "dnp", counts: {}, outcome: "won" },
    ], "won"),
    match(2, [
      { player_id: 1, participation: "played", counts: { is_k: 6 }, outcome: "lost" },
      { player_id: 1, participation: "played", counts: { is_k: 2 }, outcome: "won" },
      { player_id: 2, participation: "played", counts: { is_k: 1 }, outcome: "lost" },
      { player_id: 4, participation: "played", counts: { is_k: 12 }, outcome: "lost" },
    ], "lost"),
  ];
  const { totals } = summarizePlayerReport(matches);
  expect(playerReference(totals, kills, "per_set", "mean")).toEqual({ value: 5.5, count: 3 });
  expect(playerReference(totals, kills, "per_set", "median")).toEqual({ value: 4, count: 3 });
  expect(playerReference(totals, kills, "total", "mean")?.value).toBeCloseTo(25 / 3);

  const wonSets = summarizePlayerReport(filterReport(matches, "won", "all")).totals;
  expect(playerReference(wonSets, kills, "per_set", "mean")).toEqual({ value: 1.5, count: 2 });
  const wonMatches = summarizePlayerReport(filterReport(matches, "all", "won")).totals;
  expect(playerReference(wonMatches, kills, "per_set", "mean")).toEqual({ value: 2, count: 2 });
  const noMatches = summarizePlayerReport(filterReport(matches, "all", "tied")).totals;
  expect(playerReference(noMatches, kills, "per_set", "median")).toEqual({ value: null, count: 0 });
});

it("uses only played sets for per-set counts without suppressing them when another set is unknown", () => {
  const report = summarizePlayerReport([
    match(1, [
      { player_id: 1, participation: "played", counts: { is_k: 3 } },
      { player_id: 1, participation: "dnp", counts: {} },
      { player_id: 2, participation: "played", counts: { is_k: 1 } },
      { player_id: 2, participation: "played", counts: {} },
      { player_id: 3, participation: "dnp", counts: {} },
      { player_id: 4, participation: "played", counts: {} },
    ]),
    match(2, [
      { player_id: 1, participation: "unknown", counts: {} },
      { player_id: 2, participation: "unknown", counts: { is_k: 4 } },
      { player_id: 3, participation: "unknown", counts: {} },
    ]),
  ]);
  expect(reportValue(report.totals.get(1), kills, "per_set")).toBe(3);
  expect(reportValue(report.totals.get(2), kills, "total")).toBe(5);
  expect(reportValue(report.totals.get(2), kills, "per_set")).toBe(0.5);
  expect(reportValue(report.totals.get(3), kills, "per_set")).toBeNull();
  expect(reportValue(report.totals.get(4), kills, "per_set")).toBe(0);
  expect(playerReference(report.totals, kills, "per_set", "median", 1)).toEqual({ value: 0.25, count: 2 });
});
