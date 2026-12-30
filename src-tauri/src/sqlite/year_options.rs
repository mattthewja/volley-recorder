use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};

use super::{Result, Store};

#[derive(Serialize)]
pub struct YearOption {
    id: i64,
    name: String,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum YearOptionChange {
    Add { name: String },
    Rename { id: i64, name: String },
    Delete { id: i64 },
}

pub fn year_options(conn: &Connection) -> rusqlite::Result<Vec<YearOption>> {
    conn.prepare("SELECT id, name FROM year_options ORDER BY id")?
        .query_map([], |row| {
            Ok(YearOption {
                id: row.get(0)?,
                name: row.get(1)?,
            })
        })?
        .collect()
}

fn validate_name(conn: &Connection, id: Option<i64>, name: &str) -> Result<()> {
    if name.is_empty() {
        return Err("Enter a year option name.".into());
    }
    let normalized = name.to_lowercase();
    if year_options(conn)?
        .iter()
        .any(|option| Some(option.id) != id && option.name.to_lowercase() == normalized)
    {
        return Err(format!("The year option “{name}” is already in use.").into());
    }
    Ok(())
}

impl Store {
    pub fn change_year_option(&mut self, change: YearOptionChange) -> Result<()> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        match change {
            YearOptionChange::Add { name } => {
                let name = name.trim();
                validate_name(&tx, None, name)?;
                tx.execute("INSERT INTO year_options (name) VALUES (?)", [name])?;
            }
            YearOptionChange::Rename { id, name } => {
                let name = name.trim();
                let previous: String = tx
                    .query_row("SELECT name FROM year_options WHERE id = ?", [id], |row| {
                        row.get(0)
                    })
                    .optional()?
                    .ok_or("This year option is no longer available.")?;
                validate_name(&tx, Some(id), name)?;
                if name != previous {
                    tx.execute(
                        "UPDATE year_options SET name = ? WHERE id = ?",
                        params![name, id],
                    )?;
                    tx.execute(
                        "UPDATE season_roster SET year = ? WHERE year = ?",
                        params![name, previous],
                    )?;
                }
            }
            YearOptionChange::Delete { id } => {
                tx.execute("DELETE FROM year_options WHERE id = ?", [id])?;
            }
        }
        tx.commit()?;
        Ok(())
    }
}
