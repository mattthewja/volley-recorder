use std::{collections::BTreeMap, sync::Mutex};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

use crate::recording::Edit;
use crate::sqlite::{
    BackupSummary, DirectoryChange, HistoryEntry, LineupChange, MatchResultChange, MatchReview,
    MatchRosterChange, OpenSetRecording, Overview, Preferences, PreparedRestore, RecordRemoval,
    ReportMatch, RoleChange, SaveResult, SetChange, SetLineup, Setup, Store, TeamRoleChange,
    YearOptionChange,
};

type Database<'a> = State<'a, Result<Mutex<Store>, String>>;

#[derive(Default)]
pub struct PendingRestore(Mutex<Option<PreparedRestore>>);

fn with_store<T>(
    db: Database<'_>,
    operation: impl FnOnce(&mut Store) -> Result<T, Box<dyn std::error::Error>>,
) -> Result<T, String> {
    let mut store = db
        .inner()
        .as_ref()
        .map_err(Clone::clone)?
        .lock()
        .map_err(|_| "Database unavailable. Restart Volley Recorder.")?;
    operation(&mut store).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn overview(db: Database<'_>) -> Result<Overview, String> {
    with_store(db, |store| store.overview())
}

#[tauri::command]
pub async fn save_backup(app: AppHandle) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = app
            .dialog()
            .file()
            .set_title("Save database backup")
            .add_filter("Volley Recorder database", &["sqlite3"])
            .set_file_name("volley-backup.sqlite3")
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let mut path = file.into_path().map_err(|error| error.to_string())?;
        if path.extension().is_none() {
            path.set_extension("sqlite3");
        }
        with_store(app.state(), |store| store.save_backup(&path))?;
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn choose_backup(app: AppHandle) -> Result<Option<BackupSummary>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = app
            .dialog()
            .file()
            .set_title("Choose a database backup")
            .add_filter("Volley Recorder database", &["sqlite3"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|error| error.to_string())?;
        let (prepared, summary) = Store::prepare_restore(&path)
            .map_err(|error| format!("Could not validate backup: {error}"))?;
        let pending = app.state::<PendingRestore>();
        *pending
            .0
            .lock()
            .map_err(|_| "Restore unavailable. Restart Volley Recorder.")? = Some(prepared);
        Ok(Some(summary))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn restore_backup(
    db: Database<'_>,
    pending: State<'_, PendingRestore>,
) -> Result<Overview, String> {
    let mut staged = pending
        .0
        .lock()
        .map_err(|_| "Restore unavailable. Restart Volley Recorder.")?;
    let prepared = staged.as_mut().ok_or("Choose a backup before restoring.")?;
    let overview = with_store(db, |store| store.restore_backup(prepared))?;
    *staged = None;
    Ok(overview)
}

#[tauri::command]
pub fn cancel_restore(pending: State<'_, PendingRestore>) -> Result<(), String> {
    *pending
        .0
        .lock()
        .map_err(|_| "Restore unavailable. Restart Volley Recorder.")? = None;
    Ok(())
}

#[tauri::command]
pub fn setup_record(db: Database<'_>, input: Setup) -> Result<i64, String> {
    with_store(db, |store| store.setup(input))
}

#[tauri::command]
pub fn open_recording(
    db: Database<'_>,
    match_id: i64,
    set_id: Option<i64>,
) -> Result<Option<OpenSetRecording>, String> {
    with_store(db, |store| store.open_recording(match_id, set_id))
}

#[tauri::command]
pub fn review_match(db: Database<'_>, match_id: i64) -> Result<MatchReview, String> {
    with_store(db, |store| store.review_match(match_id))
}

#[tauri::command]
pub fn recent_history(db: Database<'_>, set_id: i64) -> Result<Vec<HistoryEntry>, String> {
    with_store(db, |store| store.recent_history(set_id))
}

#[tauri::command]
pub fn player_report(
    db: Database<'_>,
    season_ids: Option<Vec<i64>>,
) -> Result<Vec<ReportMatch>, String> {
    with_store(db, |store| store.player_report(season_ids))
}

#[tauri::command]
pub fn change_set(db: Database<'_>, change: SetChange) -> Result<(), String> {
    with_store(db, |store| store.change_set(change))
}

#[tauri::command]
pub fn change_match_result(db: Database<'_>, change: MatchResultChange) -> Result<(), String> {
    with_store(db, |store| store.change_match_result(change))
}

#[tauri::command]
pub fn save_preferences(db: Database<'_>, preferences: Preferences) -> Result<(), String> {
    with_store(db, |store| store.save_preferences(preferences))
}

#[tauri::command]
pub fn change_role(db: Database<'_>, change: RoleChange) -> Result<(), String> {
    with_store(db, |store| store.change_role(change))
}

#[tauri::command]
pub fn change_team_role(db: Database<'_>, change: TeamRoleChange) -> Result<(), String> {
    with_store(db, |store| store.change_team_role(change))
}

#[tauri::command]
pub fn change_year_option(db: Database<'_>, change: YearOptionChange) -> Result<(), String> {
    with_store(db, |store| store.change_year_option(change))
}

#[tauri::command]
pub fn change_directory(db: Database<'_>, change: DirectoryChange) -> Result<(), String> {
    with_store(db, |store| store.change_directory(change))
}

#[tauri::command]
pub fn change_match_roster(db: Database<'_>, change: MatchRosterChange) -> Result<(), String> {
    with_store(db, |store| store.change_match_roster(change))
}

#[tauri::command]
pub fn change_lineup(db: Database<'_>, change: LineupChange) -> Result<SetLineup, String> {
    with_store(db, |store| store.change_lineup(change))
}

#[tauri::command]
pub fn remove_record(db: Database<'_>, removal: RecordRemoval) -> Result<(), String> {
    with_store(db, |store| store.remove_record(removal))
}

#[tauri::command]
pub fn save_edit(db: Database<'_>, set_id: i64, edit: Edit) -> Result<SaveResult, String> {
    with_store(db, |store| store.edit(set_id, edit))
}

#[tauri::command]
pub fn save_shortcuts(db: Database<'_>, shortcuts: BTreeMap<String, String>) -> Result<(), String> {
    with_store(db, |store| store.save_shortcuts(shortcuts))
}
