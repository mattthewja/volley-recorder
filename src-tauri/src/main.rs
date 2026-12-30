#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod recording;
mod sqlite;

use sqlite::Store;
use std::sync::Mutex;
use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(commands::PendingRestore::default())
        .setup(|app| {
            let open = || -> Result<Store, Box<dyn std::error::Error>> {
                let directory = app.path().app_data_dir()?;
                std::fs::create_dir_all(&directory)?;
                let database = directory.join("volley.sqlite3");
                #[cfg(feature = "demo-data")]
                if sqlite::demo::APP_IDENTIFIERS.contains(&app.config().identifier.as_str()) {
                    sqlite::demo::seed_if_missing(&database)?;
                }
                Store::open(&database)
            };
            app.manage(open().map(Mutex::new).map_err(|error| error.to_string()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::overview,
            commands::setup_record,
            commands::open_recording,
            commands::review_match,
            commands::recent_history,
            commands::player_report,
            commands::change_set,
            commands::change_match_result,
            commands::save_preferences,
            commands::save_backup,
            commands::choose_backup,
            commands::restore_backup,
            commands::cancel_restore,
            commands::change_role,
            commands::change_team_role,
            commands::change_year_option,
            commands::change_directory,
            commands::change_match_roster,
            commands::change_lineup,
            commands::remove_record,
            commands::save_edit,
            commands::save_shortcuts
        ])
        .run(tauri::generate_context!())
        .expect("could not start Volley Recorder");
}
