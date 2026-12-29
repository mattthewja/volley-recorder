use rusqlite::{params, OptionalExtension, Transaction};
use serde::Deserialize;

use super::{Result, Store};

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Outcome {
    Won,
    Lost,
    Tied,
}

impl Outcome {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Won => "won",
            Self::Lost => "lost",
            Self::Tied => "tied",
        }
    }
}

#[derive(Deserialize)]
pub struct MatchResultChange {
    match_id: i64,
    completed: bool,
    track_results: bool,
    tally: Option<[u32; 2]>,
    outcome: Option<Outcome>,
}

impl Store {
    pub fn change_match_result(&mut self, change: MatchResultChange) -> Result<()> {
        let [wins, losses] = score_columns(change.tally);
        let updated = self.0.execute(
            "UPDATE matches SET completed = ?1, track_results = ?2,
               wins_override = CASE WHEN ?2 THEN ?3 ELSE wins_override END,
               losses_override = CASE WHEN ?2 THEN ?4 ELSE losses_override END,
               outcome_override = CASE WHEN ?2 THEN ?5 ELSE outcome_override END
             WHERE id = ?6",
            params![
                change.completed,
                change.track_results,
                wins,
                losses,
                change.outcome.as_ref().map(Outcome::as_str),
                change.match_id
            ],
        )?;
        if updated == 0 {
            return Err("This match is no longer available.".into());
        }
        Ok(())
    }
}

pub fn save_set_result(
    tx: &Transaction<'_>,
    set_id: i64,
    score: Option<[u32; 2]>,
    outcome: Option<Outcome>,
) -> Result<()> {
    let tracking = tx
        .query_row(
            "SELECT m.track_results FROM sets s JOIN matches m ON s.match_id = m.id WHERE s.id = ?",
            [set_id],
            |row| row.get::<_, bool>(0),
        )
        .optional()?
        .ok_or("This set is no longer available.")?;
    if !tracking {
        return Err("Turn on score tracking for this match before entering a result.".into());
    }
    if matches!(outcome, Some(Outcome::Tied)) {
        return Err("Choose a winning side or leave the set result open.".into());
    }
    let [team, opponent] = score_columns(score);
    tx.execute(
        "UPDATE sets SET completed = 1, team_score = ?, opponent_score = ?, outcome_override = ? WHERE id = ?",
        params![team, opponent, outcome.as_ref().map(Outcome::as_str), set_id],
    )?;
    Ok(())
}

fn score_columns(score: Option<[u32; 2]>) -> [Option<u32>; 2] {
    score.map(|pair| pair.map(Some)).unwrap_or([None, None])
}
