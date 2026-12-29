use std::collections::BTreeSet;

use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};

use super::{find_set, match_roster, Result, Set, Store};

type Positions = [Option<i64>; 6];

#[derive(Default)]
struct CurrentLineup {
    revision: i64,
    positions: Positions,
    before_swap_id: Option<i64>,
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
    pub previous: Option<PreviousLineup>,
    pub can_undo_swap: bool,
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
    CopyPrevious,
    Rotate,
    CounterRotate,
    UndoSwap,
}

impl Store {
    pub fn change_lineup(&mut self, change: LineupChange) -> Result<SetLineup> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let set = find_set(&tx, change.set_id)?;
        let before = latest_current(&tx, set.id)?;
        if before.revision != change.revision {
            return Err("This lineup changed. Reopen the set before editing it again.".into());
        }
        let available = available_players(&tx, set.match_id)?;
        let rotated = matches!(change.edit, LineupEdit::Rotate | LineupEdit::CounterRotate);
        let manual = matches!(change.edit, LineupEdit::Current { .. });
        let (kind, positions) = match change.edit {
            LineupEdit::Current { positions } => ("current", positions),
            LineupEdit::CopyPrevious => {
                let source = previous_lineup(&tx, &set, &available)?
                    .ok_or("The previous set has no available lineup to copy.")?;
                ("copy", source.positions)
            }
            LineupEdit::Rotate => {
                let mut positions = before.positions;
                positions.rotate_left(1);
                ("current", positions)
            }
            LineupEdit::CounterRotate => {
                let mut positions = before.positions;
                positions.rotate_right(1);
                ("current", positions)
            }
            LineupEdit::UndoSwap => {
                let positions = swap_to_restore(&tx, &before, &available)?
                    .ok_or("There is no court and bench swap to undo.")?;
                ("current", positions)
            }
        };
        let mut seen = BTreeSet::new();
        for id in positions.iter().flatten() {
            if !seen.insert(*id) {
                return Err("A player can occupy only one court position.".into());
            }
            if !available.contains(id) {
                return Err("This player is no longer available for this match.".into());
            }
        }
        if before.positions != positions {
            let before_swap_id =
                (manual && is_bench_swap(&before.positions, &positions)).then_some(before.revision);
            append(&tx, set.id, kind, positions, rotated, before_swap_id)?;
        }
        let lineup = read(&tx, &set)?;
        tx.commit()?;
        Ok(lineup)
    }
}

pub(super) fn read(conn: &Connection, set: &Set) -> Result<SetLineup> {
    let current = latest_current(conn, set.id)?;
    let available = available_players(conn, set.match_id)?;
    Ok(SetLineup {
        revision: current.revision,
        current: current.positions,
        previous: previous_lineup(conn, set, &available)?,
        can_undo_swap: swap_to_restore(conn, &current, &available)?.is_some(),
    })
}

fn is_bench_swap(before: &Positions, after: &Positions) -> bool {
    let mut changes = before
        .iter()
        .zip(after)
        .filter(|(before, after)| before != after);
    matches!(
        (changes.next(), changes.next()),
        (Some((Some(_), Some(_))), None)
    )
}

fn swap_to_restore(
    conn: &Connection,
    current: &CurrentLineup,
    available: &BTreeSet<i64>,
) -> Result<Option<Positions>> {
    let Some(id) = current.before_swap_id else {
        return Ok(None);
    };
    let before = read_positions(conn, id)?;
    Ok((is_bench_swap(&before, &current.positions)
        && retain_available(before, available) == before)
        .then_some(before))
}

fn previous_lineup(
    conn: &Connection,
    set: &Set,
    available: &BTreeSet<i64>,
) -> Result<Option<PreviousLineup>> {
    let previous = conn.query_row(
        "SELECT id, number FROM sets WHERE match_id = ? AND number < ? ORDER BY number DESC LIMIT 1",
        params![set.match_id, set.number],
        |row| Ok((row.get(0)?, row.get(1)?)),
    ).optional()?;
    let Some((id, set_number)) = previous else {
        return Ok(None);
    };
    let positions = retain_available(latest_current(conn, id)?.positions, available);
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

fn latest_current(conn: &Connection, set_id: i64) -> Result<CurrentLineup> {
    // Starting snapshots written by older previews remain separate from the displayed lineup.
    let snapshot = conn
        .query_row(
            "SELECT id, before_swap_id FROM lineup_snapshots
         WHERE set_id = ? AND kind <> 'starting' ORDER BY id DESC LIMIT 1",
            [set_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    let Some((revision, before_swap_id)) = snapshot else {
        return Ok(CurrentLineup::default());
    };
    Ok(CurrentLineup {
        revision,
        before_swap_id,
        positions: read_positions(conn, revision)?,
    })
}

fn read_positions(conn: &Connection, id: i64) -> Result<Positions> {
    let mut statement =
        conn.prepare("SELECT position, player_id FROM lineup_positions WHERE snapshot_id = ?")?;
    let mut rows = statement.query([id])?;
    let mut positions = Positions::default();
    while let Some(row) = rows.next()? {
        positions[usize::from(row.get::<_, u8>(0)? - 1)] = Some(row.get(1)?);
    }
    Ok(positions)
}

fn append(
    conn: &Connection,
    set_id: i64,
    kind: &str,
    positions: Positions,
    rotated: bool,
    before_swap_id: Option<i64>,
) -> Result<()> {
    conn.execute(
        "INSERT INTO lineup_snapshots(set_id, kind, rotated, before_swap_id) VALUES (?, ?, ?, ?)",
        params![set_id, kind, rotated, before_swap_id],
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
        let before = latest_current(conn, set_id)?.positions;
        let after = retain_available(before, &available);
        if after != before {
            append(conn, set_id, "availability", after, false, None)?;
        }
    }
    Ok(())
}
