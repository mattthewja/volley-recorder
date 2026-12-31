export type Season = { id: number; name: string; start_date: string };
export type PlayerProfile = {
  first_name: string;
  middle_name: string | null;
  last_name: string | null;
  preferred_position: string | null;
};
export type Player = PlayerProfile & { id: number; name: string; notes: string; archived: boolean };
export type Match = {
  id: number; number: number; season_id: number; opponent: string; played_on: string | null; completed: boolean; track_results: boolean;
  tally_override: Score | null; calculated_tally: Score | null; outcome_override: Outcome | null; outcome: Outcome | null;
};
export type Role = { id: number; name: string; short_name: string | null; color: string };
export type TeamRole = { id: number; name: string };
export type YearOption = { id: number; name: string };
export type RosterField = "jersey" | "position" | "team_role" | "year";
export type RosterDetails = Record<RosterField, string | null>;
export type SeasonMembership = { player_id: number; season_id: number; details: RosterDetails };
export type MatchRosterMember = { player_id: number; jersey: string | null; position: string | null; available: boolean };
import type { Outcome, Score } from "./recording";
