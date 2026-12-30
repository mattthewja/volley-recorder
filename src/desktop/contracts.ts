import type { Outcome, Score, SetOutcome, SetSummary, Shortcuts } from "../model/recording";
import type { Match, MatchRosterMember, Player, PlayerProfile, Role, RosterDetails, RosterField, Season, SeasonMembership, TeamRole, YearOption } from "../model/roster";
import type { Preferences } from "../model/preferences";
import type { Counter, Participation } from "../statistics/stats";

export type RosterCopyRow = {
  player_id: number; source_id: number; expected_source: RosterDetails; fields: RosterField[];
};
export type MatchRosterChange = {
  match_id: number; set_id?: number; before: MatchRosterMember[]; members: MatchRosterMember[];
};
export type Overview = {
  seasons: Season[];
  players: Player[];
  memberships: SeasonMembership[];
  matches: Match[];
  match_rosters: { match_id: number; members: MatchRosterMember[] }[];
  sets: SetSummary[];
  shortcuts: Shortcuts;
  preferences: Preferences;
  roles: Role[];
  team_roles: TeamRole[];
  year_options: YearOption[];
};

export type BackupSummary = {
  file_name: string;
  seasons: number;
  players: number;
  matches: number;
  sets: number;
};

export type Setup =
  | { kind: "season"; name: string; start_date: string }
  | { kind: "player"; season_id?: number; profile: PlayerProfile }
  | { kind: "match"; season_id: number; opponent: string; played_on: string | null; player_ids: number[]; track_results?: boolean }
  | { kind: "set"; match_id: number; number?: number };

export type SetChange =
  | { kind: "renumber"; set_id: number; number: number }
  | { kind: "complete"; set_id: number; completed: boolean }
  | { kind: "result"; set_id: number; score: Score | null; outcome: SetOutcome | null }
  | { kind: "delete"; set_id: number; expected_number: number };

export type DirectoryChange =
  | { kind: "season"; season_id: number; name: string; start_date: string }
  | { kind: "player"; player_id: number; profile: PlayerProfile; notes: string;
    membership?: { season_id: number; details: RosterDetails } }
  | { kind: "archive_player"; player_id: number; archived: boolean }
  | { kind: "membership"; player_id: number; season_id: number; details: RosterDetails }
  | { kind: "add_membership"; player_id: number; season_id: number }
  | { kind: "add_season_players"; season_id: number; player_ids: number[]; imports?: RosterCopyRow[] }
  | { kind: "reorder_roster"; season_id: number; before: number[]; after: number[] }
  | ({ kind: "copy_details"; season_id: number; expected_target: RosterDetails | null } & RosterCopyRow)
  | { kind: "copy_roster"; season_id: number; rows: RosterCopyRow[] };

export type RecordRemoval =
  | { kind: "match"; match_id: number; expected_name: string }
  | { kind: "season"; season_id: number; expected_name: string }
  | { kind: "player"; player_id: number; expected_name: string }
  | { kind: "membership"; season_id: number; player_id: number };

export type SaveEditRequest =
  | { kind: "action"; player_id: number; counter: Counter }
  | { kind: "adjust_count"; player_id: number; counter: Counter; before: number; after: number }
  | { kind: "correct"; entry_id: number; player_id: number; counter: Counter }
  | { kind: "participation"; player_id: number; before: Participation; after: Participation }
  | { kind: "notes"; player_id: number | null; before: string; after: string }
  | { kind: "undo" | "redo"; entry_id: number };

export type MatchResultChange = {
  match_id: number; completed: boolean; track_results: boolean; tally: Score | null; outcome: Outcome | null;
};
export type RoleChange =
  | { kind: "add"; name: string; short_name: string | null; color: string }
  | { kind: "rename"; id: number; name: string; short_name: string | null; color: string }
  | { kind: "delete"; id: number };

export type NamedRosterOptionChange =
  | { kind: "add"; name: string }
  | { kind: "rename"; id: number; name: string }
  | { kind: "delete"; id: number };
