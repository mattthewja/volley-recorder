use std::collections::BTreeSet;

use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};

use super::{find_set, match_roster, Result, Set, Store};

type Positions = [Option<i64>; 6];

#[derive(Debug, Serialize)]
pub struct LineupSnapshot {
    id: i64,
    kind: String,
    saved_at: String,
    positions: Positions,
}

#[derive(Debug, Serialize)]
pub struct PreviousLineup {
    set_number: i64,
    positions: Positions,
}

#[derive(Debug, Serialize)]
pub struct SetLineup {
    pub revision: i64,
    pub current: Positions,
    pub starting: Option<Positions>,
    pub previous: Option<PreviousLineup>,
    pub history: Vec<LineupSnapshot>,
}

#[derive(Deserialize)]
pub struct LineupChange {
    pub set_id: i64,
    pub revision: i64,
    #[serde(flatten)]
    pub edit: LineupEdit,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum LineupEdit {
    Current { positions: Positions },
    Starting { positions: Positions },
    CopyPrevious,
    Rotate,
}

impl Store {
    pub fn change_lineup(&mut self, change: LineupChange) -> Result<SetLineup> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let set = find_set(&tx, change.set_id)?;
        let before = read(&tx, &set)?;
        if before.revision != change.revision {
            return Err("This lineup changed. Reopen the set before editing it again.".into());
        }
        let available = available_players(&tx, set.match_id)?;
        let rotated = matches!(change.edit, LineupEdit::Rotate);
        let (kind, positions, prior) = match change.edit {
            LineupEdit::Current { positions } => ("current", positions, Some(before.current)),
            LineupEdit::Starting { positions } => ("starting", positions, before.starting),
            LineupEdit::CopyPrevious => {
                let source = before
                    .previous
                    .ok_or("The previous set has no available lineup to copy.")?;
                ("copy", source.positions, Some(before.current))
            }
            LineupEdit::Rotate => {
                let mut positions = before.current;
                positions.rotate_left(1);
                ("current", positions, Some(before.current))
            }
        };
        let mut seen = BTreeSet::new();
        for (index, player) in positions.iter().enumerate() {
            if let Some(id) = player {
                if !seen.insert(*id) {
                    return Err("A player can occupy only one court position.".into());
                }
                let retained_starter =
                    kind == "starting" && prior.is_some_and(|slots| slots[index] == *player);
                if !available.contains(id) && !retained_starter {
                    return Err("This player is no longer available for this match.".into());
                }
            }
        }
        if prior != Some(positions) {
            append(&tx, set.id, kind, positions, rotated)?;
        }
        let lineup = read(&tx, &set)?;
        tx.commit()?;
        Ok(lineup)
    }
}

pub(super) fn read(conn: &Connection, set: &Set) -> Result<SetLineup> {
    let mut statement = conn.prepare(
        "SELECT ls.id, CASE WHEN ls.rotated THEN 'rotate' ELSE ls.kind END, ls.saved_at, lp.position, lp.player_id
         FROM lineup_snapshots ls LEFT JOIN lineup_positions lp ON lp.snapshot_id = ls.id
         WHERE ls.set_id = ? ORDER BY ls.id DESC, lp.position",
    )?;
    let mut rows = statement.query([set.id])?;
    let mut history: Vec<LineupSnapshot> = Vec::new();
    while let Some(row) = rows.next()? {
        let id = row.get(0)?;
        if history.last().is_none_or(|last| last.id != id) {
            history.push(LineupSnapshot {
                id,
                kind: row.get(1)?,
                saved_at: row.get(2)?,
                positions: Positions::default(),
            });
        }
        if let Some(position) = row.get::<_, Option<u8>>(3)? {
            history.last_mut().unwrap().positions[usize::from(position - 1)] = Some(row.get(4)?);
        }
    }
    let previous = previous_lineup(conn, set)?;
    Ok(SetLineup {
        revision: history.first().map_or(0, |entry| entry.id),
        current: history
            .iter()
            .find(|entry| entry.kind != "starting")
            .map_or_else(Positions::default, |entry| entry.positions),
        starting: history
            .iter()
            .find(|entry| entry.kind == "starting")
            .map(|entry| entry.positions),
        previous,
        history,
    })
}

fn previous_lineup(conn: &Connection, set: &Set) -> Result<Option<PreviousLineup>> {
    let previous = conn.query_row(
        "SELECT id, number FROM sets WHERE match_id = ? AND number < ? ORDER BY number DESC LIMIT 1",
        params![set.match_id, set.number],
        |row| Ok((row.get(0)?, row.get(1)?)),
    ).optional()?;
    let Some((id, set_number)) = previous else {
        return Ok(None);
    };
    let Some(positions) = latest_current(conn, id)? else {
        return Ok(None);
    };
    let positions = retain_available(positions, &available_players(conn, set.match_id)?);
    Ok(positions
        .iter()
        .any(Option::is_some)
        .then_some(PreviousLineup {
            set_number,
            positions,
        }))
}

fn available_players(conn: &Connection, match_id: i64) -> Result<BTreeSet<i64>> {
    Ok(match_roster(conn, match_id)?
        .into_iter()
        .filter(|member| member.available)
        .map(|member| member.player_id)
        .collect())
}

fn retain_available(positions: Positions, available: &BTreeSet<i64>) -> Positions {
    positions.map(|player| player.filter(|id| available.contains(id)))
}

fn latest_current(conn: &Connection, set_id: i64) -> Result<Option<Positions>> {
    let id: Option<i64> = conn.query_row(
        "SELECT id FROM lineup_snapshots WHERE set_id = ? AND kind <> 'starting' ORDER BY id DESC LIMIT 1",
        [set_id], |row| row.get(0),
    ).optional()?;
    let Some(id) = id else { return Ok(None) };
    let mut statement =
        conn.prepare("SELECT position, player_id FROM lineup_positions WHERE snapshot_id = ?")?;
    let mut rows = statement.query([id])?;
    let mut positions = Positions::default();
    while let Some(row) = rows.next()? {
        positions[usize::from(row.get::<_, u8>(0)? - 1)] = Some(row.get(1)?);
    }
    Ok(Some(positions))
}

fn append(
    conn: &Connection,
    set_id: i64,
    kind: &str,
    positions: Positions,
    rotated: bool,
) -> Result<()> {
    conn.execute(
        "INSERT INTO lineup_snapshots(set_id, kind, rotated) VALUES (?, ?, ?)",
        params![set_id, kind, rotated],
    )?;
    let snapshot = conn.last_insert_rowid();
    let mut insert = conn.prepare(
        "INSERT INTO lineup_positions(snapshot_id, position, player_id) VALUES (?, ?, ?)",
    )?;
    for (index, player) in positions.iter().enumerate() {
        if let Some(id) = player {
            insert.execute(params![snapshot, (index + 1) as u8, id])?;
        }
    }
    Ok(())
}

pub(super) fn clear_unavailable(conn: &Connection, match_id: i64) -> Result<()> {
    let set_ids = conn
        .prepare("SELECT id FROM sets WHERE match_id = ?")?
        .query_map([match_id], |row| row.get(0))?
        .collect::<rusqlite::Result<Vec<i64>>>()?;
    let available = available_players(conn, match_id)?;
    for set_id in set_ids {
        if let Some(before) = latest_current(conn, set_id)? {
            let after = retain_available(before, &available);
            if after != before {
                append(conn, set_id, "availability", after, false)?;
            }
        }
    }
    Ok(())
}
