#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod store;

use std::{collections::BTreeMap, sync::Mutex};
use store::{Edit, Overview, Recording, Setup, Store};
use tauri::{Manager, State};

type Database<'a> = State<'a, Mutex<Store>>;

fn with_store<T>(
    db: Database<'_>,
    operation: impl FnOnce(&mut Store) -> Result<T, Box<dyn std::error::Error>>,
) -> Result<T, String> {
    let mut store = db
        .lock()
        .map_err(|_| "Database unavailable. Restart Volley Recorder.")?;
    operation(&mut store).map_err(|error| error.to_string())
}

#[tauri::command]
fn overview(db: Database<'_>) -> Result<Overview, String> {
    with_store(db, |store| store.overview())
}

#[tauri::command]
fn setup_record(db: Database<'_>, input: Setup) -> Result<i64, String> {
    with_store(db, |store| store.setup(input))
}

#[tauri::command]
fn recording(db: Database<'_>, set_id: i64) -> Result<Recording, String> {
    with_store(db, |store| store.recording(set_id))
}

#[tauri::command]
fn save_edit(db: Database<'_>, edit: Edit) -> Result<(), String> {
    with_store(db, |store| store.edit(edit))
}

#[tauri::command]
fn save_shortcuts(db: Database<'_>, shortcuts: BTreeMap<String, String>) -> Result<(), String> {
    with_store(db, |store| store.save_shortcuts(shortcuts))
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let directory = app.path().app_data_dir()?;
            std::fs::create_dir_all(&directory)?;
            app.manage(Mutex::new(Store::open(&directory.join("volley.sqlite3"))?));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            overview,
            setup_record,
            recording,
            save_edit,
            save_shortcuts
        ])
        .run(tauri::generate_context!())
        .expect("could not start Volley Recorder");
}
