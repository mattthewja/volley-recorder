use std::{collections::BTreeMap, path::Path, time::Duration};

use rusqlite::{params, Connection, OptionalExtension, Transaction, TransactionBehavior};
use serde::{Deserialize, Serialize};

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

pub struct Store(Connection);

#[derive(Serialize)]
pub struct Season {
    id: i64,
    name: String,
}

#[derive(Serialize)]
pub struct Player {
    id: i64,
    name: String,
    season_id: i64,
}

#[derive(Serialize)]
pub struct Match {
    id: i64,
    season_id: i64,
    opponent: String,
    played_on: Option<String>,
}

#[derive(Serialize)]
pub struct Set {
    id: i64,
    match_id: i64,
    number: i64,
}

#[derive(Serialize)]
pub struct Overview {
    seasons: Vec<Season>,
    players: Vec<Player>,
    matches: Vec<Match>,
    sets: Vec<Set>,
    shortcuts: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Participation {
    #[default]
    Unknown,
    Played,
    Dnp,
}

impl Participation {
    fn from_db(value: &str) -> Self {
        match value {
            "played" => Self::Played,
            "dnp" => Self::Dnp,
            _ => Self::Unknown,
        }
    }

    fn as_str(&self) -> &'static str {
        match self {
            Self::Unknown => "unknown",
            Self::Played => "played",
            Self::Dnp => "dnp",
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlayerStats {
    participation: Participation,
    notes: String,
    counts: BTreeMap<String, u32>,
}

#[derive(Serialize)]
struct SetPlayer {
    id: i64,
    name: String,
    stats: PlayerStats,
}

#[derive(Serialize)]
pub struct Recording {
    notes: String,
    players: Vec<SetPlayer>,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Setup {
    Season {
        name: String,
    },
    Player {
        season_id: i64,
        name: String,
    },
    Match {
        season_id: i64,
        opponent: String,
        played_on: Option<String>,
    },
    Set {
        match_id: i64,
    },
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Edit {
    Player {
        set_id: i64,
        player_id: i64,
        before: PlayerStats,
        after: PlayerStats,
    },
    SetNotes {
        set_id: i64,
        before: String,
        after: String,
    },
}

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        let mut conn = Connection::open(path)?;
        conn.busy_timeout(Duration::from_secs(5))?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.pragma_update(None, "synchronous", "FULL")?;
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let version: i64 = tx.pragma_query_value(None, "user_version", |row| row.get(0))?;
        match version {
            0 => {
                tx.execute_batch(include_str!("../migrations/001_recorder.sql"))?;
                tx.pragma_update(None, "user_version", 1)?;
            }
            1 => {}
            _ => return Err("This database was created by a newer Volley Recorder.".into()),
        }
        tx.commit()?;
        Ok(Self(conn))
    }

    pub fn overview(&self) -> Result<Overview> {
        let conn = self.0.unchecked_transaction()?;
        let seasons = conn
            .prepare("SELECT id, name FROM seasons ORDER BY id DESC")?
            .query_map([], |r| {
                Ok(Season {
                    id: r.get(0)?,
                    name: r.get(1)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let players = conn
            .prepare(
                "SELECT p.id, p.name, sr.season_id FROM season_roster sr
             JOIN players p ON p.id = sr.player_id ORDER BY p.id",
            )?
            .query_map([], |r| {
                Ok(Player {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    season_id: r.get(2)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let matches = conn
            .prepare("SELECT id, season_id, opponent, played_on FROM matches ORDER BY id DESC")?
            .query_map([], |r| {
                Ok(Match {
                    id: r.get(0)?,
                    season_id: r.get(1)?,
                    opponent: r.get(2)?,
                    played_on: r.get(3)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let sets = conn
            .prepare("SELECT id, match_id, number FROM sets ORDER BY number")?
            .query_map([], |r| {
                Ok(Set {
                    id: r.get(0)?,
                    match_id: r.get(1)?,
                    number: r.get(2)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let shortcuts = conn
            .prepare("SELECT counter, key FROM shortcuts")?
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<rusqlite::Result<_>>()?;
        conn.commit()?;
        Ok(Overview {
            seasons,
            players,
            matches,
            sets,
            shortcuts,
        })
    }

    pub fn setup(&mut self, input: Setup) -> Result<i64> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let id = match input {
            Setup::Season { name } => tx.query_row(
                "INSERT INTO seasons(name) VALUES (?) RETURNING id",
                [name.trim()],
                |r| r.get(0),
            )?,
            Setup::Player { season_id, name } => {
                let id: i64 = tx.query_row(
                    "INSERT INTO players(name) VALUES (?) RETURNING id",
                    [name.trim()],
                    |r| r.get(0),
                )?;
                tx.execute(
                    "INSERT INTO season_roster VALUES (?, ?)",
                    params![season_id, id],
                )?;
                id
            }
            Setup::Match {
                season_id,
                opponent,
                played_on,
            } => {
                let id: i64 = tx.query_row(
                    "INSERT INTO matches(season_id, opponent, played_on) VALUES (?, ?, ?) RETURNING id",
                    params![season_id, opponent.trim(), played_on], |r| r.get(0),
                )?;
                let roster_size = tx.execute(
                    "INSERT INTO match_roster SELECT ?1, player_id FROM season_roster WHERE season_id = ?2",
                    params![id, season_id],
                )?;
                if roster_size == 0 {
                    return Err(
                        "Add at least one player to the season before creating a match.".into(),
                    );
                }
                add_set(&tx, id)?
            }
            Setup::Set { match_id } => add_set(&tx, match_id)?,
        };
        tx.commit()?;
        Ok(id)
    }

    pub fn recording(&self, set_id: i64) -> Result<Recording> {
        let tx = self.0.unchecked_transaction()?;
        let notes = tx.query_row("SELECT notes FROM sets WHERE id = ?", [set_id], |r| {
            r.get(0)
        })?;
        let players = {
            let mut stmt = tx.prepare(
                "SELECT p.id, p.name FROM player_sets ps JOIN players p ON p.id = ps.player_id
                 WHERE ps.set_id = ? ORDER BY p.id",
            )?;
            let rows = stmt.query_map([set_id], |r| Ok((r.get(0)?, r.get(1)?)))?;
            rows.map(|row| {
                let (id, name) = row?;
                Ok(SetPlayer {
                    id,
                    name,
                    stats: read_stats(&tx, set_id, id)?,
                })
            })
            .collect::<Result<_>>()?
        };
        tx.commit()?;
        Ok(Recording { notes, players })
    }

    pub fn edit(&mut self, edit: Edit) -> Result<()> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        match edit {
            Edit::Player {
                set_id,
                player_id,
                before,
                after,
            } => {
                if read_stats(&tx, set_id, player_id)? != before {
                    return Err(
                        "These stats changed elsewhere. Reopen the set before making another edit."
                            .into(),
                    );
                }
                if !after.counts.is_empty() && after.participation != Participation::Played {
                    return Err("A player with recorded counts must be marked played.".into());
                }
                tx.execute(
                    "UPDATE player_sets SET participation = ?, notes = ? WHERE set_id = ? AND player_id = ?",
                    params![after.participation.as_str(), after.notes, set_id, player_id],
                )?;
                tx.execute(
                    "DELETE FROM player_counts WHERE set_id = ? AND player_id = ?",
                    params![set_id, player_id],
                )?;
                let mut write = tx.prepare("INSERT INTO player_counts VALUES (?, ?, ?, ?)")?;
                for (counter, count) in after.counts {
                    write.execute(params![set_id, player_id, counter, count])?;
                }
            }
            Edit::SetNotes {
                set_id,
                before,
                after,
            } => {
                let updated = tx.execute(
                    "UPDATE sets SET notes = ? WHERE id = ? AND notes = ?",
                    params![after, set_id, before],
                )?;
                if updated == 0 {
                    return Err(
                        "These notes changed elsewhere. Reopen the set before editing them.".into(),
                    );
                }
            }
        }
        tx.commit()?;
        Ok(())
    }

    pub fn save_shortcuts(&mut self, shortcuts: BTreeMap<String, String>) -> Result<()> {
        let tx = self.0.transaction()?;
        tx.execute("DELETE FROM shortcuts", [])?;
        for (counter, key) in shortcuts {
            tx.execute("INSERT INTO shortcuts VALUES (?, ?)", params![counter, key])?;
        }
        tx.commit()?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_set(store: &mut Store) -> (i64, i64) {
        let season_id = store
            .setup(Setup::Season {
                name: "Test season".into(),
            })
            .unwrap();
        let player_id = store
            .setup(Setup::Player {
                season_id,
                name: "Sample player".into(),
            })
            .unwrap();
        let set_id = store
            .setup(Setup::Match {
                season_id,
                opponent: "Sample opponent".into(),
                played_on: None,
            })
            .unwrap();
        (set_id, player_id)
    }

    #[test]
    fn commits_ordered_edits_and_reopens_the_same_database() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("volley.sqlite3");
        let mut store = Store::open(&path).unwrap();
        let (set_id, player_id) = sample_set(&mut store);
        let mut before = PlayerStats::default();
        for count in 1..=30 {
            let mut after = before.clone();
            after.participation = Participation::Played;
            after.counts.insert("is_k".into(), count);
            store
                .edit(Edit::Player {
                    set_id,
                    player_id,
                    before,
                    after: after.clone(),
                })
                .unwrap();
            before = after;
        }
        store
            .edit(Edit::SetNotes {
                set_id,
                before: String::new(),
                after: "Paused after a run".into(),
            })
            .unwrap();
        drop(store);
        let reopened = Store::open(&path).unwrap().recording(set_id).unwrap();
        assert_eq!(reopened.notes, "Paused after a run");
        assert_eq!(reopened.players[0].stats, before);
    }

    #[test]
    fn rolls_back_a_failed_write_and_rejects_stale_edits() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (set_id, player_id) = sample_set(&mut store);
        let empty = PlayerStats::default();
        let played = PlayerStats {
            participation: Participation::Played,
            notes: "Kept".into(),
            counts: BTreeMap::from([("ace".into(), 1)]),
        };
        store
            .edit(Edit::Player {
                set_id,
                player_id,
                before: empty.clone(),
                after: played.clone(),
            })
            .unwrap();
        let invalid = PlayerStats {
            notes: "Discarded".into(),
            counts: BTreeMap::from([("not_a_counter".into(), 1)]),
            ..played.clone()
        };
        assert!(store
            .edit(Edit::Player {
                set_id,
                player_id,
                before: played.clone(),
                after: invalid
            })
            .is_err());
        assert!(store
            .edit(Edit::Player {
                set_id,
                player_id,
                before: empty.clone(),
                after: empty
            })
            .is_err());
        assert_eq!(store.recording(set_id).unwrap().players[0].stats, played);
    }

    #[test]
    fn match_roster_is_snapshotted_and_set_counts_are_independent() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (first, player_id) = sample_set(&mut store);
        let overview = store.overview().unwrap();
        let extra = store
            .setup(Setup::Player {
                season_id: overview.seasons[0].id,
                name: "Sample player".into(),
            })
            .unwrap();
        assert_ne!(extra, player_id);
        let second = store
            .setup(Setup::Set {
                match_id: overview.matches[0].id,
            })
            .unwrap();
        assert_ne!(first, second);
        let new_set = store.recording(second).unwrap();
        assert_eq!(new_set.players.len(), 1);
        assert_eq!(new_set.players[0].id, player_id);
        assert_eq!(new_set.players[0].stats, PlayerStats::default());
        assert!(store
            .edit(Edit::Player {
                set_id: second,
                player_id: extra,
                before: PlayerStats::default(),
                after: PlayerStats::default(),
            })
            .is_err());
    }

    #[test]
    fn rejects_newer_schema_without_modifying_it() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("volley.sqlite3");
        let future = Connection::open(&path).unwrap();
        future.pragma_update(None, "user_version", 2).unwrap();
        assert!(Store::open(&path).is_err());
        let version: i64 = future
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        assert_eq!(version, 2);
    }
}

fn add_set(tx: &Transaction<'_>, match_id: i64) -> Result<i64> {
    let id = tx.query_row(
        "INSERT INTO sets(match_id, number)
         SELECT ?1, coalesce(max(number), 0) + 1 FROM sets WHERE match_id = ?1 RETURNING id",
        [match_id],
        |r| r.get(0),
    )?;
    tx.execute(
        "INSERT INTO player_sets(set_id, match_id, player_id)
         SELECT ?1, match_id, player_id FROM match_roster WHERE match_id = ?2",
        params![id, match_id],
    )?;
    Ok(id)
}

fn read_stats(conn: &Connection, set_id: i64, player_id: i64) -> Result<PlayerStats> {
    let (participation, notes) = conn
        .query_row(
            "SELECT participation, notes FROM player_sets WHERE set_id = ? AND player_id = ?",
            params![set_id, player_id],
            |r| Ok((Participation::from_db(&r.get::<_, String>(0)?), r.get(1)?)),
        )
        .optional()?
        .ok_or("This player is not on the set roster.")?;
    let counts = conn
        .prepare("SELECT counter, count FROM player_counts WHERE set_id = ? AND player_id = ?")?
        .query_map(params![set_id, player_id], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<rusqlite::Result<_>>()?;
    Ok(PlayerStats {
        participation,
        notes,
        counts,
    })
}
