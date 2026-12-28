import { expect, it } from "vitest";
import type { Edit, PlayerStats, Recording } from "./desktop";
import { applyEdit, reclassify, reverseEdit, withCount } from "./recording";
import { actions, playerMetrics } from "./stats";

const empty: PlayerStats = { counts: {}, participation: "unknown", notes: "" };

it("adds only the requested counter and marks the selected player as played", () => {
  for (const [id] of actions) {
    expect(withCount(empty, id, 1)).toEqual({ ...empty, participation: "played", counts: { [id]: 1 } });
  }
  expect(empty.counts).toEqual({});
});

it("requires explicit DNP correction and rejects invalid values", () => {
  expect(() => withCount({ ...empty, participation: "dnp" }, "ace", 1)).toThrow(/DNP/);
  for (const count of [-1, 1.5, NaN, 4_294_967_296]) {
    expect(() => withCount(empty, "ace", count)).toThrow(/whole count/);
  }
  expect(withCount(withCount(empty, "ace", 1), "ace", 0)).toEqual({ ...empty, participation: "played" });
});

it("moves an observed attack in one edit and can undo the whole move", () => {
  const original = withCount(empty, "unk_k", 1);
  const before: Recording = {
    notes: "",
    players: [{ id: 1, name: "Player A", stats: original }, { id: 2, name: "Player B", stats: empty }],
  };
  const corrected = reclassify(original, "unk_k", "is_c", 1);
  const edit: Edit = { kind: "player", set_id: 1, player_id: 1, before: original, after: corrected };
  expect(playerMetrics(corrected.counts)).toMatchObject({ attackAttempts: 1, kills: 0, is: 1, unknown: 0 });
  const after = applyEdit(before, edit);
  expect(after.players[1]).toBe(before.players[1]);
  expect(applyEdit(after, reverseEdit(edit))).toEqual(before);
  expect(() => reclassify(original, "unk_k", "is_c", 2)).toThrow(/available/);
});
