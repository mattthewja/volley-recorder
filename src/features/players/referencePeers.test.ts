import { expect, it } from "vitest";
import type { ReportMatch, ReportObservation } from "../../model/recording";
import type { SeasonMembership } from "../../model/roster";
import { playerReference, reportCategories, summarizePlayerReport } from "./playerReport";
import { referenceTotals } from "./referencePeers";

const blocking = reportCategories.find(({ name }) => name === "Blocking")!;
const blocks = blocking.metrics.find(({ id }) => id === "blockPositive")!;
const rate = blocking.metrics.find(({ id }) => id === "blockRate")!;

function membership(season_id: number, player_id: number, position: string, team_role = "A team starter"): SeasonMembership {
  return { season_id, player_id, details: { position, team_role, jersey: null, year: null } };
}

function observation(player_id: number, blocks: number, participation: ReportObservation["participation"] = "played"): ReportObservation {
  return { set_id: 1, player_id, participation, counts: { block_kill: blocks } };
}

function match(id: number, ...observations: ReportObservation[]): ReportMatch {
  return { id, number: 1, season: "Spring", opponent: "Visitors", played_on: null, outcome: null, sets: [{ id: 1, outcome: null }], observations };
}

// The season names are intentionally identical: membership is matched by season ID.
const matches = [
  match(10, observation(1, 6), observation(2, 0), observation(3, 12), observation(4, 0, "unknown")),
  match(20, observation(1, 20), observation(2, 99), observation(3, 4), observation(4, 0, "dnp")),
];
const seasons = new Map([[10, 100], [20, 200]]);
const memberships = [
  membership(100, 1, "Middle blocker"), membership(100, 2, "Middle blocker"),
  membership(100, 3, "Outside hitter"), membership(100, 4, "Middle blocker"),
  membership(200, 1, "Outside hitter"), membership(200, 2, "Middle blocker", "B team starter"),
  membership(200, 3, "Middle blocker"), membership(200, 4, "Middle blocker"),
];
const { totals } = summarizePlayerReport(matches);

it("uses only qualifying seasons for each roster peer and counts a played zero but not a missing rate", () => {
  const peers = referenceTotals(totals, matches, {
    kind: "roster", selected: { position: ["middle blocker"], team_role: ["a team starter"] },
  }, memberships, seasons);
  expect(playerReference(peers, blocks, "per_set", "median")).toEqual({ value: 4, count: 3 });
  expect(playerReference(peers, blocks, "per_set", "mean")?.value).toBeCloseTo(10 / 3);
  expect(playerReference(peers, blocks, "total", "median", 1)).toEqual({ value: 2, count: 2 });
  expect(playerReference(peers, rate, "per_set", "mean")).toEqual({ value: 1, count: 2 });
});

it("filters individual peers without changing their observations and restores the full benchmark", () => {
  const peers = referenceTotals(totals, matches, { kind: "players", ids: [1, 1, 4, 99] }, memberships, seasons);
  expect(playerReference(peers, blocks, "total", "mean")).toEqual({ value: 26, count: 1 });
  expect(referenceTotals(totals, matches, { kind: "all" }, memberships, seasons)).toBe(totals);
});
