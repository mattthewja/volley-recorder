import { expect, it } from "vitest";
import type { SetPlayer, SetRecording } from "../../model/recording";
import { selectedSets, summarizeMatch, toggleSet } from "./reviewStats";
import { playerMetrics, type Counts } from "../../statistics/stats";

function player(id: number, counts: Counts): SetPlayer {
  return { id, name: "Sample", jersey: null, position: null, available: true,
    stats: { counts, participation: "played", notes: "" } };
}

function set(id: number, number: number, players: SetPlayer[]): SetRecording {
  return {
    set: { id, match_id: 1, number, completed: true, score: null, outcome_override: null, outcome: null },
    recording: { notes: "", players },
  };
}

it("recalculates rates from only the selected sets rather than averaging set rates", () => {
  const all = [
    set(20, 1, [player(1, { is_k: 1 })]),
    set(21, 2, [player(1, { is_e: 20 }), player(3, { ace: 100 })]),
    set(22, 3, [player(1, { is_k: 1, is_c: 8 }), player(2, { ace: 2 })]),
  ];
  const selected = selectedSets(all, [20, 22]);
  const { players, team } = summarizeMatch(selected);
  expect(players.map(({ id }) => id)).toEqual([1, 2]);
  expect(playerMetrics(players[0].counts)).toMatchObject({ attackAttempts: 10, kills: 2, hitting: 0.2 });
  expect(playerMetrics(team)).toMatchObject({ attackAttempts: 10, kills: 2, hitting: 0.2, points: 4, serveAttempts: 2 });
  expect(selected.map(({ set }) => set.number)).toEqual([1, 3]);
});

it("uses stable set IDs even after renumbering and safely handles deletion", () => {
  const all = [set(5, 1, []), set(6, 2, []), set(7, 3, [])];
  const subset = toggleSet(all, "all", 6);
  expect(subset).toEqual([5, 7]);
  expect(toggleSet(all, subset, 6)).toBe("all");
  expect(selectedSets([set(7, 1, []), set(8, 3, [])], subset).map(({ set }) => set.id)).toEqual([7]);
  expect(selectedSets(all, [])).toEqual([]);
});
