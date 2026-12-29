use rusqlite::{params, Connection};
use serde::Serialize;

use crate::recording::PlayerChange;

use super::{Result, Set};

#[derive(Serialize)]
pub struct HistoryPlayer {
    pub player_id: Option<i64>,
    pub name: String,
    pub changes: Option<PlayerChange>,
}

#[derive(Serialize)]
pub struct HistoryEntry {
    pub id: i64,
    pub set_id: Option<i64>,
    pub set_number: i64,
    pub new_number: Option<i64>,
    pub kind: String,
    pub committed_at: String,
    pub related_id: Option<i64>,
    pub undone: bool,
    pub superseded: bool,
    pub players: Vec<HistoryPlayer>,
}

pub fn read(conn: &Connection, match_id: i64) -> Result<Vec<HistoryEntry>> {
    let mut entries = conn.prepare(
        "SELECT h.id, h.set_id, h.set_number, h.new_number, h.kind, h.committed_at,
                h.related_id, h.undone,
                EXISTS(SELECT 1 FROM entry_history c WHERE c.related_id = h.id
                       AND c.kind = 'correct' AND NOT c.undone)
         FROM entry_history h WHERE h.match_id = ? ORDER BY h.id DESC",
    )?;
    let mut players = conn.prepare(
        "SELECT hp.entry_id, hp.player_id, coalesce(p.name, 'Deleted player'), hp.changes
         FROM entry_history_players hp JOIN entry_history h ON h.id = hp.entry_id
         LEFT JOIN players p ON p.id = hp.player_id WHERE h.match_id = ?
         ORDER BY hp.entry_id DESC, hp.slot",
    )?;
    let mut by_entry = std::collections::BTreeMap::<i64, Vec<HistoryPlayer>>::new();
    let sides = players.query_map([match_id], |row| {
        Ok((
            row.get(0)?,
            row.get(1)?,
            row.get(2)?,
            row.get::<_, Option<String>>(3)?,
        ))
    })?;
    for side in sides {
        let (id, player_id, name, changes) = side?;
        by_entry.entry(id).or_default().push(HistoryPlayer {
            player_id,
            name,
            changes: changes
                .map(|value| serde_json::from_str(&value))
                .transpose()?,
        });
    }
    let rows = entries.query_map([match_id], |row| {
        let id = row.get(0)?;
        Ok(HistoryEntry {
            id,
            set_id: row.get(1)?,
            set_number: row.get(2)?,
            new_number: row.get(3)?,
            kind: row.get(4)?,
            committed_at: row.get(5)?,
            related_id: row.get(6)?,
            undone: row.get(7)?,
            superseded: row.get(8)?,
            players: by_entry.remove(&id).unwrap_or_default(),
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn append(
    conn: &Connection,
    set: &Set,
    kind: &str,
    related_id: Option<i64>,
    changes: &[(i64, PlayerChange)],
) -> Result<i64> {
    conn.execute(
        "INSERT INTO entry_history(match_id, set_id, set_number, kind, related_id)
         VALUES (?, ?, ?, ?, ?)",
        params![set.match_id, set.id, set.number, kind, related_id],
    )?;
    let id = conn.last_insert_rowid();
    for (slot, (player, change)) in changes.iter().enumerate() {
        conn.execute(
            "INSERT INTO entry_history_players VALUES (?, ?, ?, ?)",
            params![id, slot as i64, player, serde_json::to_string(change)?],
        )?;
    }
    Ok(id)
}

pub fn changes(conn: &Connection, entry_id: i64) -> Result<Vec<(i64, PlayerChange)>> {
    let mut stmt = conn.prepare(
        "SELECT player_id, changes FROM entry_history_players WHERE entry_id = ? ORDER BY slot",
    )?;
    let rows = stmt.query_map([entry_id], |row| {
        Ok((
            row.get::<_, Option<i64>>(0)?,
            row.get::<_, Option<String>>(1)?,
        ))
    })?;
    rows.map(|row| {
        let (Some(player), Some(change)) = row? else {
            return Err("A player involved in this entry was deleted.".into());
        };
        Ok((player, serde_json::from_str(&change)?))
    })
    .collect()
}

pub fn redact_player(conn: &Connection, player_id: i64) -> Result<()> {
    conn.execute(
        "DELETE FROM entry_history WHERE id IN (
             SELECT entry_id FROM entry_history_players WHERE player_id = ?1
         ) AND NOT EXISTS (
             SELECT 1 FROM entry_history_players
             WHERE entry_id = entry_history.id AND player_id != ?1
         )",
        [player_id],
    )?;
    conn.execute(
        "UPDATE entry_history_players SET player_id = NULL, changes = NULL WHERE player_id = ?",
        [player_id],
    )?;
    Ok(())
}
