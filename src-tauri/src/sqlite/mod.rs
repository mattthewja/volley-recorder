use std::{
    collections::{BTreeMap, BTreeSet},
    path::Path,
    time::Duration,
};

use rusqlite::{params, Connection, OptionalExtension, Transaction, TransactionBehavior};
use serde::{Deserialize, Serialize};

mod backups;
#[cfg(feature = "demo-data")]
pub(crate) mod demo;
mod history;
mod lineups;
mod preferences;
mod recordings;
mod results;
#[cfg(test)]
use crate::recording::{Edit, Participation, PlayerStats};
pub use backups::{BackupSummary, PreparedRestore};
pub use history::HistoryEntry;
pub use lineups::{LineupChange, SetLineup};
pub use preferences::{Preferences, RoleChange, TeamRoleChange};
mod year_options;
pub use recordings::{MatchReview, OpenSetRecording, ReportMatch, SaveResult};
pub use results::MatchResultChange;
pub use year_options::YearOptionChange;

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

pub struct Store(Connection, BTreeSet<i64>);

#[derive(Serialize)]
pub struct Season {
    id: i64,
    name: String,
    start_date: String,
}

#[derive(Serialize)]
pub struct Player {
    id: i64,
    name: String,
    notes: String,
    archived: bool,
    #[serde(flatten)]
    profile: PlayerProfile,
}

#[derive(Default, Deserialize, Serialize)]
pub struct PlayerProfile {
    first_name: String,
    middle_name: Option<String>,
    last_name: Option<String>,
    preferred_position: Option<String>,
}

const PREFERRED_POSITION_LIMIT: usize = 40;
const PREFERRED_POSITION_ERROR: &str = "Preferred position must be 40 characters or fewer.";

fn preferred_position_too_long(position: &str) -> bool {
    position.chars().count() > PREFERRED_POSITION_LIMIT
}

impl PlayerProfile {
    fn first_name(&self) -> Result<&str> {
        let first_name = self.first_name.trim();
        if first_name.is_empty() {
            return Err("Enter a first name.".into());
        }
        Ok(first_name)
    }
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
pub struct RosterDetails {
    jersey: Option<String>,
    position: Option<String>,
    team_role: Option<String>,
    year: Option<String>,
}

#[derive(Serialize)]
pub struct SeasonMembership {
    player_id: i64,
    season_id: i64,
    details: RosterDetails,
}

#[derive(Serialize)]
pub struct Match {
    id: i64,
    number: i64,
    season_id: i64,
    opponent: String,
    played_on: Option<String>,
    completed: bool,
    track_results: bool,
    tally_override: Option<[u32; 2]>,
    calculated_tally: Option<[u32; 2]>,
    outcome_override: Option<String>,
    outcome: Option<String>,
}

#[derive(Deserialize, PartialEq, Eq, Serialize)]
pub struct MatchRosterMember {
    player_id: i64,
    jersey: Option<String>,
    position: Option<String>,
    available: bool,
}

#[derive(Serialize)]
struct MatchRoster {
    match_id: i64,
    members: Vec<MatchRosterMember>,
}

#[derive(Deserialize)]
pub struct MatchRosterChange {
    match_id: i64,
    set_id: Option<i64>,
    before: Vec<MatchRosterMember>,
    members: Vec<MatchRosterMember>,
}

#[derive(Serialize)]
pub struct Set {
    pub id: i64,
    match_id: i64,
    number: i64,
    completed: bool,
    score: Option<[u32; 2]>,
    outcome_override: Option<String>,
    outcome: Option<String>,
}

fn set_summary(row: &rusqlite::Row<'_>) -> rusqlite::Result<Set> {
    Ok(Set {
        id: row.get(0)?,
        match_id: row.get(1)?,
        number: row.get(2)?,
        completed: row.get(3)?,
        score: row
            .get::<_, Option<u32>>(4)?
            .zip(row.get::<_, Option<u32>>(5)?)
            .map(|(a, b)| [a, b]),
        outcome_override: row.get(6)?,
        outcome: row.get(7)?,
    })
}

const SET_RESULT_COLUMNS: &str =
    "id, match_id, number, completed, team_score, opponent_score, outcome_override, outcome";

#[derive(Serialize)]
pub struct Overview {
    seasons: Vec<Season>,
    players: Vec<Player>,
    memberships: Vec<SeasonMembership>,
    matches: Vec<Match>,
    match_rosters: Vec<MatchRoster>,
    sets: Vec<Set>,
    shortcuts: BTreeMap<String, String>,
    preferences: Preferences,
    roles: Vec<preferences::Role>,
    team_roles: Vec<preferences::TeamRole>,
    year_options: Vec<year_options::YearOption>,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Setup {
    Season {
        name: String,
        start_date: String,
    },
    Player {
        season_id: Option<i64>,
        profile: PlayerProfile,
    },
    Match {
        season_id: i64,
        opponent: String,
        played_on: Option<String>,
        player_ids: Vec<i64>,
        track_results: Option<bool>,
    },
    Set {
        match_id: i64,
        number: Option<i64>,
    },
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RosterField {
    Jersey,
    Position,
    TeamRole,
    Year,
}

#[derive(Deserialize)]
pub struct RosterCopyRow {
    player_id: i64,
    source_id: i64,
    expected_source: RosterDetails,
    fields: Vec<RosterField>,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum DirectoryChange {
    Season {
        season_id: i64,
        name: String,
        start_date: String,
    },
    Player {
        player_id: i64,
        profile: PlayerProfile,
        notes: String,
        membership: Option<MembershipDetails>,
    },
    ArchivePlayer {
        player_id: i64,
        archived: bool,
    },
    Membership {
        player_id: i64,
        season_id: i64,
        details: RosterDetails,
    },
    AddMembership {
        player_id: i64,
        season_id: i64,
    },
    AddSeasonPlayers {
        season_id: i64,
        player_ids: Vec<i64>,
        #[serde(default)]
        imports: Vec<RosterCopyRow>,
    },
    ReorderRoster {
        season_id: i64,
        before: Vec<i64>,
        after: Vec<i64>,
    },
    CopyDetails {
        player_id: i64,
        season_id: i64,
        source_id: i64,
        expected_source: RosterDetails,
        expected_target: Option<RosterDetails>,
        fields: Vec<RosterField>,
    },
    CopyRoster {
        season_id: i64,
        rows: Vec<RosterCopyRow>,
    },
}

#[derive(Deserialize)]
pub struct MembershipDetails {
    season_id: i64,
    details: RosterDetails,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum RecordRemoval {
    Match {
        match_id: i64,
        expected_name: String,
    },
    Season {
        season_id: i64,
        expected_name: String,
    },
    Player {
        player_id: i64,
        expected_name: String,
    },
    Membership {
        season_id: i64,
        player_id: i64,
    },
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SetChange {
    Renumber {
        set_id: i64,
        number: i64,
    },
    Complete {
        set_id: i64,
        completed: bool,
    },
    Result {
        set_id: i64,
        score: Option<[u32; 2]>,
        outcome: Option<results::Outcome>,
    },
    Delete {
        set_id: i64,
        expected_number: i64,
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
        const MIGRATIONS: [&str; 16] = [
            include_str!("../../migrations/001_recorder.sql"),
            include_str!("../../migrations/002_set_workspace.sql"),
            include_str!("../../migrations/003_player_directory.sql"),
            include_str!("../../migrations/004_match_availability.sql"),
            include_str!("../../migrations/005_record_removal.sql"),
            include_str!("../../migrations/006_entry_history.sql"),
            include_str!("../../migrations/007_player_profiles.sql"),
            include_str!("../../migrations/008_results_and_preferences.sql"),
            include_str!("../../migrations/009_season_match_numbers.sql"),
            include_str!("../../migrations/010_set_lineups.sql"),
            include_str!("../../migrations/011_role_abbreviations_and_rotation.sql"),
            include_str!("../../migrations/012_lineup_swap_undo_and_role_colors.sql"),
            include_str!("../../migrations/013_remove_reclassification.sql"),
            include_str!("../../migrations/014_team_roles.sql"),
            include_str!("../../migrations/015_year_options.sql"),
            include_str!("../../migrations/016_season_roster_order.sql"),
        ];
        let version = usize::try_from(version)?;
        if version > MIGRATIONS.len() {
            return Err("This database was created by a newer Volley Recorder.".into());
        }
        for (index, migration) in MIGRATIONS.iter().enumerate().skip(version) {
            if index == 2
                && tx.query_row("SELECT EXISTS(SELECT 1 FROM seasons)", [], |row| {
                    row.get::<_, bool>(0)
                })?
            {
                return Err("This prototype database contains undated seasons. Close the app and reset the test database as described in the README, or use a different app-data directory.".into());
            }
            tx.execute_batch(migration)?;
            tx.pragma_update(None, "user_version", (index + 1) as i64)?;
        }
        tx.commit()?;
        Ok(Self(conn, BTreeSet::new()))
    }

    pub fn overview(&self) -> Result<Overview> {
        let conn = self.0.unchecked_transaction()?;
        let seasons = conn
            .prepare("SELECT id, name, start_date FROM seasons ORDER BY start_date DESC, id DESC")?
            .query_map([], |r| {
                Ok(Season {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    start_date: r.get(2)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let players = conn
            .prepare(
                "SELECT id, name, notes, archived, first_name, middle_name, last_name, preferred_position
                 FROM players ORDER BY name COLLATE NOCASE, id",
            )?
            .query_map([], |r| {
                Ok(Player {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    notes: r.get(2)?,
                    archived: r.get(3)?,
                    profile: PlayerProfile {
                        first_name: r.get(4)?,
                        middle_name: r.get(5)?,
                        last_name: r.get(6)?,
                        preferred_position: r.get(7)?,
                    },
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let memberships = conn
            .prepare(
                "SELECT member.player_id, member.season_id, member.jersey, member.position, member.team_role, member.year
                 FROM season_roster member LEFT JOIN season_roster_order ordering USING (season_id, player_id)
                 ORDER BY member.season_id, ordering.sort_index IS NULL, ordering.sort_index, member.player_id",
            )?
            .query_map([], |row| {
                Ok(SeasonMembership {
                    player_id: row.get(0)?,
                    season_id: row.get(1)?,
                    details: RosterDetails {
                        jersey: row.get(2)?,
                        position: row.get(3)?,
                        team_role: row.get(4)?,
                        year: row.get(5)?,
                    },
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let matches: Vec<Match> = conn
            .prepare("SELECT id, season_id, opponent, played_on, completed, track_results,
                             wins_override, losses_override, calculated_wins, calculated_losses, outcome_override, outcome, number
                      FROM match_results ORDER BY id DESC")?
            .query_map([], |r| {
                Ok(Match {
                    id: r.get(0)?,
                    number: r.get(12)?,
                    season_id: r.get(1)?,
                    opponent: r.get(2)?,
                    played_on: r.get(3)?,
                    completed: r.get(4)?,
                    track_results: r.get(5)?,
                    tally_override: r.get::<_, Option<u32>>(6)?.zip(r.get::<_, Option<u32>>(7)?).map(|(a,b)| [a,b]),
                    calculated_tally: r.get::<_, Option<u32>>(8)?.zip(r.get::<_, Option<u32>>(9)?).map(|(a,b)| [a,b]),
                    outcome_override: r.get(10)?,
                    outcome: r.get(11)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let match_rosters = matches
            .iter()
            .map(|row| {
                Ok(MatchRoster {
                    match_id: row.id,
                    members: match_roster(&conn, row.id)?,
                })
            })
            .collect::<Result<_>>()?;
        let sets = conn
            .prepare(&format!(
                "SELECT {SET_RESULT_COLUMNS} FROM set_results ORDER BY number"
            ))?
            .query_map([], set_summary)?
            .collect::<rusqlite::Result<_>>()?;
        let shortcuts = conn
            .prepare("SELECT counter, key FROM shortcuts")?
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<rusqlite::Result<_>>()?;
        let preferences = preferences::read(&conn)?;
        let roles = preferences::roles(&conn)?;
        let team_roles = preferences::team_roles(&conn)?;
        let year_options = year_options::year_options(&conn)?;
        conn.commit()?;
        Ok(Overview {
            seasons,
            players,
            memberships,
            matches,
            match_rosters,
            sets,
            shortcuts,
            preferences,
            roles,
            team_roles,
            year_options,
        })
    }

    pub fn setup(&mut self, input: Setup) -> Result<i64> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let id = match input {
            Setup::Season { name, start_date } => {
                check_date(&tx, &start_date)?;
                let id = next_directory_id(&tx, "season")?;
                tx.execute(
                    "INSERT INTO seasons(id, name, start_date) VALUES (?, ?, ?)",
                    params![id, name.trim(), start_date],
                )?;
                id
            }
            Setup::Player { season_id, profile } => {
                let preferred_position = clean_optional(&profile.preferred_position);
                if preferred_position.is_some_and(preferred_position_too_long) {
                    return Err(PREFERRED_POSITION_ERROR.into());
                }
                let id = next_directory_id(&tx, "player")?;
                tx.execute(
                    "INSERT INTO players(id, first_name, middle_name, last_name, preferred_position) VALUES (?, ?, ?, ?, ?)",
                    params![id, profile.first_name()?, clean_optional(&profile.middle_name),
                        clean_optional(&profile.last_name), preferred_position],
                )?;
                if let Some(season_id) = season_id {
                    tx.execute(
                        "INSERT INTO season_roster(season_id, player_id) VALUES (?, ?)",
                        params![season_id, id],
                    )?;
                }
                id
            }
            Setup::Match {
                season_id,
                opponent,
                played_on,
                player_ids,
                track_results,
            } => {
                if player_ids.is_empty() {
                    return Err("Select at least one player for the match roster.".into());
                }
                let id = next_directory_id(&tx, "match")?;
                let number: i64 = tx
                    .query_row(
                        "UPDATE seasons SET last_match_number = last_match_number + 1
                     WHERE id = ? RETURNING last_match_number",
                        [season_id],
                        |row| row.get(0),
                    )
                    .optional()?
                    .ok_or("This season is no longer available.")?;
                tx.execute(
                    "INSERT INTO matches(id, season_id, opponent, played_on, track_results, number) VALUES (?, ?, ?, ?, ?, ?)",
                    params![id, season_id, opponent.trim(), played_on, track_results.unwrap_or(true), number],
                )?;
                for player_id in player_ids.into_iter().collect::<BTreeSet<_>>() {
                    let added = tx.execute(
                        "INSERT INTO match_roster(match_id, player_id, jersey, position)
                         SELECT ?1, player_id, jersey, position FROM season_roster
                         JOIN players ON players.id = player_id
                         WHERE season_id = ?2 AND player_id = ?3 AND NOT archived",
                        params![id, season_id, player_id],
                    )?;
                    if added == 0 {
                        return Err("A selected player was archived or removed from the season roster. Refresh the roster and try again.".into());
                    }
                }
                add_set(&tx, id, None)?
            }
            Setup::Set { match_id, number } => add_set(&tx, match_id, number)?,
        };
        tx.commit()?;
        Ok(id)
    }

    pub fn remove_record(&mut self, removal: RecordRemoval) -> Result<()> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        match removal {
            RecordRemoval::Match {
                match_id,
                expected_name,
            } => {
                check_record_name(
                    &tx,
                    "SELECT opponent FROM matches WHERE id = ?",
                    match_id,
                    &expected_name,
                )?;
                delete_match(&tx, match_id)?;
            }
            RecordRemoval::Season {
                season_id,
                expected_name,
            } => {
                check_record_name(
                    &tx,
                    "SELECT name FROM seasons WHERE id = ?",
                    season_id,
                    &expected_name,
                )?;
                let matches = tx
                    .prepare("SELECT id FROM matches WHERE season_id = ?")?
                    .query_map([season_id], |row| row.get(0))?
                    .collect::<rusqlite::Result<Vec<_>>>()?;
                for match_id in matches {
                    delete_match(&tx, match_id)?;
                }
                tx.execute("DELETE FROM season_roster WHERE season_id = ?", [season_id])?;
                tx.execute("DELETE FROM seasons WHERE id = ?", [season_id])?;
            }
            RecordRemoval::Player {
                player_id,
                expected_name,
            } => {
                check_record_name(
                    &tx,
                    "SELECT name FROM players WHERE id = ?",
                    player_id,
                    &expected_name,
                )?;
                history::redact_player(&tx, player_id)?;
                tx.execute("DELETE FROM player_counts WHERE player_id = ?", [player_id])?;
                tx.execute("DELETE FROM player_sets WHERE player_id = ?", [player_id])?;
                tx.execute("DELETE FROM match_roster WHERE player_id = ?", [player_id])?;
                tx.execute("DELETE FROM season_roster WHERE player_id = ?", [player_id])?;
                tx.execute("DELETE FROM players WHERE id = ?", [player_id])?;
            }
            RecordRemoval::Membership {
                season_id,
                player_id,
            } => {
                if tx.execute(
                    "DELETE FROM season_roster WHERE season_id = ? AND player_id = ?",
                    params![season_id, player_id],
                )? == 0
                {
                    return Err("This player is no longer on the season roster.".into());
                }
            }
        }
        tx.commit()?;
        Ok(())
    }

    pub fn change_match_roster(&mut self, mut change: MatchRosterChange) -> Result<()> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let season_id = tx
            .query_row(
                "SELECT season_id FROM matches WHERE id = ?",
                [change.match_id],
                |row| row.get(0),
            )
            .optional()?
            .ok_or("This match is no longer available.")?;
        if let Some(set_id) = change.set_id {
            if find_set(&tx, set_id)?.match_id != change.match_id {
                return Err("The selected set does not belong to this match.".into());
            }
        }
        let current = match_roster(&tx, change.match_id)?;
        change.before.sort_by_key(|member| member.player_id);
        if current != change.before {
            return Err("The match roster changed. Reopen the editor and try again.".into());
        }

        let known: BTreeMap<_, _> = current
            .iter()
            .map(|member| (member.player_id, member.available))
            .collect();
        let mut seen = BTreeSet::new();
        for member in change.members {
            if !seen.insert(member.player_id) {
                return Err("A player appears more than once in the roster.".into());
            }
            if member.available && known.get(&member.player_id) != Some(&true) {
                ensure_player_selectable(&tx, member.player_id)?;
            }
            if !known.contains_key(&member.player_id) {
                if !member.available {
                    continue;
                }
                if roster_details(&tx, season_id, member.player_id)?.is_none() {
                    return Err("A selected player is no longer on the season roster. Reopen the editor and try again.".into());
                }
            }
            tx.execute(
                "INSERT INTO match_roster(match_id, player_id, jersey, position, available)
                 VALUES (?, ?, ?, ?, ?) ON CONFLICT(match_id, player_id) DO UPDATE SET
                    jersey = excluded.jersey, position = excluded.position, available = excluded.available",
                params![change.match_id, member.player_id, clean_optional(&member.jersey), clean_optional(&member.position), member.available],
            )?;
        }
        for omitted in known.keys().filter(|id| !seen.contains(id)) {
            tx.execute(
                "UPDATE match_roster SET available = 0 WHERE match_id = ? AND player_id = ?",
                params![change.match_id, omitted],
            )?;
        }
        if let Some(set_id) = change.set_id {
            assign_available_players(&tx, change.match_id, set_id)?;
        }
        lineups::clear_unavailable(&tx, change.match_id)?;
        tx.commit()?;
        Ok(())
    }

    pub fn change_directory(&mut self, change: DirectoryChange) -> Result<()> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        match change {
            DirectoryChange::Season {
                season_id,
                name,
                start_date,
            } => {
                check_date(&tx, &start_date)?;
                if tx.execute(
                    "UPDATE seasons SET name = ?, start_date = ? WHERE id = ?",
                    params![name.trim(), start_date, season_id],
                )? == 0
                {
                    return Err("This season is no longer available.".into());
                }
            }
            DirectoryChange::Player {
                player_id,
                profile,
                notes,
                membership,
            } => {
                let preferred_position = clean_optional(&profile.preferred_position);
                if preferred_position.is_some_and(preferred_position_too_long) {
                    let unchanged = tx.query_row(
                        "SELECT EXISTS(SELECT 1 FROM players WHERE id = ? AND trim(preferred_position) = ?)",
                        params![player_id, preferred_position],
                        |row| row.get::<_, bool>(0),
                    )?;
                    if !unchanged {
                        return Err(PREFERRED_POSITION_ERROR.into());
                    }
                }
                if tx.execute(
                    "UPDATE players SET first_name = ?, middle_name = ?, last_name = ?,
                     preferred_position = ?, notes = ? WHERE id = ?",
                    params![
                        profile.first_name()?,
                        clean_optional(&profile.middle_name),
                        clean_optional(&profile.last_name),
                        preferred_position,
                        notes,
                        player_id
                    ],
                )? == 0
                {
                    return Err("This player is no longer available.".into());
                }
                if let Some(membership) = membership {
                    update_roster_details(
                        &tx,
                        membership.season_id,
                        player_id,
                        &membership.details,
                    )?;
                }
            }
            DirectoryChange::ArchivePlayer {
                player_id,
                archived,
            } => {
                if tx.execute(
                    "UPDATE players SET archived = ? WHERE id = ?",
                    params![archived, player_id],
                )? == 0
                {
                    return Err("This player is no longer available.".into());
                }
            }
            DirectoryChange::AddMembership {
                player_id,
                season_id,
            } => {
                ensure_player_selectable(&tx, player_id)?;
                tx.execute(
                    "INSERT INTO season_roster(season_id, player_id) VALUES (?, ?)",
                    params![season_id, player_id],
                )?;
            }
            DirectoryChange::AddSeasonPlayers {
                season_id,
                player_ids,
                imports,
            } => {
                let mut sources = BTreeMap::new();
                for row in imports {
                    if sources.insert(row.player_id, row).is_some() {
                        return Err("Choose only one source season per player.".into());
                    }
                }
                for player_id in player_ids {
                    if let Some(row) = sources.remove(&player_id) {
                        copy_roster_row(&tx, season_id, row, None, true)?;
                        continue;
                    }
                    ensure_player_selectable(&tx, player_id)?;
                    tx.execute(
                        "INSERT INTO season_roster(season_id, player_id) VALUES (?, ?)
                         ON CONFLICT(season_id, player_id) DO NOTHING",
                        params![season_id, player_id],
                    )?;
                }
                if !sources.is_empty() {
                    return Err(
                        "Select each player whose season details you want to import.".into(),
                    );
                }
            }
            DirectoryChange::Membership {
                player_id,
                season_id,
                details,
            } => {
                update_roster_details(&tx, season_id, player_id, &details)?;
            }
            DirectoryChange::ReorderRoster {
                season_id,
                before,
                after,
            } => {
                let current = tx
                    .prepare(
                        "SELECT member.player_id FROM season_roster member
                     LEFT JOIN season_roster_order ordering USING (season_id, player_id)
                     WHERE member.season_id = ?
                     ORDER BY ordering.sort_index IS NULL, ordering.sort_index, member.player_id",
                    )?
                    .query_map([season_id], |row| row.get::<_, i64>(0))?
                    .collect::<rusqlite::Result<Vec<_>>>()?;
                if current != before {
                    return Err(
                        "The season roster changed. Review the updated order and try again.".into(),
                    );
                }
                if current.len() != after.len()
                    || current.iter().collect::<BTreeSet<_>>()
                        != after.iter().collect::<BTreeSet<_>>()
                {
                    return Err(
                        "The new order must include each season player exactly once.".into(),
                    );
                }
                tx.execute(
                    "DELETE FROM season_roster_order WHERE season_id = ?",
                    [season_id],
                )?;
                let mut insert = tx.prepare(
                    "INSERT INTO season_roster_order (season_id, player_id, sort_index) VALUES (?, ?, ?)"
                )?;
                for (index, player_id) in (0_i64..).zip(after) {
                    insert.execute(params![season_id, player_id, index])?;
                }
            }
            DirectoryChange::CopyDetails {
                player_id,
                season_id,
                source_id,
                expected_source,
                expected_target,
                fields,
            } => {
                let row = RosterCopyRow {
                    player_id,
                    source_id,
                    expected_source,
                    fields,
                };
                copy_roster_row(&tx, season_id, row, expected_target, false)?;
            }
            DirectoryChange::CopyRoster { season_id, rows } => {
                for row in rows {
                    // Bulk setup never replaces an existing target membership.
                    copy_roster_row(&tx, season_id, row, None, false)?;
                }
            }
        }
        tx.commit()?;
        Ok(())
    }

    pub fn select_set(&mut self, match_id: i64, set_id: Option<i64>) -> Result<Option<Set>> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let set = match set_id {
            Some(id) => Some(tx.query_row(
                &format!("SELECT {SET_RESULT_COLUMNS} FROM set_results WHERE id = ?1 AND match_id = ?2"),
                params![id, match_id], set_summary,
            ).optional()?.ok_or("This set is no longer available in this match.")?),
            None => tx.query_row(
                &format!("SELECT {SET_RESULT_COLUMNS} FROM set_results WHERE match_id = ?1
                 ORDER BY (id IS (SELECT set_id FROM last_opened_sets WHERE match_id = ?1)) DESC, number
                 LIMIT 1"), [match_id], set_summary,
            ).optional()?,
        };
        if let Some(set) = &set {
            remember_set(&tx, match_id, set.id)?;
        }
        tx.commit()?;
        Ok(set)
    }

    pub fn change_set(&mut self, change: SetChange) -> Result<()> {
        let tx = self
            .0
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        match change {
            SetChange::Renumber { set_id, number } => {
                let set = find_set(&tx, set_id)?;
                if set.number != number {
                    check_set_number(&tx, set.match_id, number)?;
                    tx.execute(
                        "UPDATE sets SET number = ? WHERE id = ?",
                        params![number, set_id],
                    )?;
                    tx.execute(
                        "INSERT INTO entry_history(match_id, set_id, kind, set_number, new_number)
                         VALUES (?, ?, 'set_renumbered', ?, ?)",
                        params![set.match_id, set_id, set.number, number],
                    )?;
                }
            }
            SetChange::Complete { set_id, completed } => {
                find_set(&tx, set_id)?;
                tx.execute(
                    "UPDATE sets SET completed = ? WHERE id = ?",
                    params![completed, set_id],
                )?;
            }
            SetChange::Result {
                set_id,
                score,
                outcome,
            } => {
                results::save_set_result(&tx, set_id, score, outcome)?;
            }
            SetChange::Delete {
                set_id,
                expected_number,
            } => {
                let set = find_set(&tx, set_id)?;
                if set.number != expected_number {
                    return Err(
                        "The set number changed. Reopen the match before deleting it.".into(),
                    );
                }
                let last_opened = tx
                    .query_row(
                        "SELECT set_id FROM last_opened_sets WHERE match_id = ?",
                        [set.match_id],
                        |r| r.get(0),
                    )
                    .optional()?;
                tx.execute("DELETE FROM player_counts WHERE set_id = ?", [set_id])?;
                tx.execute("DELETE FROM player_sets WHERE set_id = ?", [set_id])?;
                tx.execute("DELETE FROM sets WHERE id = ?", [set_id])?;
                tx.execute(
                    "INSERT INTO entry_history(match_id, kind, set_number) VALUES (?, 'set_deleted', ?)",
                    params![set.match_id, set.number],
                )?;
                if last_opened == Some(set_id) {
                    let fallback = tx.query_row(
                        "SELECT coalesce(
                            (SELECT id FROM sets WHERE match_id = ?1 AND number > ?2 ORDER BY number LIMIT 1),
                            (SELECT id FROM sets WHERE match_id = ?1 AND number < ?2 ORDER BY number DESC LIMIT 1)
                         )", params![set.match_id, set.number], |r| r.get::<_, Option<i64>>(0),
                    )?;
                    if let Some(id) = fallback {
                        remember_set(&tx, set.match_id, id)?;
                    }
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

    fn first_name_only(name: &str) -> PlayerProfile {
        PlayerProfile {
            first_name: name.into(),
            ..PlayerProfile::default()
        }
    }

    fn sample_set(store: &mut Store) -> (i64, i64) {
        let season_id = store
            .setup(Setup::Season {
                name: "Test season".into(),
                start_date: "2026-09-01".into(),
            })
            .unwrap();
        let player_id = store
            .setup(Setup::Player {
                season_id: Some(season_id),
                profile: first_name_only("Sample player"),
            })
            .unwrap();
        let set_id = store
            .setup(Setup::Match {
                season_id,
                opponent: "Sample opponent".into(),
                played_on: None,
                player_ids: vec![player_id],
                track_results: None,
            })
            .unwrap();
        (set_id, player_id)
    }

    fn action(store: &mut Store, set_id: i64, player_id: i64, counter: &str) -> i64 {
        store
            .edit(
                set_id,
                Edit::Action {
                    player_id,
                    counter: counter.into(),
                },
            )
            .unwrap()
            .entry_id
            .unwrap()
    }

    fn notes(store: &mut Store, set_id: i64, player_id: Option<i64>, after: &str) {
        store
            .edit(
                set_id,
                Edit::Notes {
                    player_id,
                    before: String::new(),
                    after: after.into(),
                },
            )
            .unwrap();
    }

    #[test]
    fn splits_legacy_team_roles_without_reassigning_players_to_a_squad() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("volley.sqlite3");
        let mut store = Store::open(&path).unwrap();
        let (set_id, _) = sample_set(&mut store);
        let season_id = store.overview().unwrap().seasons[0].id;
        let mut players = Vec::new();
        for (name, team_role, position) in [
            ("Alex", "Setter", "Setter"),
            ("Ben", "Back-row specialist", "Back-row specialist"),
            ("Casey", "Captain", "Libero"),
            ("Devon", " a TEAM sub ", "Outside hitter"),
        ] {
            let player_id = store
                .setup(Setup::Player {
                    season_id: Some(season_id),
                    profile: first_name_only(name),
                })
                .unwrap();
            store
                .change_directory(DirectoryChange::Membership {
                    player_id,
                    season_id,
                    details: RosterDetails {
                        position: Some(position.into()),
                        team_role: Some(team_role.into()),
                        ..RosterDetails::default()
                    },
                })
                .unwrap();
            players.push(player_id);
        }
        store.0.execute_batch(
            "DROP TABLE season_roster_order;
             DROP TABLE year_options;
             DROP TABLE team_roles;
             INSERT INTO roles (name) VALUES ('Captain'), ('Starter'), ('Bench'), ('Back-row specialist');
             PRAGMA user_version = 13;",
        ).unwrap();
        drop(store);

        let reopened = Store::open(&path).unwrap();
        for (&id, expected) in players
            .iter()
            .zip([None, None, Some("Captain"), Some("A team sub")])
        {
            let details = roster_details(&reopened.0, season_id, id).unwrap().unwrap();
            assert_eq!(details.team_role.as_deref(), expected);
            assert!(details.position.is_some());
        }
        let overview = reopened.overview().unwrap();
        let names: Vec<_> = overview
            .team_roles
            .iter()
            .map(|role| role.name.as_str())
            .collect();
        assert_eq!(
            names,
            [
                "A team starter",
                "A team sub",
                "B team starter",
                "B team sub",
                "Captain"
            ]
        );
        let positions = preferences::roles(&reopened.0).unwrap();
        assert!(positions
            .iter()
            .any(|role| role.name == "Back-row specialist"));
        assert!(positions
            .iter()
            .all(|role| !["Captain", "Starter", "Bench"].contains(&role.name.as_str())));
        assert_eq!(reopened.recording(set_id).unwrap().players.len(), 1);
    }

    #[test]
    fn team_roles_are_edited_independently_of_positions_and_removal_keeps_assignments() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (_, player_id) = sample_set(&mut store);
        let season_id = store.overview().unwrap().seasons[0].id;
        store
            .change_team_role(TeamRoleChange::Add {
                name: " Setter ".into(),
            })
            .unwrap();
        assert!(store
            .change_team_role(TeamRoleChange::Add {
                name: "setter".into()
            })
            .is_err());
        store
            .change_directory(DirectoryChange::Membership {
                player_id,
                season_id,
                details: RosterDetails {
                    position: Some("Setter".into()),
                    team_role: Some("Setter".into()),
                    ..RosterDetails::default()
                },
            })
            .unwrap();
        let id = preferences::team_roles(&store.0)
            .unwrap()
            .into_iter()
            .find(|role| role.name == "Setter")
            .unwrap()
            .id;
        store
            .change_team_role(TeamRoleChange::Rename {
                id,
                name: "Match captain".into(),
            })
            .unwrap();
        store
            .change_team_role(TeamRoleChange::Delete { id })
            .unwrap();
        let details = roster_details(&store.0, season_id, player_id)
            .unwrap()
            .unwrap();
        assert_eq!(details.team_role.as_deref(), Some("Match captain"));
        assert_eq!(details.position.as_deref(), Some("Setter"));
        assert!(preferences::roles(&store.0)
            .unwrap()
            .iter()
            .any(|role| role.name == "Setter"));
        assert!(preferences::team_roles(&store.0)
            .unwrap()
            .iter()
            .all(|role| role.id != id));
    }

    #[test]
    fn restores_recordings_from_the_confirmed_snapshot_and_keeps_local_settings() {
        let folder = tempfile::tempdir().unwrap();
        let active = folder.path().join("active.sqlite3");
        let backup = folder.path().join("backup.sqlite3");
        let mut store = Store::open(&active).unwrap();
        store.0.pragma_update(None, "journal_mode", "WAL").unwrap();
        let (set, player) = sample_set(&mut store);
        let match_id = find_set(&store.0, set).unwrap().match_id;
        let entry_id = action(&mut store, set, player, "is_k");
        store
            .edit(
                set,
                Edit::Correct {
                    entry_id,
                    player_id: player,
                    counter: "ace".into(),
                },
            )
            .unwrap();
        store
            .0
            .execute(
                "UPDATE sets SET team_score = 25, opponent_score = 20, completed = 1 WHERE id = ?",
                [set],
            )
            .unwrap();
        store
            .save_preferences(
                serde_json::from_value(serde_json::json!({
                    "theme": "dark", "interface_size": "large", "animations": false, "sounds": true
                }))
                .unwrap(),
            )
            .unwrap();
        store
            .save_shortcuts(BTreeMap::from([("ace".into(), "8".into())]))
            .unwrap();
        let mut expected = serde_json::to_value(store.overview().unwrap()).unwrap();
        let review = serde_json::to_value(store.review_match(match_id).unwrap()).unwrap();
        store.save_backup(&backup).unwrap();
        let mut other = Store::open(&backup).unwrap();
        for table in ["preferences", "shortcuts"] {
            assert!(!other
                .0
                .prepare(&format!("SELECT 1 FROM {table}"))
                .unwrap()
                .exists([])
                .unwrap());
        }
        assert!(store.save_backup(&backup).is_err());
        assert!(store.save_backup(&active).is_err());

        // Older test backups may include settings; ignore those rows on restore.
        other
            .save_preferences(store.overview().unwrap().preferences)
            .unwrap();
        other
            .save_shortcuts(BTreeMap::from([("ace".into(), "8".into())]))
            .unwrap();
        action(&mut store, set, player, "is_k");
        store.save_preferences(Preferences::default()).unwrap();
        store
            .save_shortcuts(BTreeMap::from([("ace".into(), "9".into())]))
            .unwrap();
        let before_restore = serde_json::to_value(store.overview().unwrap()).unwrap();
        expected["preferences"] = before_restore["preferences"].clone();
        expected["shortcuts"] = before_restore["shortcuts"].clone();
        let (cancelled, _) = Store::prepare_restore(&backup).unwrap();
        drop(cancelled);
        assert_eq!(
            serde_json::to_value(store.overview().unwrap()).unwrap(),
            before_restore
        );
        let (mut staged, summary) = Store::prepare_restore(&backup).unwrap();
        assert_eq!(serde_json::to_value(summary).unwrap()["matches"], 1);

        // The confirmed snapshot does not follow changes to the original file.
        action(&mut other, set, player, "is_k");
        drop(other);
        assert_eq!(
            serde_json::to_value(store.restore_backup(&mut staged).unwrap()).unwrap(),
            expected
        );
        drop(store);
        let reopened = Store::open(&active).unwrap();
        assert_eq!(
            serde_json::to_value(reopened.overview().unwrap()).unwrap(),
            expected
        );
        assert_eq!(
            serde_json::to_value(reopened.review_match(match_id).unwrap()).unwrap(),
            review
        );
    }

    #[test]
    fn rejects_corrupt_and_incompatible_backups_and_keeps_data_if_restore_is_busy() {
        let folder = tempfile::tempdir().unwrap();
        let active = folder.path().join("active.sqlite3");
        let mut store = Store::open(&active).unwrap();
        let (set, player) = sample_set(&mut store);
        let backup = folder.path().join("backup.sqlite3");
        let corrupt = folder.path().join("corrupt.sqlite3");
        let incompatible = folder.path().join("incompatible.sqlite3");
        std::fs::write(&corrupt, "not a SQLite database").unwrap();
        store.save_backup(&incompatible).unwrap();
        Connection::open(&incompatible)
            .unwrap()
            .execute("CREATE TABLE unrelated (name TEXT)", [])
            .unwrap();
        assert!(Store::prepare_restore(&corrupt).is_err());
        assert!(Store::prepare_restore(&incompatible).is_err());

        store.save_backup(&backup).unwrap();
        let (mut staged, _) = Store::prepare_restore(&backup).unwrap();
        action(&mut store, set, player, "ace");
        store.0.busy_timeout(Duration::ZERO).unwrap();
        let mut blocking = Connection::open(&active).unwrap();
        let lock = blocking
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .unwrap();
        assert!(store.restore_backup(&mut staged).is_err());
        drop(lock);
        assert_eq!(
            store.recording(set).unwrap().players[0].stats.count("ace"),
            1
        );
        store.restore_backup(&mut staged).unwrap();
        assert_eq!(
            store.recording(set).unwrap().players[0].stats.count("ace"),
            0
        );
    }

    #[test]
    fn limits_new_preferred_positions_and_preserves_existing_long_labels() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let at_limit = "é".repeat(40);
        let too_long = "é".repeat(41);
        let create = |position: &str| Setup::Player {
            season_id: None,
            profile: PlayerProfile {
                preferred_position: Some(position.into()),
                ..first_name_only("Alex")
            },
        };
        assert_eq!(
            store.setup(create(&too_long)).unwrap_err().to_string(),
            PREFERRED_POSITION_ERROR
        );
        let player_id = store.setup(create(&at_limit)).unwrap();
        let change = |position: &str| DirectoryChange::Player {
            player_id,
            profile: PlayerProfile {
                preferred_position: Some(position.into()),
                ..first_name_only("Alex")
            },
            notes: "Updated note".into(),
            membership: None,
        };
        assert!(store.change_directory(change(&too_long)).is_err());
        let setter_id = store
            .0
            .query_row("SELECT id FROM roles WHERE name = 'Setter'", [], |row| {
                row.get(0)
            })
            .unwrap();
        store.change_directory(change("Setter")).unwrap();
        assert!(store
            .change_role(RoleChange::Rename {
                id: setter_id,
                name: too_long.clone(),
                short_name: None,
                color: None,
            })
            .is_err());
        store
            .0
            .execute(
                "UPDATE players SET preferred_position = ? WHERE id = ?",
                params![too_long, player_id],
            )
            .unwrap();
        store.change_directory(change(&too_long)).unwrap();
        let overview = store.overview().unwrap();
        assert_eq!(overview.players[0].notes, "Updated note");
        assert_eq!(
            overview.players[0].profile.preferred_position.as_deref(),
            Some(too_long.as_str())
        );
    }

    #[test]
    fn saves_profile_and_season_details_together_without_rewriting_match_roster() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (set_id, player_id) = sample_set(&mut store);
        let season_id = store.overview().unwrap().seasons[0].id;
        let edit = |season_id| DirectoryChange::Player {
            player_id,
            profile: PlayerProfile {
                first_name: "  Alex ".into(),
                middle_name: Some(" River ".into()),
                last_name: Some("  Lee  ".into()),
                preferred_position: Some(" Setter ".into()),
            },
            notes: "Profile note".into(),
            membership: Some(MembershipDetails {
                season_id,
                details: RosterDetails {
                    jersey: Some("12".into()),
                    position: Some("Libero".into()),
                    ..RosterDetails::default()
                },
            }),
        };
        assert!(store.change_directory(edit(season_id + 1)).is_err());
        assert_eq!(store.overview().unwrap().players[0].name, "Sample player");
        store.change_directory(edit(season_id)).unwrap();
        let overview = store.overview().unwrap();
        assert_eq!(overview.players[0].name, "Alex River Lee");
        assert_eq!(
            overview.players[0].profile.middle_name.as_deref(),
            Some("River")
        );
        assert_eq!(
            overview.players[0].profile.last_name.as_deref(),
            Some("Lee")
        );
        assert_eq!(
            overview.players[0].profile.preferred_position.as_deref(),
            Some("Setter")
        );
        assert_eq!(overview.players[0].notes, "Profile note");
        assert_eq!(
            overview.memberships[0].details.jersey.as_deref(),
            Some("12")
        );
        assert_eq!(
            overview.memberships[0].details.position.as_deref(),
            Some("Libero")
        );
        let recording = store.recording(set_id).unwrap();
        assert_eq!(recording.players[0].name, "Alex River Lee");
        assert!(recording.players[0].jersey.is_none());
        assert!(recording.players[0].position.is_none());
        store
            .change_directory(DirectoryChange::Player {
                player_id,
                profile: PlayerProfile {
                    middle_name: Some("   ".into()),
                    ..first_name_only("Alex")
                },
                notes: "Profile note".into(),
                membership: None,
            })
            .unwrap();
        let overview = store.overview().unwrap();
        assert_eq!(overview.players[0].name, "Alex");
        assert!(overview.players[0].profile.middle_name.is_none());
        assert!(overview.players[0].profile.preferred_position.is_none());
        assert_eq!(
            overview.memberships[0].details.position.as_deref(),
            Some("Libero")
        );
    }

    #[test]
    fn commits_ordered_edits_and_reopens_the_same_database() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("volley.sqlite3");
        let mut store = Store::open(&path).unwrap();
        let (set_id, player_id) = sample_set(&mut store);
        for _ in 0..30 {
            action(&mut store, set_id, player_id, "is_k");
        }
        let adjusted = store
            .edit(
                set_id,
                Edit::AdjustCount {
                    player_id,
                    counter: "is_k".into(),
                    before: 30,
                    after: 28,
                },
            )
            .unwrap();
        assert_eq!(adjusted.recording.players[0].stats.count("is_k"), 28);
        store
            .edit(
                set_id,
                Edit::Undo {
                    entry_id: adjusted.entry_id.unwrap(),
                },
            )
            .unwrap();
        notes(&mut store, set_id, None, "Paused after a run");
        drop(store);
        let store = Store::open(&path).unwrap();
        let match_id = find_set(&store.0, set_id).unwrap().match_id;
        let review = store.review_match(match_id).unwrap();
        let reopened = &review.sets[0].recording;
        assert_eq!(reopened.notes, "Paused after a run");
        assert_eq!(
            reopened.players[0].stats.counts,
            BTreeMap::from([("is_k".into(), 30)])
        );
        assert_eq!(
            reopened.players[0].stats.participation,
            Participation::Played
        );
        assert_eq!(review.history[0].kind, "undo");
        assert_eq!(
            review
                .history
                .iter()
                .filter(|row| row.kind == "action")
                .count(),
            30
        );
    }

    #[test]
    fn reports_keep_zero_count_observations_and_filter_by_selected_seasons() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (first_set, first) = sample_set(&mut store);
        let first_season = store.overview().unwrap().seasons[0].id;
        let (second_set, second) = sample_set(&mut store);
        let first_match = find_set(&store.0, first_set).unwrap().match_id;
        let second_match = find_set(&store.0, second_set).unwrap().match_id;
        action(&mut store, first_set, first, "ace");
        action(&mut store, first_set, first, "is_k");
        let another_set = store
            .setup(Setup::Set {
                match_id: first_match,
                number: None,
            })
            .unwrap();
        store.select_set(first_match, Some(another_set)).unwrap();
        let selected = store
            .player_report(Some(vec![first_season, first_season]))
            .unwrap();
        assert_eq!(selected.len(), 1);
        assert_eq!(selected[0].id, first_match);
        let rows = &selected[0].observations;
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].player_id, first);
        assert_eq!(rows[0].counts.len(), 2);
        assert_eq!(rows[1].participation, "unknown");
        assert!(rows[1].counts.is_empty());
        let all = store.player_report(None).unwrap();
        assert_eq!(all.len(), 2);
        assert_eq!(all[1].id, second_match);
        assert_eq!(all[1].observations[0].player_id, second);
        assert!(store.player_report(Some(vec![])).unwrap().is_empty());
        assert_eq!(
            store.select_set(first_match, None).unwrap().unwrap().id,
            another_set
        );
    }

    #[test]
    fn calculates_results_only_for_decided_sets_and_respects_overrides_and_opt_out() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (first, player) = sample_set(&mut store);
        let match_id = find_set(&store.0, first).unwrap().match_id;
        let second = store
            .setup(Setup::Set {
                match_id,
                number: None,
            })
            .unwrap();
        action(&mut store, first, player, "ace");
        store
            .change_set(SetChange::Result {
                set_id: first,
                score: Some([25, 21]),
                outcome: None,
            })
            .unwrap();
        store
            .change_set(SetChange::Complete {
                set_id: second,
                completed: true,
            })
            .unwrap();
        let update = |store: &mut Store, track_results, tally, outcome| {
            store.change_match_result(serde_json::from_value(serde_json::json!({
                "match_id": match_id, "completed": true, "track_results": track_results, "tally": tally, "outcome": outcome
            })).unwrap()).unwrap()
        };
        update(&mut store, true, None::<[u32; 2]>, None::<&str>);
        assert!(store.overview().unwrap().matches[0].outcome.is_none());
        store
            .change_set(SetChange::Result {
                set_id: second,
                score: None,
                outcome: Some(results::Outcome::Lost),
            })
            .unwrap();
        let overview = store.overview().unwrap();
        assert_eq!(overview.matches[0].outcome.as_deref(), Some("tied"));
        assert_eq!(overview.matches[0].calculated_tally, Some([1, 1]));
        update(&mut store, true, Some([0, 2]), None);
        assert_eq!(
            store.overview().unwrap().matches[0].outcome.as_deref(),
            Some("lost")
        );
        update(&mut store, true, Some([0, 2]), Some("won"));
        let report = store.player_report(None).unwrap();
        assert_eq!(report[0].outcome.as_deref(), Some("won"));
        assert_eq!(report[0].sets[0].outcome.as_deref(), Some("won"));
        assert_eq!(report[0].sets[1].outcome.as_deref(), Some("lost"));
        update(&mut store, false, None, None);
        let report = store.player_report(None).unwrap();
        assert!(report[0].outcome.is_none());
        assert!(report[0].sets.iter().all(|row| row.outcome.is_none()));
        assert_eq!(find_set(&store.0, first).unwrap().score, Some([25, 21]));
        assert_eq!(
            store.recording(first).unwrap().players[0]
                .stats
                .count("ace"),
            1
        );
    }

    #[test]
    fn match_numbers_restart_in_each_season_without_reusing_deleted_numbers() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (first_set, player) = sample_set(&mut store);
        let first = find_set(&store.0, first_set).unwrap().match_id;
        let season = store.overview().unwrap().matches[0].season_id;
        let (other_set, _) = sample_set(&mut store);
        let other = find_set(&store.0, other_set).unwrap().match_id;
        let create = |store: &mut Store, name: &str| {
            let set = store
                .setup(Setup::Match {
                    season_id: season,
                    opponent: name.into(),
                    played_on: None,
                    player_ids: vec![player],
                    track_results: None,
                })
                .unwrap();
            find_set(&store.0, set).unwrap().match_id
        };
        let second = create(&mut store, "Visitors B");
        store
            .remove_record(RecordRemoval::Match {
                match_id: second,
                expected_name: "Visitors B".into(),
            })
            .unwrap();
        let third = create(&mut store, "Visitors C");
        let overview = store.overview().unwrap();
        let number = |id| {
            overview
                .matches
                .iter()
                .find(|record| record.id == id)
                .unwrap()
                .number
        };
        assert_eq!(number(first), 1);
        assert_eq!(number(other), 1);
        assert_eq!(number(third), 3);
    }

    #[test]
    fn role_renames_preserve_match_snapshots_and_preferences_survive_restart() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("preferences.sqlite3");
        let mut store = Store::open(&path).unwrap();
        let (first, player) = sample_set(&mut store);
        let season = store.overview().unwrap().seasons[0].id;
        let role = store
            .0
            .query_row("SELECT id FROM roles WHERE name = 'Setter'", [], |row| {
                row.get(0)
            })
            .unwrap();
        store
            .change_directory(DirectoryChange::Player {
                player_id: player,
                profile: PlayerProfile {
                    preferred_position: Some("Setter".into()),
                    ..first_name_only("Alex")
                },
                notes: String::new(),
                membership: Some(MembershipDetails {
                    season_id: season,
                    details: RosterDetails {
                        position: Some("Setter".into()),
                        ..RosterDetails::default()
                    },
                }),
            })
            .unwrap();
        let second = store
            .setup(Setup::Match {
                season_id: season,
                opponent: "Visitors".into(),
                played_on: None,
                player_ids: vec![player],
                track_results: Some(false),
            })
            .unwrap();
        store
            .change_role(RoleChange::Rename {
                id: role,
                name: "Lead setter".into(),
                short_name: Some("S".into()),
                color: None,
            })
            .unwrap();
        assert_eq!(
            store.overview().unwrap().players[0]
                .profile
                .preferred_position
                .as_deref(),
            Some("Lead setter")
        );
        assert_eq!(
            store.overview().unwrap().memberships[0]
                .details
                .position
                .as_deref(),
            Some("Lead setter")
        );
        assert!(store.recording(first).unwrap().players[0]
            .position
            .is_none());
        assert_eq!(
            store.recording(second).unwrap().players[0]
                .position
                .as_deref(),
            Some("Setter")
        );
        store.change_role(RoleChange::Delete { id: role }).unwrap();
        assert_eq!(
            store.overview().unwrap().memberships[0]
                .details
                .position
                .as_deref(),
            Some("Lead setter")
        );
        store
            .save_preferences(
                serde_json::from_value(serde_json::json!({
                    "theme": "dark", "interface_size": "large", "animations": false, "sounds": true
                }))
                .unwrap(),
            )
            .unwrap();
        drop(store);
        let overview = Store::open(&path).unwrap().overview().unwrap();
        let preferences = serde_json::to_value(overview.preferences).unwrap();
        assert_eq!(preferences["theme"], "dark");
        assert_eq!(preferences["interface_size"], "large");
        assert_eq!(preferences["animations"], false);
        assert_eq!(preferences["sounds"], true);
    }

    #[test]
    fn roles_have_default_abbreviations_and_colors_and_reject_invalid_edits() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        const SHORT_NAME: &str = "SELECT short_name FROM roles WHERE name = ?";
        for (name, short_name, color) in [
            ("Setter", "S", "#2563eb"),
            ("Outside hitter", "OH", "#ea580c"),
            ("Opposite hitter", "OPP", "#7c3aed"),
            ("Middle blocker", "MB", "#16a34a"),
            ("Libero", "L", "#dc2626"),
        ] {
            let stored: (String, String) = store
                .0
                .query_row(
                    "SELECT short_name, color FROM roles WHERE name = ?",
                    [name],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .unwrap();
            assert_eq!(stored, (short_name.into(), color.into()));
        }

        let error = store
            .change_role(RoleChange::Add {
                name: " setter ".into(),
                short_name: Some(" oh ".into()),
                color: None,
            })
            .unwrap_err()
            .to_string();
        assert!(error.contains("role name “setter”"));
        assert!(error.contains("short name “oh”"));
        store
            .change_role(RoleChange::Add {
                name: "Defensive utility".into(),
                short_name: Some(" DU ".into()),
                color: Some("#12Ab9F".into()),
            })
            .unwrap();
        let id = store
            .0
            .query_row(
                "SELECT id FROM roles WHERE name = 'Defensive utility'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert!(store
            .change_role(RoleChange::Rename {
                id,
                name: "Utility defender".into(),
                short_name: Some("mb".into()),
                color: None,
            })
            .is_err());
        let short: String = store
            .0
            .query_row(SHORT_NAME, ["Defensive utility"], |row| row.get(0))
            .unwrap();
        assert_eq!(short, "DU");
        assert!(store
            .change_role(RoleChange::Rename {
                id,
                name: "Utility defender".into(),
                short_name: None,
                color: Some("red".into()),
            })
            .is_err());
        store
            .change_role(RoleChange::Rename {
                id,
                name: "Utility defender".into(),
                short_name: Some("   ".into()),
                color: None,
            })
            .unwrap();
        let short: Option<String> = store
            .0
            .query_row(SHORT_NAME, ["Utility defender"], |row| row.get(0))
            .unwrap();
        assert!(short.is_none());
        let color: String = store
            .0
            .query_row("SELECT color FROM roles WHERE id = ?", [id], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(color, "#12ab9f");
    }

    #[test]
    fn rolls_back_a_failed_write_and_rejects_stale_edits() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (set_id, player_id) = sample_set(&mut store);
        let played = PlayerStats {
            participation: Participation::Played,
            notes: "Kept".into(),
            counts: BTreeMap::from([("ace".into(), 1)]),
        };
        action(&mut store, set_id, player_id, "ace");
        notes(&mut store, set_id, Some(player_id), "Kept");
        assert!(store
            .edit(
                set_id,
                Edit::AdjustCount {
                    player_id,
                    counter: "not_a_counter".into(),
                    before: 0,
                    after: 1,
                }
            )
            .is_err());
        assert!(store
            .edit(
                set_id,
                Edit::AdjustCount {
                    player_id,
                    counter: "ace".into(),
                    before: 0,
                    after: 2,
                }
            )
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
                season_id: Some(overview.seasons[0].id),
                profile: first_name_only("Sample player"),
            })
            .unwrap();
        assert_ne!(extra, player_id);
        let second = store
            .setup(Setup::Set {
                match_id: overview.matches[0].id,
                number: None,
            })
            .unwrap();
        assert_ne!(first, second);
        let new_set = store.recording(second).unwrap();
        assert_eq!(new_set.players.len(), 1);
        assert_eq!(new_set.players[0].id, player_id);
        assert_eq!(new_set.players[0].stats, PlayerStats::default());
        assert!(store
            .edit(
                second,
                Edit::Action {
                    player_id: extra,
                    counter: "ace".into(),
                }
            )
            .is_err());
    }

    #[test]
    fn lineup_snapshots_survive_restart_and_roster_changes_without_touching_stats() {
        use super::lineups::LineupEdit;

        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("lineup.sqlite3");
        let mut store = Store::open(&path).unwrap();
        let (first, player) = sample_set(&mut store);
        let match_id = find_set(&store.0, first).unwrap().match_id;
        let empty = [None; 6];
        assert_eq!(
            store
                .open_recording(match_id, Some(first))
                .unwrap()
                .unwrap()
                .lineup
                .current,
            empty
        );

        let mut positions = empty;
        positions[2] = Some(player);
        let initial = store
            .change_lineup(LineupChange {
                set_id: first,
                revision: 0,
                edit: LineupEdit::Current { positions },
            })
            .unwrap();
        let mut duplicate = positions;
        duplicate[0] = Some(player);
        assert!(store
            .change_lineup(LineupChange {
                set_id: first,
                revision: initial.revision,
                edit: LineupEdit::Current {
                    positions: duplicate
                },
            })
            .is_err());
        assert!(store
            .change_lineup(LineupChange {
                set_id: first,
                revision: 0,
                edit: LineupEdit::Current { positions: empty },
            })
            .is_err());
        assert_eq!(
            store.recording(first).unwrap().players[0].stats,
            PlayerStats::default()
        );
        store
            .0
            .execute(
                "INSERT INTO lineup_snapshots(set_id, kind) VALUES (?, 'starting')",
                [first],
            )
            .unwrap();
        let legacy_starting = store.0.last_insert_rowid();
        store
            .0
            .execute(
                "INSERT INTO lineup_positions(snapshot_id, position, player_id) VALUES (?, 1, ?)",
                params![legacy_starting, player],
            )
            .unwrap();
        let resumed = store
            .open_recording(match_id, Some(first))
            .unwrap()
            .unwrap();
        assert_eq!(resumed.lineup.current, positions);
        assert_eq!(resumed.lineup.revision, initial.revision);
        action(&mut store, first, player, "ace");
        let mut moved = empty;
        moved[5] = Some(player);
        store
            .change_lineup(LineupChange {
                set_id: first,
                revision: initial.revision,
                edit: LineupEdit::Current { positions: moved },
            })
            .unwrap();

        let next = store
            .setup(Setup::Set {
                match_id,
                number: None,
            })
            .unwrap();
        let copied = store
            .change_lineup(LineupChange {
                set_id: next,
                revision: 0,
                edit: LineupEdit::CopyPrevious,
            })
            .unwrap();
        assert_eq!(copied.current, moved);

        drop(store);
        let mut store = Store::open(&path).unwrap();
        let resumed = store
            .open_recording(match_id, Some(first))
            .unwrap()
            .unwrap();
        assert_eq!(resumed.lineup.current, moved);
        assert!(store.0.query_row(
            "SELECT EXISTS(SELECT 1 FROM lineup_positions WHERE snapshot_id = ? AND position = 1 AND player_id = ?)",
            params![legacy_starting, player], |row| row.get::<_, bool>(0),
        ).unwrap());
        assert_eq!(resumed.recording.players[0].stats.count("ace"), 1);

        let before = match_roster(&store.0, match_id).unwrap();
        let mut unavailable = match_roster(&store.0, match_id).unwrap();
        unavailable[0].available = false;
        store
            .change_match_roster(MatchRosterChange {
                match_id,
                set_id: Some(first),
                before: match_roster(&store.0, match_id).unwrap(),
                members: unavailable,
            })
            .unwrap();
        store
            .change_match_roster(MatchRosterChange {
                match_id,
                set_id: Some(first),
                before: match_roster(&store.0, match_id).unwrap(),
                members: before,
            })
            .unwrap();
        let reopened = store
            .open_recording(match_id, Some(first))
            .unwrap()
            .unwrap();
        assert_eq!(reopened.lineup.current, empty);
        assert_eq!(reopened.recording.players[0].stats.count("ace"), 1);
        assert_eq!(
            store
                .open_recording(match_id, Some(next))
                .unwrap()
                .unwrap()
                .lineup
                .current,
            empty
        );
    }

    #[test]
    fn a_new_bench_player_can_record_in_an_older_set_without_changing_it_on_open() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (first, _) = sample_set(&mut store);
        let match_id = find_set(&store.0, first).unwrap().match_id;
        let season_id = store.overview().unwrap().seasons[0].id;
        let later = store
            .setup(Setup::Set {
                match_id,
                number: None,
            })
            .unwrap();
        let player = store
            .setup(Setup::Player {
                season_id: Some(season_id),
                profile: first_name_only("Bench addition"),
            })
            .unwrap();
        let before = match_roster(&store.0, match_id).unwrap();
        let mut members = match_roster(&store.0, match_id).unwrap();
        members.push(MatchRosterMember {
            player_id: player,
            jersey: None,
            position: None,
            available: true,
        });
        store
            .change_match_roster(MatchRosterChange {
                match_id,
                set_id: Some(later),
                before,
                members,
            })
            .unwrap();

        let first_recording = store
            .open_recording(match_id, Some(first))
            .unwrap()
            .unwrap()
            .recording;
        let candidate = first_recording
            .players
            .iter()
            .find(|row| row.id == player)
            .unwrap();
        assert_eq!(candidate.stats, PlayerStats::default());
        assert_eq!(store.recording(first).unwrap().players.len(), 1);
        action(&mut store, first, player, "ace");
        let saved = store.recording(first).unwrap();
        assert_eq!(
            saved
                .players
                .iter()
                .find(|row| row.id == player)
                .unwrap()
                .stats
                .count("ace"),
            1
        );
    }

    #[test]
    fn counter_rotation_reverses_clockwise_rotation_without_changing_stats() {
        use super::lineups::LineupEdit;

        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (set_id, player) = sample_set(&mut store);
        let match_id = find_set(&store.0, set_id).unwrap().match_id;
        let positions = [Some(player), None, None, None, None, None];
        let current = store
            .change_lineup(LineupChange {
                set_id,
                revision: 0,
                edit: LineupEdit::Current { positions },
            })
            .unwrap();
        action(&mut store, set_id, player, "ace");
        let rotated = store
            .change_lineup(LineupChange {
                set_id,
                revision: current.revision,
                edit: LineupEdit::Rotate,
            })
            .unwrap();
        assert_eq!(
            rotated.current,
            [None, None, None, None, None, Some(player)]
        );
        let restored = store
            .change_lineup(LineupChange {
                set_id,
                revision: rotated.revision,
                edit: LineupEdit::CounterRotate,
            })
            .unwrap();
        assert_eq!(restored.current, positions);
        let opened = store
            .open_recording(match_id, Some(set_id))
            .unwrap()
            .unwrap();
        assert_eq!(opened.lineup.current, positions);
        assert_eq!(opened.recording.players[0].stats.count("ace"), 1);
    }

    #[test]
    fn lineup_swap_undo_survives_recording_and_restart_without_revising_the_record() {
        use super::lineups::LineupEdit;

        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("swap.sqlite3");
        let mut store = Store::open(&path).unwrap();
        let (set_id, outgoing) = sample_set(&mut store);
        let match_id = find_set(&store.0, set_id).unwrap().match_id;
        let season_id = store.overview().unwrap().seasons[0].id;
        let incoming = store
            .setup(Setup::Player {
                season_id: Some(season_id),
                profile: first_name_only("Substitute"),
            })
            .unwrap();
        let mut members = match_roster(&store.0, match_id).unwrap();
        members.push(MatchRosterMember {
            player_id: incoming,
            jersey: None,
            position: None,
            available: true,
        });
        store
            .change_match_roster(MatchRosterChange {
                match_id,
                set_id: Some(set_id),
                before: match_roster(&store.0, match_id).unwrap(),
                members,
            })
            .unwrap();
        let original = [Some(outgoing), None, None, None, None, None];
        let replacement = [Some(incoming), None, None, None, None, None];
        let placed = store
            .change_lineup(LineupChange {
                set_id,
                revision: 0,
                edit: LineupEdit::Current {
                    positions: original,
                },
            })
            .unwrap();
        assert!(!placed.can_undo_swap);
        let swapped = store
            .change_lineup(LineupChange {
                set_id,
                revision: placed.revision,
                edit: LineupEdit::Current {
                    positions: replacement,
                },
            })
            .unwrap();
        assert!(swapped.can_undo_swap);
        action(&mut store, set_id, incoming, "ace");
        store
            .change_set(SetChange::Result {
                set_id,
                score: Some([25, 18]),
                outcome: None,
            })
            .unwrap();
        let recorded = serde_json::to_value(store.review_match(match_id).unwrap()).unwrap();

        drop(store);
        let mut store = Store::open(&path).unwrap();
        let resumed = store
            .open_recording(match_id, Some(set_id))
            .unwrap()
            .unwrap();
        assert!(resumed.lineup.can_undo_swap);
        let reversed = store
            .change_lineup(LineupChange {
                set_id,
                revision: resumed.lineup.revision,
                edit: LineupEdit::UndoSwap,
            })
            .unwrap();
        assert_eq!(reversed.current, original);
        assert!(!reversed.can_undo_swap);
        assert_eq!(
            serde_json::to_value(store.review_match(match_id).unwrap()).unwrap(),
            recorded
        );
        assert!(store
            .change_lineup(LineupChange {
                set_id,
                revision: reversed.revision,
                edit: LineupEdit::UndoSwap,
            })
            .is_err());

        store
            .remove_record(RecordRemoval::Match {
                match_id,
                expected_name: "Sample opponent".into(),
            })
            .unwrap();
    }

    #[test]
    fn match_creation_uses_only_selected_players_and_rejects_a_stale_selection() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (original, first) = sample_set(&mut store);
        let before = store.overview().unwrap();
        let season = before.seasons[0].id;
        let second = store
            .setup(Setup::Player {
                season_id: Some(season),
                profile: first_name_only("Available player"),
            })
            .unwrap();
        let outside = store
            .setup(Setup::Player {
                season_id: None,
                profile: first_name_only("Not a season member"),
            })
            .unwrap();
        let setup = |player_ids| Setup::Match {
            season_id: season,
            opponent: "Visitors".into(),
            played_on: None,
            player_ids,
            track_results: None,
        };
        assert!(store.setup(setup(vec![first, outside])).is_err());
        assert_eq!(
            store.overview().unwrap().matches.len(),
            before.matches.len()
        );
        let subset = store.setup(setup(vec![second])).unwrap();
        assert_eq!(
            store
                .recording(subset)
                .unwrap()
                .players
                .iter()
                .map(|row| row.id)
                .collect::<Vec<_>>(),
            [second]
        );
        assert_eq!(store.recording(original).unwrap().players[0].id, first);
    }

    #[test]
    fn removing_and_readding_a_player_keeps_historical_counts_but_blocks_new_actions() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (first_set, first) = sample_set(&mut store);
        let match_id = find_set(&store.0, first_set).unwrap().match_id;
        let season_id = store.overview().unwrap().seasons[0].id;
        let second = store
            .setup(Setup::Player {
                season_id: Some(season_id),
                profile: first_name_only("Late arrival"),
            })
            .unwrap();
        let played = PlayerStats {
            counts: BTreeMap::from([("ace".to_string(), 1)]),
            notes: "Opening serve".into(),
            participation: Participation::Played,
        };
        action(&mut store, first_set, first, "ace");
        notes(&mut store, first_set, Some(first), "Opening serve");

        let stale = match_roster(&store.0, match_id).unwrap();
        let mut members = match_roster(&store.0, match_id).unwrap();
        members[0].available = false;
        members.push(MatchRosterMember {
            player_id: second,
            jersey: Some("09".into()),
            position: None,
            available: true,
        });
        store
            .change_match_roster(MatchRosterChange {
                match_id,
                set_id: Some(first_set),
                before: match_roster(&store.0, match_id).unwrap(),
                members,
            })
            .unwrap();
        assert!(store
            .change_match_roster(MatchRosterChange {
                match_id,
                set_id: Some(first_set),
                before: stale,
                members: vec![],
            })
            .is_err());
        let current = store.recording(first_set).unwrap();
        assert!(!current.players[0].available);
        assert_eq!(current.players[0].stats, played);
        assert_eq!(current.players[1].id, second);
        assert_eq!(current.players[1].jersey.as_deref(), Some("09"));

        let corrected = PlayerStats {
            counts: BTreeMap::from([("ace".into(), 2)]),
            ..played.clone()
        };
        assert!(store
            .edit(
                first_set,
                Edit::Action {
                    player_id: first,
                    counter: "ace".into()
                }
            )
            .is_err());
        store
            .edit(
                first_set,
                Edit::AdjustCount {
                    player_id: first,
                    counter: "ace".into(),
                    before: 1,
                    after: 2,
                },
            )
            .unwrap();
        let next = store
            .setup(Setup::Set {
                match_id,
                number: None,
            })
            .unwrap();
        assert_eq!(
            store
                .recording(next)
                .unwrap()
                .players
                .iter()
                .map(|row| row.id)
                .collect::<Vec<_>>(),
            [second]
        );
        let mut members = match_roster(&store.0, match_id).unwrap();
        members[0].available = true;
        store
            .change_match_roster(MatchRosterChange {
                match_id,
                set_id: Some(next),
                before: match_roster(&store.0, match_id).unwrap(),
                members,
            })
            .unwrap();
        assert!(store.recording(next).unwrap().players[0].available);
        assert_eq!(
            store.recording(first_set).unwrap().players[0].stats,
            corrected
        );
    }

    #[test]
    fn season_removal_and_archiving_keep_existing_match_stats_and_availability() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (set_id, player_id) = sample_set(&mut store);
        let season_id = store.overview().unwrap().seasons[0].id;
        let recorded = PlayerStats {
            participation: Participation::Played,
            notes: "Observed set".into(),
            counts: BTreeMap::from([("ace".into(), 1)]),
        };
        action(&mut store, set_id, player_id, "ace");
        notes(&mut store, set_id, Some(player_id), "Observed set");
        store
            .remove_record(RecordRemoval::Membership {
                season_id,
                player_id,
            })
            .unwrap();
        let existing = store.recording(set_id).unwrap();
        assert!(existing.players[0].available);
        assert_eq!(existing.players[0].stats, recorded);
        assert!(roster_details(&store.0, season_id, player_id)
            .unwrap()
            .is_none());
        store
            .change_directory(DirectoryChange::AddMembership {
                season_id,
                player_id,
            })
            .unwrap();
        store
            .change_directory(DirectoryChange::ArchivePlayer {
                player_id,
                archived: true,
            })
            .unwrap();
        assert!(store.overview().unwrap().players[0].archived);
        assert!(store.recording(set_id).unwrap().players[0].available);
        let setup = || Setup::Match {
            season_id,
            opponent: "Other match".into(),
            played_on: None,
            player_ids: vec![player_id],
            track_results: None,
        };
        assert!(store.setup(setup()).is_err());
        assert_eq!(store.overview().unwrap().matches.len(), 1);
        store
            .change_directory(DirectoryChange::ArchivePlayer {
                player_id,
                archived: false,
            })
            .unwrap();
        assert!(store.setup(setup()).is_ok());
    }

    #[test]
    fn permanently_deleting_one_player_keeps_the_other_players_counts_and_does_not_reuse_identity()
    {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (_, survivor) = sample_set(&mut store);
        let season_id = store.overview().unwrap().seasons[0].id;
        let removed = store
            .setup(Setup::Player {
                season_id: Some(season_id),
                profile: first_name_only("Departing player"),
            })
            .unwrap();
        let set_id = store
            .setup(Setup::Match {
                season_id,
                opponent: "Visitors".into(),
                played_on: None,
                player_ids: vec![survivor, removed],
                track_results: None,
            })
            .unwrap();
        for player_id in [removed, survivor, survivor] {
            action(&mut store, set_id, player_id, "ace");
        }
        assert!(store
            .remove_record(RecordRemoval::Player {
                player_id: removed,
                expected_name: "Stale name".into(),
            })
            .is_err());
        store
            .remove_record(RecordRemoval::Player {
                player_id: removed,
                expected_name: "Departing player".into(),
            })
            .unwrap();
        let rows = store.recording(set_id).unwrap().players;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].id, survivor);
        assert_eq!(rows[0].stats.counts["ace"], 2);
        assert!(roster_details(&store.0, season_id, removed)
            .unwrap()
            .is_none());
        let new_id = store
            .setup(Setup::Player {
                season_id: None,
                profile: first_name_only("New player"),
            })
            .unwrap();
        assert!(new_id > removed);
    }

    #[test]
    fn confirmed_match_and_season_deletion_remove_their_history_but_keep_the_directory() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (set_id, player) = sample_set(&mut store);
        let season_id = store.overview().unwrap().seasons[0].id;
        let match_id = find_set(&store.0, set_id).unwrap().match_id;
        store.select_set(match_id, Some(set_id)).unwrap();
        store
            .remove_record(RecordRemoval::Match {
                match_id,
                expected_name: "Sample opponent".into(),
            })
            .unwrap();
        assert!(store.recording(set_id).is_err());
        assert!(roster_details(&store.0, season_id, player)
            .unwrap()
            .is_some());
        let receipts: i64 = store
            .0
            .query_row(
                "SELECT count(*) FROM entry_history WHERE match_id = ?",
                [match_id],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(receipts, 0);

        let another_set = store
            .setup(Setup::Match {
                season_id,
                opponent: "Another match".into(),
                played_on: None,
                player_ids: vec![player],
                track_results: None,
            })
            .unwrap();
        let another_match = find_set(&store.0, another_set).unwrap().match_id;
        assert!(another_match > match_id);
        let (unrelated_set, unrelated_player) = sample_set(&mut store);
        store
            .0
            .execute_batch(
                "CREATE TEMP TRIGGER prevent_season_removal BEFORE DELETE ON seasons
             BEGIN SELECT RAISE(ABORT, 'test failure'); END;",
            )
            .unwrap();
        let removal = || RecordRemoval::Season {
            season_id,
            expected_name: "Test season".into(),
        };
        assert!(store.remove_record(removal()).is_err());
        assert!(store.recording(another_set).is_ok());
        assert!(roster_details(&store.0, season_id, player)
            .unwrap()
            .is_some());
        store
            .0
            .execute_batch("DROP TRIGGER prevent_season_removal")
            .unwrap();
        store.remove_record(removal()).unwrap();
        assert!(store.recording(another_set).is_err());
        assert_eq!(
            store.recording(unrelated_set).unwrap().players[0].id,
            unrelated_player
        );
        assert!(store
            .overview()
            .unwrap()
            .players
            .iter()
            .any(|candidate| candidate.id == player));
        assert!(roster_details(&store.0, season_id, player)
            .unwrap()
            .is_none());
        let next = store
            .setup(Setup::Season {
                name: "New season".into(),
                start_date: "2026-10-01".into(),
            })
            .unwrap();
        assert!(next > season_id);
    }

    #[test]
    fn record_removal_migration_keeps_dated_data_and_allocates_past_existing_ids() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("volley.sqlite3");
        let old = Connection::open(&path).unwrap();
        for migration in [
            include_str!("../../migrations/001_recorder.sql"),
            include_str!("../../migrations/002_set_workspace.sql"),
            include_str!("../../migrations/003_player_directory.sql"),
            include_str!("../../migrations/004_match_availability.sql"),
        ] {
            old.execute_batch(migration).unwrap();
        }
        old.pragma_update(None, "user_version", 4).unwrap();
        old.execute_batch(
            "INSERT INTO seasons(id, name, start_date) VALUES (20, 'Existing season', '2026-09-01');
             INSERT INTO players(id, name) VALUES (30, 'Existing player');
             INSERT INTO season_roster(season_id, player_id) VALUES (20, 30);
             INSERT INTO matches(id, season_id, opponent) VALUES (40, 20, 'Existing match');",
        ).unwrap();
        drop(old);
        let mut store = Store::open(&path).unwrap();
        assert!(!store.overview().unwrap().players[0].archived);
        assert!(roster_details(&store.0, 20, 30).unwrap().is_some());
        store
            .remove_record(RecordRemoval::Match {
                match_id: 40,
                expected_name: "Existing match".into(),
            })
            .unwrap();
        let set = store
            .setup(Setup::Match {
                season_id: 20,
                opponent: "New match".into(),
                played_on: None,
                player_ids: vec![30],
                track_results: None,
            })
            .unwrap();
        assert_eq!(find_set(&store.0, set).unwrap().match_id, 41);
        assert_eq!(
            store
                .setup(Setup::Player {
                    season_id: None,
                    profile: first_name_only("New player"),
                })
                .unwrap(),
            31
        );
        assert_eq!(
            store
                .setup(Setup::Season {
                    name: "New season".into(),
                    start_date: "2027-01-01".into(),
                })
                .unwrap(),
            21
        );
    }

    #[test]
    fn reviewing_a_match_reads_only_its_current_sets_without_changing_recorder_resume() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (first, player) = sample_set(&mut store);
        let match_id = find_set(&store.0, first).unwrap().match_id;
        let second = store
            .setup(Setup::Set {
                match_id,
                number: Some(4),
            })
            .unwrap();
        let (unrelated_set, _) = sample_set(&mut store);
        store.select_set(match_id, Some(second)).unwrap();
        action(&mut store, first, player, "is_k");
        action(&mut store, first, player, "is_k");
        let reviewed = store.review_match(match_id).unwrap().sets;
        assert_eq!(
            reviewed
                .iter()
                .map(|row| row.set.number)
                .collect::<Vec<_>>(),
            [1, 4]
        );
        assert_eq!(reviewed[0].recording.players[0].stats.counts["is_k"], 2);
        assert!(reviewed.iter().all(|row| row.set.id != unrelated_set));
        assert_eq!(
            store.select_set(match_id, None).unwrap().unwrap().id,
            second
        );

        store
            .change_set(SetChange::Delete {
                set_id: first,
                expected_number: 1,
            })
            .unwrap();
        store
            .change_set(SetChange::Delete {
                set_id: second,
                expected_number: 4,
            })
            .unwrap();
        let reviewed = store.review_match(match_id).unwrap();
        assert!(reviewed.sets.is_empty());
        assert_eq!(reviewed.history.len(), 2);
        assert!(reviewed
            .history
            .iter()
            .all(|row| row.kind == "set_deleted" && row.set_id.is_none()));
    }

    #[test]
    fn recent_history_is_bounded_to_the_active_set_and_updates_linked_statuses() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (first, player) = sample_set(&mut store);
        let match_id = find_set(&store.0, first).unwrap().match_id;
        let second = store
            .setup(Setup::Set {
                match_id,
                number: None,
            })
            .unwrap();
        assert!(store.recent_history(first).unwrap().is_empty());
        assert!(store.recent_history(second).unwrap().is_empty());

        let first_actions: Vec<_> = (0..15)
            .map(|_| action(&mut store, first, player, "ace"))
            .collect();
        let source = *first_actions.last().unwrap();
        let other = action(&mut store, second, player, "is_k");
        let correction = store
            .edit(
                first,
                Edit::Correct {
                    entry_id: source,
                    player_id: player,
                    counter: "is_k".into(),
                },
            )
            .unwrap()
            .entry_id
            .unwrap();
        let undo = store
            .edit(
                first,
                Edit::Undo {
                    entry_id: correction,
                },
            )
            .unwrap()
            .entry_id
            .unwrap();
        let redo = store
            .edit(
                first,
                Edit::Redo {
                    entry_id: correction,
                },
            )
            .unwrap()
            .entry_id
            .unwrap();

        assert!(store
            .edit(
                first,
                Edit::Action {
                    player_id: player,
                    counter: "invalid".into()
                }
            )
            .is_err());
        let recent = store.recent_history(first).unwrap();
        assert_eq!(recent.len(), 12);
        assert_eq!(
            recent
                .iter()
                .take(4)
                .map(|entry| entry.id)
                .collect::<Vec<_>>(),
            [redo, undo, correction, source]
        );
        assert!(recent
            .iter()
            .all(|entry| entry.set_id == Some(first) && entry.players.len() == 1));
        assert!(recent[3].superseded);
        assert!(!recent[2].undone);
        assert!(!recent.iter().any(|entry| entry.id == first_actions[0]));

        let other_entries = store.recent_history(second).unwrap();
        assert_eq!(other_entries.len(), 1);
        assert_eq!(other_entries[0].id, other);
        assert!(store
            .review_match(match_id)
            .unwrap()
            .history
            .iter()
            .any(|entry| entry.id == first_actions[0]));
    }

    #[test]
    fn corrections_move_current_counts_and_keep_a_durable_chain() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("history.sqlite3");
        let mut store = Store::open(&path).unwrap();
        let (set_id, alex) = sample_set(&mut store);
        let overview = store.overview().unwrap();
        let season_id = overview.seasons[0].id;
        let match_id = overview.matches[0].id;
        let mut members = match_roster(&store.0, match_id).unwrap();
        let mut add_player = |name: &str| {
            let player_id = store
                .setup(Setup::Player {
                    season_id: Some(season_id),
                    profile: first_name_only(name),
                })
                .unwrap();
            members.push(MatchRosterMember {
                player_id,
                jersey: None,
                position: None,
                available: true,
            });
            player_id
        };
        let jordan = add_player("Jordan");
        let casey = add_player("Casey");
        store
            .change_match_roster(MatchRosterChange {
                match_id,
                set_id: Some(set_id),
                before: match_roster(&store.0, match_id).unwrap(),
                members,
            })
            .unwrap();

        let original = action(&mut store, set_id, alex, "ace");
        let correct_to = |entry_id, player_id, counter: &str| Edit::Correct {
            entry_id,
            player_id,
            counter: counter.into(),
        };
        let first = store
            .edit(set_id, correct_to(original, jordan, "ace"))
            .unwrap()
            .entry_id
            .unwrap();
        assert!(store
            .edit(set_id, correct_to(original, casey, "ace"))
            .is_err());
        let adjust = |before, after| Edit::AdjustCount {
            player_id: jordan,
            counter: "ace".into(),
            before,
            after,
        };
        store.edit(set_id, adjust(1, 0)).unwrap();
        let count_history = |store: &Store| store.review_match(match_id).unwrap().history.len();
        let before = count_history(&store);
        assert!(store
            .edit(set_id, correct_to(first, casey, "is_k"))
            .is_err());
        assert_eq!(count_history(&store), before);
        store.edit(set_id, adjust(0, 2)).unwrap();
        store
            .0
            .execute_batch(
                "CREATE TEMP TRIGGER reject_correction BEFORE INSERT ON entry_history_players
             WHEN NEW.slot = 1 BEGIN SELECT RAISE(ABORT, 'history insert failed'); END;",
            )
            .unwrap();
        let before = count_history(&store);
        assert!(store
            .edit(set_id, correct_to(first, casey, "is_k"))
            .is_err());
        assert_eq!(count_history(&store), before);
        let recording = store.recording(set_id).unwrap();
        assert_eq!(recording.players[1].stats.count("ace"), 2);
        assert_eq!(recording.players[2].stats, PlayerStats::default());
        store
            .0
            .execute_batch("DROP TRIGGER reject_correction")
            .unwrap();
        let second = store
            .edit(set_id, correct_to(first, casey, "is_k"))
            .unwrap()
            .entry_id
            .unwrap();
        assert!(store.edit(set_id, Edit::Undo { entry_id: first }).is_err());
        let undone = store.edit(set_id, Edit::Undo { entry_id: second }).unwrap();
        assert_eq!(undone.recording.players[1].stats.count("ace"), 2);
        assert_eq!(undone.recording.players[2].stats, PlayerStats::default());
        let redone = store.edit(set_id, Edit::Redo { entry_id: second }).unwrap();
        assert_eq!(redone.recording.players[1].stats.count("ace"), 1);
        assert_eq!(redone.recording.players[2].stats.count("is_k"), 1);
        store.edit(set_id, Edit::Undo { entry_id: second }).unwrap();
        drop(store);

        let mut reopened = Store::open(&path).unwrap();
        assert!(reopened
            .edit(set_id, Edit::Redo { entry_id: second })
            .is_err());
        let review = reopened.review_match(match_id).unwrap();
        let entry = |id| review.history.iter().find(|row| row.id == id).unwrap();
        assert!(entry(original).superseded);
        assert_eq!(entry(first).related_id, Some(original));
        assert!(!entry(first).superseded);
        assert!(entry(second).undone);
        assert_eq!(review.history[0].kind, "undo");
        assert_eq!(review.sets[0].recording.players[1].stats.count("ace"), 2);

        reopened
            .remove_record(RecordRemoval::Player {
                player_id: alex,
                expected_name: "Sample player".into(),
            })
            .unwrap();
        let review = reopened.review_match(match_id).unwrap();
        assert!(!review.history.iter().any(|entry| entry.id == original));
        let kept = review
            .history
            .iter()
            .find(|entry| entry.id == first)
            .unwrap();
        assert_eq!(kept.related_id, None);
        assert_eq!(kept.players[0].player_id, None);
        assert_eq!(kept.players[0].name, "Deleted player");
        assert!(kept.players[0].changes.is_none());
        assert_eq!(kept.players[1].player_id, Some(jordan));
        assert!(kept.players[1].changes.is_some());
        assert_eq!(review.sets[0].recording.players[0].stats.count("ace"), 2);
    }

    #[test]
    fn upgrading_v5_keeps_existing_counts_without_inventing_entries() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v5.sqlite3");
        let old = Connection::open(&path).unwrap();
        for migration in [
            include_str!("../../migrations/001_recorder.sql"),
            include_str!("../../migrations/002_set_workspace.sql"),
            include_str!("../../migrations/003_player_directory.sql"),
            include_str!("../../migrations/004_match_availability.sql"),
            include_str!("../../migrations/005_record_removal.sql"),
        ] {
            old.execute_batch(migration).unwrap();
        }
        old.execute_batch(
            "PRAGMA user_version = 5;
             INSERT INTO seasons (id, name, start_date) VALUES (1, 'Season', '2026-09-01');
             INSERT INTO players (id, name) VALUES (1, 'Existing Player Name');
             INSERT INTO matches (id, season_id, opponent) VALUES (1, 1, 'Visitors');
             INSERT INTO sets (id, match_id, number) VALUES (1, 1, 1);
             INSERT INTO match_roster (match_id, player_id) VALUES (1, 1);
             INSERT INTO player_sets (set_id, match_id, player_id, participation) VALUES (1, 1, 1, 'played');
             INSERT INTO player_counts VALUES (1, 1, 'ace', 4);
             INSERT INTO entry_history (id, match_id, set_id, set_number, kind) VALUES (8, 1, 1, 1, 'set_created');",
        ).unwrap();
        drop(old);
        let mut store = Store::open(&path).unwrap();
        let overview = store.overview().unwrap();
        assert_eq!(overview.players[0].name, "Existing Player Name");
        assert_eq!(
            overview.players[0].profile.first_name,
            "Existing Player Name"
        );
        assert!(overview.players[0].profile.last_name.is_none());
        let review = store.review_match(1).unwrap();
        assert_eq!(review.sets[0].recording.players[0].stats.count("ace"), 4);
        assert_eq!(review.history.len(), 1);
        assert_eq!(review.history[0].id, 8);
        assert_eq!(review.history[0].kind, "set_created");
        assert_eq!(action(&mut store, 1, 1, "ace"), 9);
    }

    #[test]
    fn migrates_clear_year_labels_and_keeps_other_assignments_out_of_the_catalog() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("volley.sqlite3");
        let mut store = Store::open(&path).unwrap();
        let (_, first) = sample_set(&mut store);
        let season = store.overview().unwrap().seasons[0].id;
        let second = store
            .setup(Setup::Player {
                season_id: Some(season),
                profile: first_name_only("Jordan"),
            })
            .unwrap();
        for (player, year) in [(first, " YEAR 2 "), (second, "Redshirt")] {
            store
                .0
                .execute(
                    "UPDATE season_roster SET year = ? WHERE season_id = ? AND player_id = ?",
                    params![year, season, player],
                )
                .unwrap();
        }
        store
            .0
            .execute_batch("DROP TABLE season_roster_order; DROP TABLE year_options; PRAGMA user_version = 14;")
            .unwrap();
        drop(store);

        let mut store = Store::open(&path).unwrap();
        let overview = serde_json::to_value(store.overview().unwrap()).unwrap();
        let names: Vec<_> = overview["year_options"]
            .as_array()
            .unwrap()
            .iter()
            .map(|option| option["name"].as_str().unwrap())
            .collect();
        assert_eq!(
            names,
            [
                "First year",
                "Second year",
                "Third year",
                "Fourth year",
                "4+"
            ]
        );
        let year = |store: &Store, player| {
            roster_details(&store.0, season, player)
                .unwrap()
                .unwrap()
                .year
        };
        assert_eq!(year(&store, first).as_deref(), Some("Second year"));
        assert_eq!(year(&store, second).as_deref(), Some("Redshirt"));
        assert!(store
            .change_year_option(YearOptionChange::Add {
                name: " SECOND YEAR ".into()
            })
            .is_err());
        store
            .change_year_option(YearOptionChange::Add {
                name: "Graduate".into(),
            })
            .unwrap();
        let id = overview["year_options"][1]["id"].as_i64().unwrap();
        store
            .change_year_option(YearOptionChange::Rename {
                id,
                name: "Year two".into(),
            })
            .unwrap();
        assert_eq!(year(&store, first).as_deref(), Some("Year two"));
        store
            .change_year_option(YearOptionChange::Delete { id })
            .unwrap();
        drop(store);
        let reopened = Store::open(&path).unwrap();
        assert_eq!(year(&reopened, first).as_deref(), Some("Year two"));
        assert_eq!(year(&reopened, second).as_deref(), Some("Redshirt"));
        let overview = serde_json::to_value(reopened.overview().unwrap()).unwrap();
        assert_eq!(overview["year_options"].as_array().unwrap().len(), 5);
        assert_eq!(overview["year_options"][4]["name"], "Graduate");
    }

    #[test]
    fn rejects_newer_schema_without_modifying_it() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("volley.sqlite3");
        let future = Connection::open(&path).unwrap();
        future.pragma_update(None, "user_version", 17).unwrap();
        assert!(Store::open(&path).is_err());
        let version: i64 = future
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        assert_eq!(version, 17);
    }

    #[test]
    fn requires_an_explicit_reset_for_old_data_without_a_season_date() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("volley.sqlite3");
        let old = Connection::open(&path).unwrap();
        old.execute_batch(include_str!("../../migrations/001_recorder.sql"))
            .unwrap();
        old.execute_batch(
            "PRAGMA user_version = 1;
             INSERT INTO seasons VALUES (1, 'Legacy season');
             INSERT INTO players VALUES (1, 'Player A');
             INSERT INTO season_roster VALUES (1, 1);
             INSERT INTO matches VALUES (1, 1, 'Visitors', NULL);
             INSERT INTO match_roster VALUES (1, 1);
             INSERT INTO sets VALUES (12, 1, 1, 'Legacy set notes');
             INSERT INTO player_sets VALUES (12, 1, 1, 'played', 'Legacy player notes');
             INSERT INTO player_counts VALUES (12, 1, 'ace', 4);
             INSERT INTO shortcuts VALUES ('ace', 'j');",
        )
        .unwrap();
        drop(old);
        let Err(error) = Store::open(&path) else {
            panic!("must reject undated seasons");
        };
        assert!(error.to_string().contains("undated seasons"));
        let unchanged = Connection::open(&path).unwrap();
        let version: i64 = unchanged
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        let count: i64 = unchanged
            .query_row(
                "SELECT count FROM player_counts WHERE set_id = 12",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!((version, count), (1, 4));
    }

    #[test]
    fn copies_only_selected_fields_from_an_eligible_season_without_changing_match_snapshots() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (set_id, player_id) = sample_set(&mut store);
        let source_id = store.overview().unwrap().seasons[0].id;
        let details = RosterDetails {
            jersey: Some("07".into()),
            year: Some("Second year".into()),
            ..RosterDetails::default()
        };
        store
            .change_directory(DirectoryChange::Membership {
                player_id,
                season_id: source_id,
                details: details.clone(),
            })
            .unwrap();
        let match_id = find_set(&store.0, set_id).unwrap().match_id;
        let (_, snapshot): (i64, Option<String>) = store
            .0
            .query_row(
                "SELECT player_id, jersey FROM match_roster WHERE match_id = ?",
                [match_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert_eq!(snapshot, None);
        assert!(store
            .setup(Setup::Season {
                name: "Bad date".into(),
                start_date: "2026-02-30".into()
            })
            .is_err());
        let target_id = store
            .setup(Setup::Season {
                name: "Same day".into(),
                start_date: "2026-09-01".into(),
            })
            .unwrap();
        let copy = || DirectoryChange::CopyDetails {
            player_id,
            season_id: target_id,
            source_id,
            expected_source: details.clone(),
            expected_target: None,
            fields: vec![RosterField::Jersey],
        };
        store
            .change_directory(DirectoryChange::Season {
                season_id: target_id,
                name: "Before".into(),
                start_date: "2026-08-31".into(),
            })
            .unwrap();
        assert!(store.change_directory(copy()).is_err());
        assert!(roster_details(&store.0, target_id, player_id)
            .unwrap()
            .is_none());
        store
            .change_directory(DirectoryChange::Season {
                season_id: target_id,
                name: "Same day".into(),
                start_date: "2026-09-01".into(),
            })
            .unwrap();
        store.change_directory(copy()).unwrap();
        assert_eq!(
            roster_details(&store.0, target_id, player_id).unwrap(),
            Some(RosterDetails {
                jersey: Some("07".into()),
                ..RosterDetails::default()
            }),
        );
        assert!(store.change_directory(copy()).is_err());
        let new_set = store
            .setup(Setup::Match {
                season_id: target_id,
                opponent: "Visitors".into(),
                played_on: None,
                player_ids: vec![player_id],
                track_results: None,
            })
            .unwrap();
        assert_eq!(
            store.recording(new_set).unwrap().players[0]
                .jersey
                .as_deref(),
            Some("07")
        );
        let target = RosterDetails {
            jersey: Some("12".into()),
            position: Some("Setter".into()),
            year: Some("Third year".into()),
            ..RosterDetails::default()
        };
        store
            .change_directory(DirectoryChange::Membership {
                player_id,
                season_id: target_id,
                details: target.clone(),
            })
            .unwrap();
        store
            .change_directory(DirectoryChange::CopyDetails {
                player_id,
                season_id: target_id,
                source_id,
                expected_source: details,
                expected_target: Some(target.clone()),
                fields: vec![RosterField::Position, RosterField::Year],
            })
            .unwrap();
        assert_eq!(
            roster_details(&store.0, target_id, player_id).unwrap(),
            Some(RosterDetails {
                year: Some("Second year".into()),
                ..target
            })
        );
        let snapshot = store.recording(new_set).unwrap().players.remove(0);
        assert_eq!(snapshot.jersey.as_deref(), Some("07"));
        assert_eq!(snapshot.position, None);
    }

    #[test]
    fn copies_a_bulk_roster_atomically_from_mixed_sources_and_never_replaces_members() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (_, first) = sample_set(&mut store);
        let source_a = store.overview().unwrap().seasons[0].id;
        let source_b = store
            .setup(Setup::Season {
                name: "Previous team".into(),
                start_date: "2026-08-01".into(),
            })
            .unwrap();
        let second = store
            .setup(Setup::Player {
                profile: first_name_only("Player B"),
                season_id: Some(source_b),
            })
            .unwrap();
        let target = store
            .setup(Setup::Season {
                name: "Next team".into(),
                start_date: "2026-09-01".into(),
            })
            .unwrap();
        let a_details = RosterDetails {
            jersey: Some("07".into()),
            year: Some("First year".into()),
            ..RosterDetails::default()
        };
        let b_details = RosterDetails {
            jersey: Some("12".into()),
            ..RosterDetails::default()
        };
        for (player_id, season_id, details) in [
            (first, source_a, a_details.clone()),
            (second, source_b, b_details.clone()),
        ] {
            store
                .change_directory(DirectoryChange::Membership {
                    player_id,
                    season_id,
                    details,
                })
                .unwrap();
        }
        let first_row = || RosterCopyRow {
            player_id: first,
            source_id: source_a,
            expected_source: a_details.clone(),
            fields: vec![RosterField::Jersey],
        };
        let second_row = || RosterCopyRow {
            player_id: second,
            source_id: source_b,
            expected_source: b_details.clone(),
            fields: vec![],
        };

        // A row with a stale preview must not leave the earlier row behind.
        let mut stale = second_row();
        stale.expected_source.jersey = Some("99".into());
        assert!(store
            .change_directory(DirectoryChange::CopyRoster {
                season_id: target,
                rows: vec![first_row(), stale],
            })
            .is_err());
        assert!(roster_details(&store.0, target, first).unwrap().is_none());

        // A membership added since preview blocks replacement and rolls back the batch.
        store
            .change_directory(DirectoryChange::AddMembership {
                player_id: second,
                season_id: target,
            })
            .unwrap();
        assert!(store
            .change_directory(DirectoryChange::CopyRoster {
                season_id: target,
                rows: vec![first_row(), second_row()],
            })
            .is_err());
        assert!(roster_details(&store.0, target, first).unwrap().is_none());
        assert_eq!(
            roster_details(&store.0, target, second).unwrap(),
            Some(RosterDetails::default())
        );

        let another_target = store
            .setup(Setup::Season {
                name: "Another team".into(),
                start_date: "2026-10-01".into(),
            })
            .unwrap();
        store
            .change_directory(DirectoryChange::CopyRoster {
                season_id: another_target,
                rows: vec![first_row(), second_row()],
            })
            .unwrap();
        assert_eq!(
            roster_details(&store.0, another_target, first).unwrap(),
            Some(RosterDetails {
                jersey: Some("07".into()),
                ..RosterDetails::default()
            })
        );
        assert_eq!(
            roster_details(&store.0, another_target, second).unwrap(),
            Some(RosterDetails::default())
        );
    }

    #[test]
    fn remembers_season_roster_order_and_rejects_stale_reorders() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("volley.sqlite3");
        let mut store = Store::open(&path).unwrap();
        let (_, first) = sample_set(&mut store);
        let season_id = store.overview().unwrap().seasons[0].id;
        let second = store
            .setup(Setup::Player {
                profile: first_name_only("Second"),
                season_id: Some(season_id),
            })
            .unwrap();
        store
            .change_directory(DirectoryChange::ReorderRoster {
                season_id,
                before: vec![first, second],
                after: vec![second, first],
            })
            .unwrap();
        assert!(store
            .change_directory(DirectoryChange::ReorderRoster {
                season_id,
                before: vec![first, second],
                after: vec![first, second],
            })
            .is_err());
        assert!(store
            .change_directory(DirectoryChange::ReorderRoster {
                season_id,
                before: vec![second, first],
                after: vec![first, first],
            })
            .is_err());
        let third = store
            .setup(Setup::Player {
                profile: first_name_only("New player"),
                season_id: Some(season_id),
            })
            .unwrap();
        drop(store);

        let store = Store::open(&path).unwrap();
        let order: Vec<_> = store
            .overview()
            .unwrap()
            .memberships
            .into_iter()
            .filter(|member| member.season_id == season_id)
            .map(|member| member.player_id)
            .collect();
        assert_eq!(order, [second, first, third]);
    }

    #[test]
    fn adds_existing_players_with_optional_imports_in_one_transaction() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (_, imported) = sample_set(&mut store);
        let source = store.overview().unwrap().seasons[0].id;
        let target = store
            .setup(Setup::Season {
                name: "Earlier season".into(),
                start_date: "2020-01-01".into(),
            })
            .unwrap();
        let blank = store
            .setup(Setup::Player {
                profile: first_name_only("No source"),
                season_id: None,
            })
            .unwrap();
        let details = RosterDetails {
            jersey: Some("07".into()),
            ..RosterDetails::default()
        };
        store
            .change_directory(DirectoryChange::Membership {
                player_id: imported,
                season_id: source,
                details: details.clone(),
            })
            .unwrap();
        let add = |expected_source| DirectoryChange::AddSeasonPlayers {
            season_id: target,
            player_ids: vec![blank, imported],
            imports: vec![RosterCopyRow {
                player_id: imported,
                source_id: source,
                expected_source,
                fields: vec![RosterField::Jersey],
            }],
        };
        assert!(store
            .change_directory(add(RosterDetails::default()))
            .is_err());
        assert!(roster_details(&store.0, target, blank).unwrap().is_none());

        store.change_directory(add(details.clone())).unwrap();
        assert_eq!(
            roster_details(&store.0, target, imported).unwrap(),
            Some(details)
        );
        assert_eq!(
            roster_details(&store.0, target, blank).unwrap(),
            Some(RosterDetails::default())
        );
    }

    #[test]
    fn resumes_a_match_and_reuses_set_numbers_without_reusing_identities() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("volley.sqlite3");
        let mut store = Store::open(&path).unwrap();
        let (first, player_id) = sample_set(&mut store);
        let match_id = find_set(&store.0, first).unwrap().match_id;
        let second = store
            .setup(Setup::Set {
                match_id,
                number: None,
            })
            .unwrap();
        let third = store
            .setup(Setup::Set {
                match_id,
                number: None,
            })
            .unwrap();
        store.select_set(match_id, Some(second)).unwrap();
        let stats = PlayerStats {
            participation: Participation::Played,
            counts: BTreeMap::from([("ace".into(), 2)]),
            ..PlayerStats::default()
        };
        store
            .edit(
                second,
                Edit::AdjustCount {
                    player_id,
                    counter: "ace".into(),
                    before: 0,
                    after: 2,
                },
            )
            .unwrap();
        drop(store);
        let mut store = Store::open(&path).unwrap();
        assert_eq!(
            store.select_set(match_id, None).unwrap().unwrap().id,
            second
        );
        assert!(store
            .change_set(SetChange::Renumber {
                set_id: second,
                number: 3
            })
            .is_err());
        store
            .change_set(SetChange::Renumber {
                set_id: second,
                number: 4,
            })
            .unwrap();
        store
            .change_set(SetChange::Complete {
                set_id: second,
                completed: true,
            })
            .unwrap();
        assert!(find_set(&store.0, second).unwrap().completed);
        assert_eq!(store.recording(second).unwrap().players[0].stats, stats);
        let replacement = store
            .setup(Setup::Set {
                match_id,
                number: None,
            })
            .unwrap();
        assert_eq!(find_set(&store.0, replacement).unwrap().number, 2);
        assert_eq!(
            store.recording(replacement).unwrap().players[0].stats,
            PlayerStats::default()
        );
        assert!(store
            .change_set(SetChange::Delete {
                set_id: second,
                expected_number: 2
            })
            .is_err());
        store
            .change_set(SetChange::Delete {
                set_id: second,
                expected_number: 4,
            })
            .unwrap();
        assert!(store.recording(second).is_err());
        assert_eq!(store.select_set(match_id, None).unwrap().unwrap().id, third);

        store.select_set(match_id, Some(replacement)).unwrap();
        store
            .change_set(SetChange::Delete {
                set_id: replacement,
                expected_number: 2,
            })
            .unwrap();
        assert_eq!(store.select_set(match_id, None).unwrap().unwrap().id, third);
        let reused = store
            .setup(Setup::Set {
                match_id,
                number: None,
            })
            .unwrap();
        assert_eq!(find_set(&store.0, reused).unwrap().number, 2);
        assert!(reused > replacement);
        let deleted: Vec<i64> = store.0.prepare(
            "SELECT set_number FROM entry_history WHERE kind = 'set_deleted' AND set_id IS NULL ORDER BY id",
        ).unwrap().query_map([], |r| r.get(0)).unwrap().collect::<rusqlite::Result<_>>().unwrap();
        assert_eq!(deleted, vec![4, 2]);
        for (id, number) in [(first, 1), (third, 3), (reused, 2)] {
            store
                .change_set(SetChange::Delete {
                    set_id: id,
                    expected_number: number,
                })
                .unwrap();
        }
        assert!(store.select_set(match_id, None).unwrap().is_none());
        assert_eq!(store.overview().unwrap().matches.len(), 1);
        let fresh = store
            .setup(Setup::Set {
                match_id,
                number: None,
            })
            .unwrap();
        assert_eq!(find_set(&store.0, fresh).unwrap().number, 1);
    }

    #[test]
    fn rolls_back_set_deletion_if_its_receipt_cannot_be_saved() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let (set_id, _) = sample_set(&mut store);
        let match_id = find_set(&store.0, set_id).unwrap().match_id;
        store.select_set(match_id, Some(set_id)).unwrap();
        store
            .0
            .execute_batch(
                "CREATE TEMP TRIGGER reject_receipt BEFORE INSERT ON entry_history
             WHEN NEW.kind = 'set_deleted' BEGIN SELECT RAISE(ABORT, 'test write failure'); END;",
            )
            .unwrap();
        assert!(store
            .change_set(SetChange::Delete {
                set_id,
                expected_number: 1
            })
            .is_err());
        assert_eq!(
            store.select_set(match_id, None).unwrap().unwrap().id,
            set_id
        );
        assert_eq!(store.recording(set_id).unwrap().players.len(), 1);
        let kind: String = store
            .0
            .query_row(
                "SELECT kind FROM entry_history WHERE set_id = ?",
                [set_id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(kind, "set_created");
    }
}

fn check_date(conn: &Connection, date: &str) -> Result<()> {
    let valid = conn.query_row(
        "SELECT date(?1, '+0 days') IS ?1 AND ?1 >= '0001-01-01'",
        [date],
        |r| r.get::<_, bool>(0),
    )?;
    if !valid {
        return Err("Enter a valid season start date.".into());
    }
    Ok(())
}

fn next_directory_id(conn: &Connection, entity: &str) -> Result<i64> {
    Ok(conn.query_row(
        "UPDATE directory_id_sequences SET last_id = last_id + 1 WHERE entity = ? RETURNING last_id",
        [entity], |row| row.get(0),
    )?)
}

fn check_record_name(conn: &Connection, query: &str, id: i64, expected: &str) -> Result<()> {
    let name = conn
        .query_row(query, [id], |row| row.get::<_, String>(0))
        .optional()?;
    if name.as_deref() != Some(expected) {
        return Err(
            "The record was renamed or removed. Refresh before confirming deletion.".into(),
        );
    }
    Ok(())
}

fn delete_match(conn: &Connection, match_id: i64) -> Result<()> {
    conn.execute(
        "DELETE FROM player_counts WHERE set_id IN (SELECT id FROM sets WHERE match_id = ?)",
        [match_id],
    )?;
    conn.execute("DELETE FROM player_sets WHERE match_id = ?", [match_id])?;
    conn.execute("DELETE FROM entry_history WHERE match_id = ?", [match_id])?;
    conn.execute("DELETE FROM sets WHERE match_id = ?", [match_id])?;
    conn.execute("DELETE FROM match_roster WHERE match_id = ?", [match_id])?;
    conn.execute("DELETE FROM matches WHERE id = ?", [match_id])?;
    Ok(())
}

fn ensure_player_selectable(conn: &Connection, player_id: i64) -> Result<()> {
    let archived = conn
        .query_row(
            "SELECT archived FROM players WHERE id = ?",
            [player_id],
            |row| row.get::<_, bool>(0),
        )
        .optional()?
        .ok_or("This player is no longer available.")?;
    if archived {
        return Err("Restore this archived player before selecting them for a roster.".into());
    }
    Ok(())
}

fn copy_roster_row(
    tx: &Transaction<'_>,
    season_id: i64,
    row: RosterCopyRow,
    expected_target: Option<RosterDetails>,
    allow_later_source: bool,
) -> Result<()> {
    ensure_player_selectable(tx, row.player_id)?;
    let eligible = tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM seasons source, seasons target
         WHERE source.id = ?1 AND target.id = ?2 AND source.id <> target.id
         AND (?3 OR source.start_date <= target.start_date))",
        params![row.source_id, season_id, allow_later_source],
        |r| r.get::<_, bool>(0),
    )?;
    if !eligible {
        return Err(if allow_later_source {
            "Choose a different season to import from."
        } else {
            "The source season must be a different season dated on or before the target."
        }
        .into());
    }
    let source = roster_details(tx, row.source_id, row.player_id)?;
    let target = roster_details(tx, season_id, row.player_id)?;
    if source.as_ref() != Some(&row.expected_source) || target != expected_target {
        return Err(
            "The roster details changed. Review your selections before trying again.".into(),
        );
    }
    let adding = target.is_none();
    let mut details = target.unwrap_or_default();
    for field in row.fields {
        let (from, to) = match field {
            RosterField::Jersey => (&row.expected_source.jersey, &mut details.jersey),
            RosterField::Position => (&row.expected_source.position, &mut details.position),
            RosterField::TeamRole => (&row.expected_source.team_role, &mut details.team_role),
            RosterField::Year => (&row.expected_source.year, &mut details.year),
        };
        if let Some(value) = from {
            *to = Some(value.clone());
        }
    }
    if adding {
        tx.execute(
            "INSERT INTO season_roster(season_id, player_id) VALUES (?, ?)",
            params![season_id, row.player_id],
        )?;
    }
    update_roster_details(tx, season_id, row.player_id, &details)
}

fn roster_details(
    conn: &Connection,
    season_id: i64,
    player_id: i64,
) -> Result<Option<RosterDetails>> {
    Ok(conn.query_row(
        "SELECT jersey, position, team_role, year FROM season_roster WHERE season_id = ? AND player_id = ?",
        params![season_id, player_id], |r| Ok(RosterDetails {
            jersey: r.get(0)?, position: r.get(1)?, team_role: r.get(2)?, year: r.get(3)?,
        }),
    ).optional()?)
}

fn update_roster_details(
    conn: &Connection,
    season_id: i64,
    player_id: i64,
    details: &RosterDetails,
) -> Result<()> {
    if conn.execute(
        "UPDATE season_roster SET jersey = ?, position = ?, team_role = ?, year = ?
         WHERE season_id = ? AND player_id = ?",
        params![
            clean_optional(&details.jersey),
            clean_optional(&details.position),
            clean_optional(&details.team_role),
            clean_optional(&details.year),
            season_id,
            player_id
        ],
    )? == 0
    {
        return Err("This player is no longer on the season roster.".into());
    }
    Ok(())
}

fn clean_optional(value: &Option<String>) -> Option<&str> {
    value
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
}

fn match_roster(conn: &Connection, match_id: i64) -> Result<Vec<MatchRosterMember>> {
    Ok(conn.prepare("SELECT player_id, jersey, position, available FROM match_roster WHERE match_id = ? ORDER BY player_id")?
        .query_map([match_id], |row| Ok(MatchRosterMember {
            player_id: row.get(0)?, jersey: row.get(1)?, position: row.get(2)?, available: row.get(3)?,
        }))?.collect::<rusqlite::Result<_>>()?)
}

fn find_set(conn: &Connection, id: i64) -> Result<Set> {
    Ok(conn
        .query_row(
            &format!("SELECT {SET_RESULT_COLUMNS} FROM set_results WHERE id = ?"),
            [id],
            set_summary,
        )
        .optional()?
        .ok_or("This set is no longer available.")?)
}

fn remember_set(conn: &Connection, match_id: i64, set_id: i64) -> Result<()> {
    conn.execute(
        "INSERT INTO last_opened_sets(match_id, set_id) VALUES (?, ?)
         ON CONFLICT(match_id) DO UPDATE SET set_id = excluded.set_id",
        params![match_id, set_id],
    )?;
    Ok(())
}

fn check_set_number(conn: &Connection, match_id: i64, number: i64) -> Result<()> {
    if !(1..=9_007_199_254_740_991).contains(&number) {
        return Err("Enter a positive whole set number within the supported range.".into());
    }
    let taken: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM sets WHERE match_id = ? AND number = ?)",
        params![match_id, number],
        |r| r.get(0),
    )?;
    if taken {
        return Err(
            format!("Set {number} already exists in this match. Choose an unused number.").into(),
        );
    }
    Ok(())
}

fn add_set(tx: &Transaction<'_>, match_id: i64, number: Option<i64>) -> Result<i64> {
    let number = match number {
        Some(number) => number,
        None => {
            let mut stmt =
                tx.prepare("SELECT number FROM sets WHERE match_id = ? ORDER BY number")?;
            let mut candidate = 1;
            for taken in stmt.query_map([match_id], |r| r.get::<_, i64>(0))? {
                if taken? != candidate {
                    break;
                }
                candidate += 1;
            }
            candidate
        }
    };
    check_set_number(tx, match_id, number)?;
    let id: i64 = tx.query_row(
        "UPDATE set_id_sequence SET last_id = last_id + 1 WHERE singleton = 1 RETURNING last_id",
        [],
        |r| r.get(0),
    )?;
    tx.execute(
        "INSERT INTO sets(id, match_id, number) VALUES (?, ?, ?)",
        params![id, match_id, number],
    )?;
    assign_available_players(tx, match_id, id)?;
    tx.execute(
        "INSERT INTO entry_history(match_id, set_id, kind, set_number) VALUES (?, ?, 'set_created', ?)",
        params![match_id, id, number],
    )?;
    Ok(id)
}

fn assign_available_players(conn: &Connection, match_id: i64, set_id: i64) -> Result<()> {
    conn.execute(
        "INSERT INTO player_sets(set_id, match_id, player_id)
         SELECT ?1, match_id, player_id FROM match_roster WHERE match_id = ?2 AND available
         ON CONFLICT(set_id, player_id) DO NOTHING",
        params![set_id, match_id],
    )?;
    Ok(())
}
