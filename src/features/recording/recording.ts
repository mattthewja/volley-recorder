import type { SaveEditRequest } from "../../desktop/contracts";
import type { EntryHistory } from "../../model/recording";

type HistoryEntry = { label: string; playerIds: number[] } & (
  { entryId: number } | { notes: Extract<SaveEditRequest, { kind: "notes" }> }
);
export type History = { undo: HistoryEntry[]; redo: HistoryEntry[] };

export function historyForSet(histories: Map<number, History>, id: number): History {
  const existing = histories.get(id);
  if (existing) return existing;
  const history: History = { undo: [], redo: [] };
  histories.set(id, history);
  return history;
}

export function effectiveAction(entry: EntryHistory) {
  if ((entry.kind !== "action" && entry.kind !== "correct") || entry.undone || entry.superseded) return null;
  const player = entry.players.at(-1);
  const count = player?.changes?.counts.find(({ before, after }) => after > before);
  if (!player || player.player_id === null || !count) return null;
  return { entryId: entry.id, playerId: player.player_id, name: player.name, counter: count.counter };
}

export type CorrectionSource = NonNullable<ReturnType<typeof effectiveAction>>;
