import { expect, it } from "vitest";
import { defaultSourceId, eligibleSources } from "./rosterCopy";
import type { Season, SeasonMembership } from "../../model/roster";

const target: Season = { id: 1, name: "Fall team", start_date: "2026-09-01" };
const seasons: Season[] = [
  target,
  { id: 2, name: "Spring team", start_date: "2026-02-01" },
  { id: 3, name: "Other fall team", start_date: "2026-09-01" },
  { id: 4, name: "Future team", start_date: "2027-01-01" },
  { id: 5, name: "Same-day group", start_date: "2026-09-01" },
];
const membership = (season_id: number): SeasonMembership => ({
  player_id: 1, season_id, details: { jersey: "07", position: null, team_role: null, year: null },
});

it("offers only a player's memberships in different seasons dated on or before the target", () => {
  const sources = eligibleSources(target, seasons, [1, 2, 3, 4].map(membership));
  expect(sources.map(({ season }) => season.id)).toEqual([3, 2]);
  expect(defaultSourceId(sources)).toBe("3");
  expect(defaultSourceId(eligibleSources(target, seasons, [1, 4].map(membership)))).toBe("");
});

it("does not choose an arbitrary source when the latest seasons tie", () => {
  const sources = eligibleSources(target, seasons, [2, 3, 5].map(membership));
  expect(sources.map(({ season }) => season.id)).toEqual([3, 5, 2]);
  expect(defaultSourceId(sources)).toBe("");
});

it("prefers a shared season, falling back to latest only when allowed", () => {
  const sources = eligibleSources(target, seasons, [2, 3].map(membership));
  expect(defaultSourceId(sources, "2")).toBe("2");
  expect(defaultSourceId(sources, "5")).toBe("3");
  expect(defaultSourceId(sources, "5", false)).toBe("");
  const tied = eligibleSources(target, seasons, [3, 5].map(membership));
  expect(defaultSourceId(tied, "5")).toBe("5");
});
