import { invoke } from "@tauri-apps/api/core";
import type { EntryHistory, OpenSetRecording, Recording, ReportMatch, ReviewSnapshot, Shortcuts } from "../model/recording";
import type { LineupEdit, SetLineup } from "../model/lineup";
import type { Preferences } from "../model/preferences";
import type { BackupSummary, DirectoryChange, MatchResultChange, MatchRosterChange, NamedRosterOptionChange, Overview, RecordRemoval, RoleChange, SaveEditRequest, SetChange, Setup } from "./contracts";

export const desktop = {
  overview: () => invoke<Overview>("overview"),
  saveBackup: () => invoke<string | null>("save_backup"),
  chooseBackup: () => invoke<BackupSummary | null>("choose_backup"),
  restoreBackup: () => invoke<Overview>("restore_backup"),
  cancelRestore: () => invoke<void>("cancel_restore"),
  setup: (input: Setup) => invoke<number>("setup_record", { input }),
  openRecording: (matchId: number, setId?: number) => invoke<OpenSetRecording | null>("open_recording", { matchId, setId }),
  reviewMatch: (matchId: number) => invoke<ReviewSnapshot>("review_match", { matchId }),
  recentHistory: (setId: number) => invoke<EntryHistory[]>("recent_history", { setId }),
  playerReport: (seasonIds: number[] | null) => invoke<ReportMatch[]>("player_report", { seasonIds }),
  changeSet: (change: SetChange) => invoke<void>("change_set", { change }),
  changeMatchResult: (change: MatchResultChange) => invoke<void>("change_match_result", { change }),
  savePreferences: (preferences: Preferences) => invoke<void>("save_preferences", { preferences }),
  changeRole: (change: RoleChange) => invoke<void>("change_role", { change }),
  changeTeamRole: (change: NamedRosterOptionChange) => invoke<void>("change_team_role", { change }),
  changeYearOption: (change: NamedRosterOptionChange) => invoke<void>("change_year_option", { change }),
  changeDirectory: (change: DirectoryChange) => invoke<void>("change_directory", { change }),
  changeMatchRoster: (change: MatchRosterChange) => invoke<void>("change_match_roster", { change }),
  changeLineup: (setId: number, revision: number, edit: LineupEdit) =>
    invoke<SetLineup>("change_lineup", { change: { set_id: setId, revision, ...edit } }),
  removeRecord: (removal: RecordRemoval) => invoke<void>("remove_record", { removal }),
  saveEdit: (setId: number, edit: SaveEditRequest) =>
    invoke<{ recording: Recording; entry_id: number | null }>("save_edit", { setId, edit }),
  saveShortcuts: (shortcuts: Shortcuts) => invoke<void>("save_shortcuts", { shortcuts }),
};
