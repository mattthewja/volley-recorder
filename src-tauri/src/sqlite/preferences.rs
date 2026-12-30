use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};

use super::{clean_optional, preferred_position_too_long, Result, Store, PREFERRED_POSITION_ERROR};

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
    pub(super) name: String,
    short_name: Option<String>,
    color: String,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum RoleChange {
    Add {
        name: String,
        short_name: Option<String>,
        color: Option<String>,
    },
    Rename {
        id: i64,
        name: String,
        short_name: Option<String>,
        color: Option<String>,
    },
    Delete {
        id: i64,
    },
}

#[derive(Serialize)]
pub struct TeamRole {
    pub id: i64,
    pub name: String,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum TeamRoleChange {
    Add { name: String },
    Rename { id: i64, name: String },
    Delete { id: i64 },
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
        .prepare("SELECT id, name, short_name, color FROM roles ORDER BY name COLLATE NOCASE")?
        .query_map([], |row| {
            Ok(Role {
                id: row.get(0)?,
                name: row.get(1)?,
                short_name: row.get(2)?,
                color: row.get(3)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?)
}

pub fn team_roles(conn: &Connection) -> Result<Vec<TeamRole>> {
    Ok(conn
        .prepare("SELECT id, name FROM team_roles ORDER BY name COLLATE NOCASE")?
        .query_map([], |row| {
            Ok(TeamRole {
                id: row.get(0)?,
                name: row.get(1)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?)
}

fn team_role_name<'a>(conn: &Connection, id: Option<i64>, name: &'a str) -> Result<&'a str> {
    let name = role_name(name)?;
    let normalized = name.to_lowercase();
    if team_roles(conn)?
        .iter()
        .any(|role| Some(role.id) != id && role.name.to_lowercase() == normalized)
    {
        return Err(format!("The team role “{name}” is already in use.").into());
    }
    Ok(name)
}

fn role_name(name: &str) -> Result<&str> {
    let name = name.trim();
    if name.is_empty() {
        return Err("Enter a role name.".into());
    }
    Ok(name)
}

fn role_color(color: Option<&str>) -> Result<Option<String>> {
    let Some(color) = color else { return Ok(None) };
    if !color
        .strip_prefix('#')
        .is_some_and(|hex| hex.len() == 6 && hex.bytes().all(|byte| byte.is_ascii_hexdigit()))
    {
        return Err("Choose a valid role color.".into());
    }
    Ok(Some(color.to_ascii_lowercase()))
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
            RoleChange::Add {
                name,
                short_name,
                color,
            } => {
                let name = role_name(&name)?;
                let short_name = clean_optional(&short_name);
                validate_role_choices(&tx, None, name, short_name)?;
                let color = role_color(color.as_deref())?;
                tx.execute(
                    "INSERT INTO roles(name, short_name, color) VALUES (?, ?, COALESCE(?, '#64748b'))",
                    params![name, short_name, color],
                )?;
            }
            RoleChange::Rename {
                id,
                name,
                short_name,
                color,
            } => {
                let name = role_name(&name)?;
                let short_name = clean_optional(&short_name);
                let previous: String = tx
                    .query_row("SELECT name FROM roles WHERE id = ?", [id], |row| {
                        row.get(0)
                    })
                    .optional()?
                    .ok_or("This role is no longer available.")?;
                if name != previous && preferred_position_too_long(name) {
                    let used_as_preferred = tx.query_row(
                        "SELECT EXISTS(SELECT 1 FROM players WHERE preferred_position = ? COLLATE NOCASE)",
                        [&previous],
                        |row| row.get::<_, bool>(0),
                    )?;
                    if used_as_preferred {
                        return Err(PREFERRED_POSITION_ERROR.into());
                    }
                }
                validate_role_choices(&tx, Some(id), name, short_name)?;
                let color = role_color(color.as_deref())?;
                tx.execute(
                    "UPDATE roles SET name = ?, short_name = ?, color = COALESCE(?, color) WHERE id = ?",
                    params![name, short_name, color, id],
                )?;
                if name != previous {
                    tx.execute("UPDATE players SET preferred_position = ? WHERE preferred_position = ? COLLATE NOCASE", params![name, previous])?;
                    tx.execute(
                        "UPDATE season_roster SET position = ? WHERE position = ? COLLATE NOCASE",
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

    pub fn change_team_role(&mut self, change: TeamRoleChange) -> Result<()> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        match change {
            TeamRoleChange::Add { name } => {
                let name = team_role_name(&tx, None, &name)?;
                tx.execute("INSERT INTO team_roles (name) VALUES (?)", [name])?;
            }
            TeamRoleChange::Rename { id, name } => {
                let name = team_role_name(&tx, Some(id), &name)?;
                let previous: String = tx
                    .query_row("SELECT name FROM team_roles WHERE id = ?", [id], |row| {
                        row.get(0)
                    })
                    .optional()?
                    .ok_or("This team role is no longer available.")?;
                if name != previous {
                    tx.execute(
                        "UPDATE team_roles SET name = ? WHERE id = ?",
                        params![name, id],
                    )?;
                    tx.execute(
                        "UPDATE season_roster SET team_role = ? WHERE team_role = ? COLLATE NOCASE",
                        params![name, previous],
                    )?;
                }
            }
            TeamRoleChange::Delete { id } => {
                tx.execute("DELETE FROM team_roles WHERE id = ?", [id])?;
            }
        }
        tx.commit()?;
        Ok(())
    }
}
