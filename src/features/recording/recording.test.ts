import { expect, it } from "vitest";
import type { EntryHistory } from "../../model/recording";
import { selectedHistory } from "../review/reviewStats";
import { effectiveAction, historyForSet, type History } from "./recording";

const entry: EntryHistory = {
  id: 5, set_id: 11, set_number: 1, new_number: null, kind: "correct",
  committed_at: "2026-12-28T00:00:00.000Z", related_id: 4, undone: false, superseded: false,
  players: [
    { player_id: 1, name: "Alex", changes: { counts: [{ counter: "ace", before: 1, after: 0 }], participation: null } },
    { player_id: 2, name: "Jordan", changes: { counts: [{ counter: "is_k", before: 0, after: 1 }], participation: ["unknown", "played"] } },
  ],
};

it("offers another correction only for the effective attribution", () => {
  expect(effectiveAction(entry)).toEqual({ entryId: 5, playerId: 2, name: "Jordan", counter: "is_k" });
  expect(effectiveAction({ ...entry, undone: true })).toBeNull();
  expect(effectiveAction({ ...entry, superseded: true })).toBeNull();
  expect(effectiveAction({ ...entry, kind: "adjust_count" })).toBeNull();
  expect(effectiveAction({
    ...entry, players: [entry.players[0], { player_id: null, name: "Deleted player", changes: null }],
  })).toBeNull();
});

it("filters history by stable set identity and includes deletion receipts only under All sets", () => {
  const receipts: EntryHistory[] = [
    entry,
    { ...entry, id: 7, set_id: 22, set_number: 1 },
    { ...entry, id: 8, set_id: null, kind: "set_deleted" },
  ];
  expect(selectedHistory(receipts, new Set([22]), false).map(({ id }) => id)).toEqual([7]);
  expect(selectedHistory(receipts, new Set([11, 22]), true).map(({ id }) => id)).toEqual([5, 7, 8]);
  expect(selectedHistory(receipts, new Set(), false)).toEqual([]);
});

it("keeps separate session stacks per set and starts a new session empty", () => {
  const histories = new Map<number, History>();
  const first = historyForSet(histories, 11);
  first.undo.push({ entryId: 5, label: "Correction", playerIds: [1, 2] });
  expect(historyForSet(histories, 11)).toBe(first);
  expect(historyForSet(histories, 22).undo).toEqual([]);
  expect(historyForSet(new Map(), 11).undo).toEqual([]);
});
