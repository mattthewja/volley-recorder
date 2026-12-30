use std::path::Path;

use rusqlite::{
    backup::{Backup, StepResult},
    Connection, OpenFlags, OptionalExtension,
};
use serde::Serialize;
use tempfile::NamedTempFile;

use super::{Overview, Result, Store};

pub struct PreparedRestore {
    store: Store,
    _file: NamedTempFile,
}

#[derive(Serialize)]
pub struct BackupSummary {
    file_name: String,
    seasons: usize,
    players: usize,
    matches: usize,
    sets: usize,
}

fn snapshot(source: &Connection, destination: &mut Connection) -> Result<()> {
    let backup = Backup::new(source, destination)?;
    // Copy in one step so an interrupted restore never commits a partial snapshot.
    match backup.step(-1)? {
        StepResult::Done => Ok(()),
        _ => Err("The database is busy. Close any other recorder windows and try again.".into()),
    }
}

fn version(database: &Connection) -> rusqlite::Result<i64> {
    database.pragma_query_value(None, "user_version", |row| row.get(0))
}

fn schema(database: &Connection) -> rusqlite::Result<Vec<(String, String, String)>> {
    database
        .prepare(
            "SELECT type, name, sql FROM sqlite_schema
         WHERE name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND sql IS NOT NULL ORDER BY type, name",
        )?
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
        .collect()
}

impl Store {
    pub fn save_backup(&self, path: &Path) -> Result<()> {
        let folder = path.parent().ok_or("Choose a folder for the backup.")?;
        let file = NamedTempFile::new_in(folder)?;
        let mut target = Connection::open(file.path())?;
        snapshot(&self.0, &mut target)?;
        clear_preferences(&target)?;
        // Rebuild the file so deleted preference values aren't left in unused pages.
        target.execute_batch("VACUUM;")?;
        drop(target);
        file.as_file().sync_all()?;
        file.persist_noclobber(path).map_err(|error| {
            if error.error.kind() == std::io::ErrorKind::AlreadyExists {
                "A file already exists there. Choose a new backup filename.".to_string()
            } else {
                error.error.to_string()
            }
        })?;
        Ok(())
    }

    pub fn prepare_restore(path: &Path) -> Result<(PreparedRestore, BackupSummary)> {
        let source = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let file = NamedTempFile::new()?;
        let mut database = Connection::open(file.path())?;
        snapshot(&source, &mut database)?;
        let expected = Store::open(Path::new(":memory:"))?;
        if version(&database)? != version(&expected.0)?
            || schema(&database)? != schema(&expected.0)?
        {
            return Err("This file does not match the database format supported by this version of Volley Recorder.".into());
        }
        let integrity: String =
            database.pragma_query_value(None, "integrity_check", |row| row.get(0))?;
        if integrity != "ok" || database.prepare("PRAGMA foreign_key_check")?.exists([])? {
            return Err("This backup failed the database integrity check.".into());
        }
        clear_preferences(&database)?;
        let staged = Store(database, Default::default());
        let overview = staged.overview()?;
        let summary = BackupSummary {
            file_name: path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
            seasons: overview.seasons.len(),
            players: overview.players.len(),
            matches: overview.matches.len(),
            sets: overview.sets.len(),
        };
        Ok((
            PreparedRestore {
                store: staged,
                _file: file,
            },
            summary,
        ))
    }

    pub fn restore_backup(&mut self, staged: &mut PreparedRestore) -> Result<Overview> {
        let local = self.0.transaction()?;
        let preferences: Option<String> = local
            .query_row("SELECT value FROM preferences", [], |row| row.get(0))
            .optional()?;
        let shortcuts = local
            .prepare("SELECT counter, key FROM shortcuts")?
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        local.commit()?;

        // Keep destination preferences in the same atomic replacement as the restored data.
        let target = staged.store.0.transaction()?;
        clear_preferences(&target)?;
        if let Some(preferences) = preferences {
            target.execute(
                "INSERT INTO preferences (singleton, value) VALUES (1, ?)",
                [preferences],
            )?;
        }
        for (counter, key) in shortcuts {
            target.execute(
                "INSERT INTO shortcuts (counter, key) VALUES (?, ?)",
                [counter, key],
            )?;
        }
        target.commit()?;
        let overview = staged.store.overview()?;
        snapshot(&staged.store.0, &mut self.0)?;
        self.1.clear();
        Ok(overview)
    }
}

fn clear_preferences(database: &Connection) -> rusqlite::Result<()> {
    database.execute_batch("DELETE FROM preferences; DELETE FROM shortcuts;")
}
