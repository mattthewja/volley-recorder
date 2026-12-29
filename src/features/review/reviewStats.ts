import type { EntryHistory, SetPlayer, SetRecording } from "../../model/recording";
import { sumCounts, type Counts } from "../../statistics/stats";

export type SetSelection = "all" | number[];
export type ReviewPlayer = Pick<SetPlayer, "id" | "name" | "jersey" | "position"> & { counts: Counts };

export function selectedSets(sets: SetRecording[], selection: SetSelection) {
  return selection === "all" ? sets : sets.filter(({ set }) => selection.includes(set.id));
}

export function selectedHistory(history: EntryHistory[], selectedIds: Set<number>, all: boolean) {
  return history.filter(({ set_id }) => set_id === null ? all : selectedIds.has(set_id));
}

export function toggleSet(sets: SetRecording[], selection: SetSelection, id: number): SetSelection {
  const current = selectedSets(sets, selection).map(({ set }) => set.id);
  const next = current.includes(id) ? current.filter((set) => set !== id) : [...current, id];
  return next.length === sets.length ? "all" : next;
}

export function summarizeMatch(sets: SetRecording[]) {
  const byPlayer = new Map<number, { player: SetPlayer; counts: Counts[] }>();
  for (const { recording } of sets) {
    for (const player of recording.players) {
      const aggregate = byPlayer.get(player.id);
      if (aggregate) aggregate.counts.push(player.stats.counts);
      else byPlayer.set(player.id, { player, counts: [player.stats.counts] });
    }
  }
  const players: ReviewPlayer[] = Array.from(byPlayer.values(), ({ player, counts }) => ({
    id: player.id, name: player.name, jersey: player.jersey, position: player.position, counts: sumCounts(counts),
  }));
  return { players, team: sumCounts(players.map(({ counts }) => counts)) };
}
