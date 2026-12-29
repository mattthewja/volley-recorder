import type { EntryHistory } from "../../model/recording";
import { actions, type Participation } from "../../statistics/stats";

type HistoryPlayer = EntryHistory["players"][number];

export const historyCounterLabels = new Map(actions.map(([id, label]) => [id, label]));
const participationLabels: Record<Participation, string> = {
  unknown: "Unknown", played: "Played", dnp: "Did not play",
};

export const historyKindLabels: Record<EntryHistory["kind"], string> = {
  set_created: "Set created", set_renumbered: "Set renumbered", set_deleted: "Set deleted",
  action: "New action", adjust_count: "Raw-count adjustment", reclassify: "Counts moved",
  correct: "Linked correction", participation: "Participation changed", undo: "Undo", redo: "Redo",
};

export function historyNameIds(entries: EntryHistory[]) {
  const names = new Map<string, Set<number>>();
  for (const { players } of entries) {
    for (const { player_id, name } of players) {
      if (player_id === null) continue;
      const ids = names.get(name) ?? new Set<number>();
      ids.add(player_id);
      names.set(name, ids);
    }
  }
  return names;
}

export function historyPlayerLabel({ player_id, name }: HistoryPlayer, names: Map<string, Set<number>>) {
  return player_id !== null && (names.get(name)?.size ?? 0) > 1 ? `${name} · Player ${player_id}` : name;
}

export function historyChangeLabels(changes: HistoryPlayer["changes"]) {
  if (!changes) return [];
  const labels = changes.counts.map(({ counter, before, after }) => `${historyCounterLabels.get(counter)}: ${before} → ${after}`);
  if (changes.participation) {
    const [before, after] = changes.participation;
    labels.push(`Participation: ${participationLabels[before]} → ${participationLabels[after]}`);
  }
  return labels;
}
