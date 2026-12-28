import type { Edit, PlayerStats, Recording } from "./desktop";
import { maxCount, type Counter } from "./stats";

export function withCount(stats: PlayerStats, id: Counter, count: number): PlayerStats {
  if (!Number.isInteger(count) || count < 0 || count > maxCount) {
    throw new Error(`Enter a whole count from 0 to ${maxCount.toLocaleString()}.`);
  }
  if (count > 0 && stats.participation === "dnp") {
    throw new Error("This player is marked DNP. Change participation to Played or Unknown before recording a count.");
  }
  const counts = { ...stats.counts };
  if (count === 0) delete counts[id];
  else counts[id] = count;
  return { ...stats, counts, participation: count > 0 ? "played" : stats.participation };
}

export function reclassify(stats: PlayerStats, from: Counter, to: Counter, amount: number) {
  if (from === to || !Number.isInteger(amount) || amount <= 0 || amount > (stats.counts[from] ?? 0)) {
    throw new Error("Choose two different attack bins and a positive count available in the source bin.");
  }
  const reduced = withCount(stats, from, (stats.counts[from] ?? 0) - amount);
  return withCount(reduced, to, (reduced.counts[to] ?? 0) + amount);
}

export function applyEdit(recording: Recording, edit: Edit): Recording {
  if (edit.kind === "set_notes") return { ...recording, notes: edit.after };
  return {
    ...recording,
    players: recording.players.map((player) =>
      player.id === edit.player_id ? { ...player, stats: edit.after } : player),
  };
}

export function reverseEdit(edit: Edit): Edit {
  if (edit.kind === "set_notes") return { ...edit, before: edit.after, after: edit.before };
  return { ...edit, before: edit.after, after: edit.before };
}
