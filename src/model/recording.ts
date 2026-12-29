import type { Counter, Counts, Participation } from "../statistics/stats";
import type { SetLineup } from "./lineup";

export type Shortcuts = Partial<Record<Counter, string>>;
export type Outcome = "won" | "lost" | "tied";
export type SetOutcome = Exclude<Outcome, "tied">;
export type Score = [number, number];
export type PlayerStats = { counts: Counts; participation: Participation; notes: string };
export type SetPlayer = {
  id: number; name: string; jersey: string | null; position: string | null; available: boolean; stats: PlayerStats;
};
export type Recording = { notes: string; players: SetPlayer[] };
export type SetSummary = {
  id: number; match_id: number; number: number; completed: boolean;
  score: Score | null; outcome_override: SetOutcome | null; outcome: SetOutcome | null;
};
export type SetRecording = { set: SetSummary; recording: Recording };
export type OpenSetRecording = SetRecording & { lineup: SetLineup };

export type EntryHistory = {
  id: number;
  set_id: number | null;
  set_number: number;
  new_number: number | null;
  kind: "set_created" | "set_renumbered" | "set_deleted" | "action" | "adjust_count" |
    "reclassify" | "correct" | "participation" | "undo" | "redo";
  committed_at: string;
  related_id: number | null;
  undone: boolean;
  superseded: boolean;
  players: {
    player_id: number | null;
    name: string;
    changes: {
      counts: { counter: Counter; before: number; after: number }[];
      participation: [Participation, Participation] | null;
    } | null;
  }[];
};

export type ReviewSnapshot = { sets: SetRecording[]; history: EntryHistory[] };

export type ReportObservation = { set_id: number; player_id: number; participation: Participation; counts: Counts };
export type ReportSet = { id: number; outcome: SetOutcome | null };
export type ReportMatch = {
  id: number; number: number; season: string; opponent: string; played_on: string | null;
  observations: ReportObservation[]; sets: ReportSet[]; outcome: Outcome | null;
};
