use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};

use super::{clean_optional, Result, Store};

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum Theme {
    #[default]
    System,
    Light,
    Dark,
}

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum InterfaceSize {
    Small,
    #[default]
    Standard,
    Large,
}

#[derive(Deserialize, Serialize)]
pub struct Preferences {
    theme: Theme,
    interface_size: InterfaceSize,
    animations: bool,
    sounds: bool,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            theme: Theme::System,
            interface_size: InterfaceSize::Standard,
            animations: true,
            sounds: false,
        }
    }
}

#[derive(Serialize)]
pub struct Role {
    id: i64,
    name: String,
    short_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum RoleChange {
    Add {
        name: String,
        short_name: Option<String>,
    },
    Rename {
        id: i64,
        name: String,
        short_name: Option<String>,
    },
    Delete {
        id: i64,
    },
}

pub fn read(conn: &Connection) -> Result<Preferences> {
    let stored: Option<String> = conn
        .query_row("SELECT value FROM preferences", [], |row| row.get(0))
        .optional()?;
    Ok(stored
        .map(|value| serde_json::from_str(&value))
        .transpose()?
        .unwrap_or_default())
}

pub fn roles(conn: &Connection) -> Result<Vec<Role>> {
    Ok(conn
        .prepare("SELECT id, name, short_name FROM roles ORDER BY name COLLATE NOCASE")?
        .query_map([], |row| {
            Ok(Role {
                id: row.get(0)?,
                name: row.get(1)?,
                short_name: row.get(2)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?)
}

fn role_name(name: &str) -> Result<&str> {
    let name = name.trim();
    if name.is_empty() {
        return Err("Enter a role name.".into());
    }
    Ok(name)
}

fn validate_role_choices(
    conn: &Connection,
    id: Option<i64>,
    name: &str,
    short_name: Option<&str>,
) -> Result<()> {
    let normalized_name = name.to_lowercase();
    let normalized_short = short_name.map(str::to_lowercase);
    let mut conflicts = Vec::new();
    let catalog = roles(conn)?;
    let mut other_roles = catalog.iter().filter(|role| Some(role.id) != id);
    if other_roles
        .clone()
        .any(|role| role.name.to_lowercase() == normalized_name)
    {
        conflicts.push(format!("The role name “{name}” is already in use."));
    }
    if let Some(short_name) = short_name {
        if other_roles
            .any(|role| role.short_name.as_deref().map(str::to_lowercase) == normalized_short)
        {
            conflicts.push(format!("The short name “{short_name}” is already in use."));
        }
    }
    if !conflicts.is_empty() {
        return Err(format!("Duplicate role: {}", conflicts.join(" ")).into());
    }
    Ok(())
}

impl Store {
    pub fn save_preferences(&mut self, preferences: Preferences) -> Result<()> {
        self.0.execute(
            "INSERT INTO preferences VALUES (1, ?) ON CONFLICT(singleton) DO UPDATE SET value = excluded.value",
            [serde_json::to_string(&preferences)?],
        )?;
        Ok(())
    }

    pub fn change_role(&mut self, change: RoleChange) -> Result<()> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        match change {
            RoleChange::Add { name, short_name } => {
                let name = role_name(&name)?;
                let short_name = clean_optional(&short_name);
                validate_role_choices(&tx, None, name, short_name)?;
                tx.execute(
                    "INSERT INTO roles(name, short_name) VALUES (?, ?)",
                    params![name, short_name],
                )?;
            }
            RoleChange::Rename {
                id,
                name,
                short_name,
            } => {
                let name = role_name(&name)?;
                let short_name = clean_optional(&short_name);
                let previous: String = tx
                    .query_row("SELECT name FROM roles WHERE id = ?", [id], |row| {
                        row.get(0)
                    })
                    .optional()?
                    .ok_or("This role is no longer available.")?;
                validate_role_choices(&tx, Some(id), name, short_name)?;
                tx.execute(
                    "UPDATE roles SET name = ?, short_name = ? WHERE id = ?",
                    params![name, short_name, id],
                )?;
                if name != previous {
                    tx.execute("UPDATE players SET preferred_position = ? WHERE preferred_position = ? COLLATE NOCASE", params![name, previous])?;
                    tx.execute(
                        "UPDATE season_roster SET position = ? WHERE position = ? COLLATE NOCASE",
                        params![name, previous],
                    )?;
                    tx.execute(
                        "UPDATE season_roster SET team_role = ? WHERE team_role = ? COLLATE NOCASE",
                        params![name, previous],
                    )?;
                }
            }
            RoleChange::Delete { id } => {
                tx.execute("DELETE FROM roles WHERE id = ?", [id])?;
            }
        }
        tx.commit()?;
        Ok(())
    }
}
