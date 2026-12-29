use std::collections::BTreeMap;

use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::Serialize;

use crate::recording::{Edit, Participation, PlayerChange, PlayerStats};

use super::{
    find_set, history, lineups, set_summary, Result, Set, SetLineup, Store, SET_RESULT_COLUMNS,
};

#[derive(Serialize)]
pub struct SetPlayer {
    pub id: i64,
    pub name: String,
    pub jersey: Option<String>,
    pub position: Option<String>,
    pub available: bool,
    pub stats: PlayerStats,
}

#[derive(Serialize)]
pub struct Recording {
    pub notes: String,
    pub players: Vec<SetPlayer>,
}

#[derive(Serialize)]
pub struct SetRecording {
    pub set: Set,
    pub recording: Recording,
}

#[derive(Serialize)]
pub struct OpenSetRecording {
    pub set: Set,
    pub recording: Recording,
    pub lineup: SetLineup,
}

#[derive(Serialize)]
pub struct MatchReview {
    pub sets: Vec<SetRecording>,
    pub history: Vec<history::HistoryEntry>,
}

#[derive(Serialize)]
pub struct ReportMatch {
    pub id: i64,
    pub number: i64,
    pub season: String,
    pub opponent: String,
    pub played_on: Option<String>,
    pub observations: Vec<ReportObservation>,
    pub sets: Vec<ReportSet>,
    pub outcome: Option<String>,
}

#[derive(Serialize)]
pub struct ReportObservation {
    pub set_id: i64,
    pub player_id: i64,
    pub participation: String,
    pub counts: BTreeMap<String, u32>,
}

#[derive(Serialize)]
pub struct ReportSet {
    pub id: i64,
    pub outcome: Option<String>,
}

#[derive(Serialize)]
pub struct SaveResult {
    pub recording: Recording,
    pub entry_id: Option<i64>,
}

impl Store {
    pub fn player_report(&self, season_ids: Option<Vec<i64>>) -> Result<Vec<ReportMatch>> {
        let selection = season_ids
            .map(|ids| serde_json::to_string(&ids))
            .transpose()?;
        let mut statement = self.0.prepare(
            "SELECT m.id, m.opponent, m.played_on, s.id, ps.player_id, ps.participation,
                    pc.counter, pc.count, m.outcome, s.outcome, m.number, season.name
             FROM match_results m
             JOIN seasons season ON season.id = m.season_id
             JOIN set_results s ON s.match_id = m.id
             LEFT JOIN player_sets ps ON ps.set_id = s.id
             LEFT JOIN player_counts pc ON pc.set_id = ps.set_id AND pc.player_id = ps.player_id
             WHERE ?1 IS NULL OR m.season_id IN (SELECT value FROM json_each(?1))
             ORDER BY m.played_on IS NULL, m.played_on, m.id, s.id, ps.player_id",
        )?;
        let mut rows = statement.query([selection])?;
        let mut matches: Vec<ReportMatch> = Vec::new();
        let mut last_observation = None;
        while let Some(row) = rows.next()? {
            let match_id = row.get(0)?;
            if matches.last().is_none_or(|current| current.id != match_id) {
                matches.push(ReportMatch {
                    id: match_id,
                    number: row.get(10)?,
                    season: row.get(11)?,
                    opponent: row.get(1)?,
                    played_on: row.get(2)?,
                    observations: Vec::new(),
                    sets: Vec::new(),
                    outcome: row.get(8)?,
                });
                last_observation = None;
            }
            let set_id = row.get(3)?;
            let current = matches.last_mut().unwrap();
            if current.sets.last().is_none_or(|set| set.id != set_id) {
                current.sets.push(ReportSet {
                    id: set_id,
                    outcome: row.get(9)?,
                });
            }
            let Some(player_id) = row.get::<_, Option<i64>>(4)? else {
                continue;
            };
            let observations = &mut current.observations;
            if last_observation != Some((set_id, player_id)) {
                observations.push(ReportObservation {
                    set_id,
                    player_id,
                    participation: row.get(5)?,
                    counts: BTreeMap::new(),
                });
                last_observation = Some((set_id, player_id));
            }
            if let Some(counter) = row.get::<_, Option<String>>(6)? {
                observations
                    .last_mut()
                    .unwrap()
                    .counts
                    .insert(counter, row.get(7)?);
            }
        }
        Ok(matches)
    }

    pub fn open_recording(
        &mut self,
        match_id: i64,
        set_id: Option<i64>,
    ) -> Result<Option<OpenSetRecording>> {
        self.select_set(match_id, set_id)?
            .map(|set| {
                let tx = self.0.unchecked_transaction()?;
                let recording = read_recording(&tx, set.id, true)?;
                let lineup = lineups::read(&tx, &set)?;
                tx.commit()?;
                Ok(OpenSetRecording {
                    set,
                    recording,
                    lineup,
                })
            })
            .transpose()
    }

    #[cfg(test)]
    pub fn recording(&self, set_id: i64) -> Result<Recording> {
        let tx = self.0.unchecked_transaction()?;
        let recording = read_recording(&tx, set_id, false)?;
        tx.commit()?;
        Ok(recording)
    }

    pub fn review_match(&self, match_id: i64) -> Result<MatchReview> {
        let tx = self.0.unchecked_transaction()?;
        let exists = tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM matches WHERE id = ?)",
            [match_id],
            |row| row.get::<_, bool>(0),
        )?;
        if !exists {
            return Err("This match is no longer available.".into());
        }
        let sets = tx
            .prepare(&format!(
                "SELECT {SET_RESULT_COLUMNS} FROM set_results WHERE match_id = ? ORDER BY number"
            ))?
            .query_map([match_id], set_summary)?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        let sets = sets
            .into_iter()
            .map(|set| {
                let recording = read_recording(&tx, set.id, false)?;
                Ok(SetRecording { set, recording })
            })
            .collect::<Result<_>>()?;
        let history = history::read(&tx, match_id)?;
        tx.commit()?;
        Ok(MatchReview { sets, history })
    }

    pub fn recent_history(&self, set_id: i64) -> Result<Vec<history::HistoryEntry>> {
        let tx = self.0.unchecked_transaction()?;
        let set = find_set(&tx, set_id)?;
        let entries = history::recent(&tx, &set)?;
        tx.commit()?;
        Ok(entries)
    }

    pub fn edit(&mut self, set_id: i64, edit: Edit) -> Result<SaveResult> {
        let Self(conn, session_entries) = self;
        let travel_target = match &edit {
            Edit::Undo { entry_id } | Edit::Redo { entry_id } => Some(*entry_id),
            _ => None,
        };
        if travel_target.is_some_and(|entry_id| !session_entries.contains(&entry_id)) {
            return Err("Only changes made in this session can be undone or redone.".into());
        }
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let set = find_set(&tx, set_id)?;
        let entry_id = match edit {
            Edit::Action { player_id, counter } => {
                if !tx.query_row(
                    "SELECT EXISTS(SELECT 1 FROM match_roster
                     WHERE match_id = ? AND player_id = ? AND available)",
                    params![set.match_id, player_id],
                    |row| row.get::<_, bool>(0),
                )? {
                    return Err("This player is not available for new actions on this set.".into());
                }
                change_player(&tx, &set, player_id, "action", |stats| {
                    stats.move_in(&counter, 1)
                })?
            }
            Edit::AdjustCount {
                player_id,
                counter,
                before,
                after,
            } => change_player(&tx, &set, player_id, "adjust_count", |stats| {
                if stats.count(&counter) != before {
                    return Err(STALE);
                }
                stats.set_count(&counter, after)
            })?,
            Edit::Reclassify {
                player_id,
                from,
                to,
                amount,
            } => {
                if from == to || amount == 0 {
                    return Err("Choose different bins and a positive count.".into());
                }
                change_player(&tx, &set, player_id, "reclassify", |stats| {
                    stats.move_out(&from, amount)?;
                    stats.move_in(&to, amount)
                })?
            }
            Edit::Correct {
                entry_id,
                player_id,
                counter,
            } => Some(correct(&tx, &set, entry_id, player_id, &counter)?),
            Edit::Participation {
                player_id,
                before,
                after,
            } => change_player(&tx, &set, player_id, "participation", |stats| {
                if stats.participation != before {
                    return Err(STALE);
                }
                stats.participation = after;
                Ok(())
            })?,
            Edit::Notes {
                player_id,
                before,
                after,
            } => {
                let updated = match player_id {
                    Some(player) => {
                        ensure_set_player(&tx, &set, player)?;
                        tx.execute(
                            "UPDATE player_sets SET notes = ? WHERE set_id = ? AND player_id = ? AND notes = ?",
                            params![after, set_id, player, before],
                        )?
                    }
                    None => tx.execute(
                        "UPDATE sets SET notes = ? WHERE id = ? AND notes = ?",
                        params![after, set_id, before],
                    )?,
                };
                if updated == 0 {
                    return Err(
                        "These notes changed elsewhere. Reopen the set before editing them.".into(),
                    );
                }
                None
            }
            Edit::Undo { entry_id } => Some(travel(&tx, &set, entry_id, true)?),
            Edit::Redo { entry_id } => Some(travel(&tx, &set, entry_id, false)?),
        };
        let recording = read_recording(&tx, set_id, true)?;
        tx.commit()?;
        if let Some(id) = entry_id.filter(|_| travel_target.is_none()) {
            session_entries.insert(id);
        }
        Ok(SaveResult {
            recording,
            entry_id,
        })
    }
}

const STALE: &str = "These stats changed elsewhere. Reopen the set before editing them.";

fn ensure_set_player(conn: &Connection, set: &Set, player: i64) -> Result<()> {
    conn.execute(
        "INSERT INTO player_sets(set_id, match_id, player_id)
         SELECT ?1, match_id, player_id FROM match_roster WHERE match_id = ?2 AND player_id = ?3 AND available
         ON CONFLICT(set_id, player_id) DO NOTHING",
        params![set.id, set.match_id, player],
    )?;
    Ok(())
}

fn change_player(
    conn: &Connection,
    set: &Set,
    player_id: i64,
    kind: &str,
    update: impl FnOnce(&mut PlayerStats) -> std::result::Result<(), &'static str>,
) -> Result<Option<i64>> {
    ensure_set_player(conn, set, player_id)?;
    let before = read_stats(conn, set.id, player_id)?;
    let mut after = before.clone();
    update(&mut after)?;
    let changes = before.changes_to(&after);
    if changes.is_empty() {
        return Ok(None);
    }
    apply_change(conn, set.id, player_id, &changes)?;
    Ok(Some(history::append(
        conn,
        set,
        kind,
        None,
        &[(player_id, changes)],
    )?))
}

fn apply_change(
    conn: &Connection,
    set_id: i64,
    player_id: i64,
    changes: &PlayerChange,
) -> Result<()> {
    let mut current = read_stats(conn, set_id, player_id)?;
    for count in &changes.counts {
        if current.count(&count.counter) != count.before {
            return Err(STALE.into());
        }
        if count.after == 0 {
            current.counts.remove(&count.counter);
            conn.execute(
                "DELETE FROM player_counts WHERE set_id = ? AND player_id = ? AND counter = ?",
                params![set_id, player_id, count.counter],
            )?;
        } else {
            current.counts.insert(count.counter.clone(), count.after);
            conn.execute(
                "INSERT INTO player_counts VALUES (?, ?, ?, ?)
                 ON CONFLICT (set_id, player_id, counter) DO UPDATE SET count = excluded.count",
                params![set_id, player_id, count.counter, count.after],
            )?;
        }
    }
    if let Some([before, after]) = changes.participation {
        if current.participation != before {
            return Err(STALE.into());
        }
        current.participation = after;
        conn.execute(
            "UPDATE player_sets SET participation = ? WHERE set_id = ? AND player_id = ?",
            params![after.as_str(), set_id, player_id],
        )?;
    }
    if !current.counts.is_empty() && current.participation != Participation::Played {
        return Err("A player with recorded counts must be marked played.".into());
    }
    Ok(())
}

fn correct(conn: &Connection, set: &Set, target: i64, player: i64, counter: &str) -> Result<i64> {
    let (source, change): (Option<i64>, Option<String>) = conn
        .query_row(
            "SELECT hp.player_id, hp.changes FROM entry_history h
         JOIN entry_history_players hp ON hp.entry_id = h.id
         WHERE h.id = ?1 AND h.set_id = ?2 AND h.kind IN ('action', 'correct') AND NOT h.undone
         AND NOT EXISTS (SELECT 1 FROM entry_history c WHERE c.related_id = h.id
                         AND c.kind = 'correct' AND NOT c.undone)
         ORDER BY hp.slot DESC LIMIT 1",
            params![target, set.id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?
        .ok_or("This entry is no longer effective. Refresh Match Review.")?;
    let (Some(source), Some(change)) = (source, change) else {
        return Err("The player credited by this entry was deleted.".into());
    };
    let change: PlayerChange = serde_json::from_str(&change)?;
    let from = &change
        .counts
        .iter()
        .find(|cell| cell.after > cell.before)
        .ok_or("This entry has no recorded action to correct.")?
        .counter;
    if source == player && from == counter {
        return Err("Choose a different player or outcome for the correction.".into());
    }
    ensure_set_player(conn, set, player)?;
    let source_before = read_stats(conn, set.id, source)?;
    let mut source_after = source_before.clone();
    source_after.move_out(from, 1)?;
    let mut changes = Vec::new();
    if source == player {
        source_after.move_in(counter, 1)?;
        changes.push((source, source_before.changes_to(&source_after)));
    } else {
        let destination = read_stats(conn, set.id, player)?;
        let mut destination_after = destination.clone();
        destination_after.move_in(counter, 1)?;
        changes.push((source, source_before.changes_to(&source_after)));
        changes.push((player, destination.changes_to(&destination_after)));
    }
    for (player_id, change) in &changes {
        apply_change(conn, set.id, *player_id, change)?;
    }
    history::append(conn, set, "correct", Some(target), &changes)
}

fn travel(conn: &Connection, set: &Set, target: i64, undo: bool) -> Result<i64> {
    let changed = conn.execute(
        "UPDATE entry_history AS h SET undone = ?1
         WHERE h.id = ?2 AND h.set_id = ?3 AND h.undone != ?1
         AND h.kind IN ('action', 'adjust_count', 'reclassify', 'correct', 'participation')
         AND NOT EXISTS (SELECT 1 FROM entry_history c WHERE c.related_id = h.id
                         AND c.kind = 'correct' AND NOT c.undone)
         AND (?1 OR h.kind != 'correct' OR EXISTS (
            SELECT 1 FROM entry_history parent WHERE parent.id = h.related_id AND NOT parent.undone
            AND NOT EXISTS (SELECT 1 FROM entry_history c WHERE c.related_id = parent.id
                            AND c.kind = 'correct' AND NOT c.undone)
         ))",
        params![undo, target, set.id],
    )?;
    if changed == 0 {
        return Err("This entry can no longer be undone or redone.".into());
    }
    let mut changes = history::changes(conn, target)?;
    for (player, change) in &mut changes {
        if undo {
            change.reverse();
        }
        apply_change(conn, set.id, *player, change)?;
    }
    history::append(
        conn,
        set,
        if undo { "undo" } else { "redo" },
        Some(target),
        &changes,
    )
}

fn read_recording(conn: &Connection, set_id: i64, include_available: bool) -> Result<Recording> {
    let notes = conn.query_row("SELECT notes FROM sets WHERE id = ?", [set_id], |r| {
        r.get(0)
    })?;
    let mut stmt = conn.prepare(
        "SELECT p.id, p.name, roster.jersey, roster.position, roster.available, ps.player_id IS NOT NULL
         FROM sets s JOIN match_roster roster ON roster.match_id = s.match_id
         JOIN players p ON p.id = roster.player_id
         LEFT JOIN player_sets ps ON ps.set_id = s.id AND ps.player_id = p.id
         WHERE s.id = ? AND (ps.player_id IS NOT NULL OR (? AND roster.available)) ORDER BY p.id",
    )?;
    let rows = stmt.query_map(params![set_id, include_available], |r| {
        Ok((
            r.get(0)?,
            r.get(1)?,
            r.get(2)?,
            r.get(3)?,
            r.get(4)?,
            r.get::<_, bool>(5)?,
        ))
    })?;
    let players = rows
        .map(|row| {
            let (id, name, jersey, position, available, recorded) = row?;
            Ok(SetPlayer {
                id,
                name,
                jersey,
                position,
                available,
                stats: if recorded {
                    read_stats(conn, set_id, id)?
                } else {
                    PlayerStats::default()
                },
            })
        })
        .collect::<Result<_>>()?;
    Ok(Recording { notes, players })
}

fn read_stats(conn: &Connection, set_id: i64, player_id: i64) -> Result<PlayerStats> {
    let (participation, notes): (String, String) = conn
        .query_row(
            "SELECT participation, notes FROM player_sets WHERE set_id = ? AND player_id = ?",
            params![set_id, player_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?
        .ok_or("This player is not on the set roster.")?;
    let participation = match participation.as_str() {
        "played" => Participation::Played,
        "dnp" => Participation::Dnp,
        _ => Participation::Unknown,
    };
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
