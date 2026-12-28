import { invoke } from "@tauri-apps/api/core";
import type { Counter, Counts, Participation } from "./stats";

export type Shortcuts = Partial<Record<Counter, string>>;
export type PlayerStats = { counts: Counts; participation: Participation; notes: string };
export type SetPlayer = { id: number; name: string; stats: PlayerStats };
export type Recording = { notes: string; players: SetPlayer[] };
export type SetSummary = { id: number; match_id: number; number: number };
export type Overview = {
  seasons: { id: number; name: string }[];
  players: { id: number; name: string; season_id: number }[];
  matches: { id: number; season_id: number; opponent: string; played_on: string | null }[];
  sets: SetSummary[];
  shortcuts: Shortcuts;
};

type Setup =
  | { kind: "season"; name: string }
  | { kind: "player"; season_id: number; name: string }
  | { kind: "match"; season_id: number; opponent: string; played_on: string | null }
  | { kind: "set"; match_id: number };

export type Edit =
  | { kind: "player"; set_id: number; player_id: number; before: PlayerStats; after: PlayerStats }
  | { kind: "set_notes"; set_id: number; before: string; after: string };

export const desktop = {
  overview: () => invoke<Overview>("overview"),
  setup: (input: Setup) => invoke<number>("setup_record", { input }),
  recording: (setId: number) => invoke<Recording>("recording", { setId }),
  saveEdit: (edit: Edit) => invoke<void>("save_edit", { edit }),
  saveShortcuts: (shortcuts: Shortcuts) => invoke<void>("save_shortcuts", { shortcuts }),
};
