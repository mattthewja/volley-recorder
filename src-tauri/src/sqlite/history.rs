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
    read_entries(conn, "match_id = ?1", match_id, None, -1)
}

pub fn recent(conn: &Connection, set: &Set) -> Result<Vec<HistoryEntry>> {
    read_entries(
        conn,
        "match_id = ?1 AND set_id = ?2
         AND kind IN ('action', 'adjust_count', 'reclassify', 'correct', 'participation', 'undo', 'redo')",
        set.match_id,
        Some(set.id),
        12,
    )
}

fn read_entries(
    conn: &Connection,
    selection: &str,
    match_id: i64,
    set_id: Option<i64>,
    limit: i64,
) -> Result<Vec<HistoryEntry>> {
    // Bound the selected entries before joining their player changes.
    let mut statement = conn.prepare(&format!(
        "WITH selected AS (
             SELECT * FROM entry_history WHERE {selection} ORDER BY id DESC LIMIT ?3
         )
         SELECT h.id, h.set_id, h.set_number, h.new_number, h.kind, h.committed_at,
                h.related_id, h.undone,
                EXISTS(SELECT 1 FROM entry_history c WHERE c.related_id = h.id
                       AND c.kind = 'correct' AND NOT c.undone),
                hp.slot, hp.player_id, coalesce(p.name, 'Deleted player'), hp.changes
         FROM selected h LEFT JOIN entry_history_players hp ON hp.entry_id = h.id
         LEFT JOIN players p ON p.id = hp.player_id
         ORDER BY h.id DESC, hp.slot"
    ))?;
    let mut rows = statement.query(params![match_id, set_id, limit])?;
    let mut entries: Vec<HistoryEntry> = Vec::new();
    while let Some(row) = rows.next()? {
        let id = row.get(0)?;
        if entries.last().is_none_or(|entry| entry.id != id) {
            entries.push(HistoryEntry {
                id,
                set_id: row.get(1)?,
                set_number: row.get(2)?,
                new_number: row.get(3)?,
                kind: row.get(4)?,
                committed_at: row.get(5)?,
                related_id: row.get(6)?,
                undone: row.get(7)?,
                superseded: row.get(8)?,
                players: Vec::new(),
            });
        }
        if row.get::<_, Option<i64>>(9)?.is_some() {
            let changes: Option<String> = row.get(12)?;
            entries.last_mut().unwrap().players.push(HistoryPlayer {
                player_id: row.get(10)?,
                name: row.get(11)?,
                changes: changes
                    .map(|value| serde_json::from_str(&value))
                    .transpose()?,
            });
        }
    }
    Ok(entries)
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
