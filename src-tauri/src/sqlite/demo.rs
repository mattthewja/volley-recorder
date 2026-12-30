use std::{collections::BTreeSet, io::ErrorKind, path::Path};

use crate::recording::{Edit, Participation};

use super::{
    find_set, lineups::LineupEdit, DirectoryChange, LineupChange, PlayerProfile, Result,
    RosterDetails, SetChange, SetLineup, Setup, Store,
};

pub const APP_IDENTIFIERS: [&str; 2] = ["app.volleyrecorder.demo", "app.volleyrecorder.sandbox"];

const PLAYERS: [(&str, &str, &str, &str, &str, &str); 10] = [
    (
        "Alex",
        "Morgan",
        "2",
        "Setter",
        "A team starter",
        "Third year",
    ),
    (
        "Ben",
        "Carter",
        "5",
        "Outside hitter",
        "A team starter",
        "Fourth year",
    ),
    (
        "Chris",
        "Lee",
        "7",
        "Outside hitter",
        "A team starter",
        "Second year",
    ),
    (
        "Daniel",
        "Brooks",
        "9",
        "Opposite hitter",
        "A team starter",
        "Third year",
    ),
    (
        "Ethan",
        "Reed",
        "11",
        "Middle blocker",
        "A team starter",
        "Fourth year",
    ),
    (
        "Felix",
        "Nguyen",
        "12",
        "Middle blocker",
        "A team starter",
        "Second year",
    ),
    (
        "Gabe",
        "Miller",
        "14",
        "Libero",
        "A team starter",
        "Third year",
    ),
    (
        "Henry",
        "Park",
        "16",
        "Outside hitter",
        "A team sub",
        "Second year",
    ),
    (
        "Isaac",
        "Rivera",
        "18",
        "Middle blocker",
        "B team starter",
        "First year",
    ),
    (
        "Jack",
        "Wilson",
        "21",
        "Outside hitter",
        "B team sub",
        "First year",
    ),
];

const MATCHES: [(&str, &str, &[[u32; 2]]); 3] = [
    (
        "Creekside Club",
        "2027-02-06",
        &[[25, 20], [25, 21], [25, 18]],
    ),
    (
        "Lakeview Volleyball",
        "2027-02-13",
        &[[21, 25], [25, 23], [22, 25], [23, 25]],
    ),
    (
        "Westfield Club",
        "2027-02-27",
        &[[25, 22], [20, 25], [26, 24], [22, 25], [15, 12]],
    ),
];

pub fn seed_if_missing(path: &Path) -> Result<()> {
    if path.exists() {
        return Ok(());
    }
    let folder = path
        .parent()
        .ok_or("The demo database needs an app-data folder.")?;
    let staged = tempfile::NamedTempFile::new_in(folder)?;
    let mut store = Store::open(staged.path())?;
    populate(&mut store)?;
    drop(store);
    // A failed seed never becomes the demo database. A second launch can use the first copy.
    match staged.persist_noclobber(path) {
        Ok(_) => Ok(()),
        Err(error) if error.error.kind() == ErrorKind::AlreadyExists => Ok(()),
        Err(error) => Err(error.into()),
    }
}

fn populate(store: &mut Store) -> Result<()> {
    let season = store.setup(Setup::Season {
        name: "Spring 2027".into(),
        start_date: "2027-01-11".into(),
    })?;
    let mut players = Vec::new();
    for (first, last, jersey, position, team_role, year) in PLAYERS {
        let player = store.setup(Setup::Player {
            season_id: Some(season),
            profile: PlayerProfile {
                first_name: first.into(),
                last_name: Some(last.into()),
                preferred_position: Some(position.into()),
                ..PlayerProfile::default()
            },
        })?;
        store.change_directory(DirectoryChange::Membership {
            player_id: player,
            season_id: season,
            details: RosterDetails {
                jersey: Some(jersey.into()),
                position: Some(position.into()),
                team_role: Some(team_role.into()),
                year: Some(year.into()),
            },
        })?;
        players.push(player);
    }
    let mut rng = FixtureRng(20270206);
    for (opponent, date, scores) in MATCHES {
        let first = store.setup(Setup::Match {
            season_id: season,
            opponent: opponent.into(),
            played_on: Some(date.into()),
            player_ids: players.clone(),
            track_results: Some(true),
        })?;
        let match_id = find_set(&store.0, first)?.match_id;
        for (index, &score) in scores.iter().enumerate() {
            let set_id = if index == 0 {
                first
            } else {
                store.setup(Setup::Set {
                    match_id,
                    number: None,
                })?
            };
            record_set(store, &mut rng, set_id, &players, score, index)?;
        }
        store.change_match_result(serde_json::from_value(serde_json::json!({
            "match_id": match_id, "completed": true, "track_results": true,
        }))?)?;
    }
    store.setup(Setup::Match {
        season_id: season,
        opponent: "Intrasquad scrimmage".into(),
        played_on: None,
        player_ids: players,
        track_results: Some(true),
    })?;
    Ok(())
}

struct FixtureRng(u32);

impl FixtureRng {
    fn draw(&mut self, limit: u32) -> u32 {
        self.0 = self.0.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        self.0.rotate_right(8) % limit
    }

    fn pick<T: Copy>(&mut self, choices: &[T]) -> T {
        choices[self.draw(choices.len() as u32) as usize]
    }
}

fn action(store: &mut Store, set_id: i64, player_id: i64, counter: &str) -> Result<i64> {
    store
        .edit(
            set_id,
            Edit::Action {
                player_id,
                counter: counter.into(),
            },
        )?
        .entry_id
        .ok_or_else(|| "Demo action did not create a recording entry.".into())
}

fn participation(
    store: &mut Store,
    set_id: i64,
    player_id: i64,
    after: Participation,
) -> Result<()> {
    store.edit(
        set_id,
        Edit::Participation {
            player_id,
            before: Participation::Unknown,
            after,
        },
    )?;
    Ok(())
}

fn apply_lineup(
    store: &mut Store,
    set_id: i64,
    revision: i64,
    edit: LineupEdit,
) -> Result<SetLineup> {
    store.change_lineup(LineupChange {
        set_id,
        revision,
        edit,
    })
}

fn record_set(
    store: &mut Store,
    rng: &mut FixtureRng,
    set_id: i64,
    players: &[i64],
    score: [u32; 2],
    index: usize,
) -> Result<()> {
    let mut floor = [
        players[0], players[1], players[4], players[3], players[5], players[2],
    ];
    let mut lineup = apply_lineup(
        store,
        set_id,
        0,
        LineupEdit::Current {
            positions: floor.map(Some),
        },
    )?;
    let mut played = BTreeSet::from(floor);
    for &player in &played {
        participation(store, set_id, player, Participation::Played)?;
    }

    // The first pass is credited to the wrong player, then corrected, undone, and redone.
    let entry = action(store, set_id, players[2], "r2")?;
    let correction = store
        .edit(
            set_id,
            Edit::Correct {
                entry_id: entry,
                player_id: players[1],
                counter: "r2".into(),
            },
        )?
        .entry_id
        .ok_or("Demo correction did not create a recording entry.")?;
    store.edit(
        set_id,
        Edit::Undo {
            entry_id: correction,
        },
    )?;
    store.edit(
        set_id,
        Edit::Redo {
            entry_id: correction,
        },
    )?;

    let winning_side = score[0] > score[1];
    let mut remaining = score;
    // Reserve the closing point, or two points after reaching 24–24.
    let winner = usize::from(!winning_side);
    remaining[winner] -= if score.contains(&26) { 2 } else { 1 };
    let rally_count = score[0] + score[1];
    let mut serving = false;
    for rally in 0..rally_count {
        if rally == rally_count / 3 || (index % 2 == 1 && rally == rally_count * 2 / 3) {
            let (outgoing, incoming) = if rally == rally_count / 3 {
                (players[5], players[6])
            } else {
                let bench = if index == 3 { players[9] } else { players[7] };
                (players[2], bench)
            };
            if let Some(position) = floor.iter().position(|&id| id == outgoing) {
                floor[position] = incoming;
                lineup = apply_lineup(
                    store,
                    set_id,
                    lineup.revision,
                    LineupEdit::Current {
                        positions: floor.map(Some),
                    },
                )?;
                if played.insert(incoming) {
                    participation(store, set_id, incoming, Participation::Played)?;
                }
            }
        }
        let unplayed = remaining[0] + remaining[1];
        let won = if unplayed == 0 {
            winning_side
        } else {
            let side = usize::from(rng.draw(unplayed) >= remaining[0]);
            remaining[side] -= 1;
            side == 0
        };
        record_rally(
            store,
            rng,
            set_id,
            &floor,
            players,
            Rally {
                serving,
                won,
                first: rally == 0,
            },
        )?;
        if won && !serving {
            floor.rotate_left(1);
            lineup = apply_lineup(store, set_id, lineup.revision, LineupEdit::Rotate)?;
        }
        serving = won;
    }

    for &player in players {
        if !played.contains(&player) {
            participation(store, set_id, player, Participation::Dnp)?;
        }
    }
    store.edit(
        set_id,
        Edit::Notes {
            player_id: None,
            before: String::new(),
            after: if score[0] > score[1] {
                "Stayed patient in transition and closed out the set.".into()
            } else {
                "Serve receive was under pressure late in the set.".into()
            },
        },
    )?;
    store.change_set(SetChange::Result {
        set_id,
        score: Some(score),
        outcome: None,
    })?;
    store.change_set(SetChange::Complete {
        set_id,
        completed: true,
    })
}

struct Rally {
    serving: bool,
    won: bool,
    first: bool,
}

fn record_rally(
    store: &mut Store,
    rng: &mut FixtureRng,
    set_id: i64,
    floor: &[i64; 6],
    players: &[i64],
    rally: Rally,
) -> Result<()> {
    let Rally {
        serving,
        won,
        first,
    } = rally;
    let setter = players[0];
    let libero = players[6];
    if serving {
        let serve = match (won, rng.draw(10)) {
            (true, 0) => "ace",
            (false, 0 | 1) => "serve_error",
            (_, 2..=4) => "s1",
            (_, 5..=7) => "s2",
            _ => "s3",
        };
        action(store, set_id, floor[0], serve)?;
        if matches!(serve, "ace" | "serve_error") {
            return Ok(());
        }
    } else if !first {
        let pass = if !won && rng.draw(12) == 0 {
            "r0"
        } else {
            rng.pick(&["r1", "r2", "r2", "r3"])
        };
        action(store, set_id, rng.pick(floor), pass)?;
        if pass == "r0" {
            return Ok(());
        }
    }

    let hitters: Vec<_> = floor
        .iter()
        .copied()
        .filter(|&id| id != setter && id != libero)
        .collect();
    let hitter = rng.pick(&hitters);
    if won && serving && rng.draw(7) == 0 {
        action(store, set_id, hitter, "block_kill")?;
    } else if won {
        if rng.draw(3) == 0 {
            action(store, set_id, rng.pick(floor), "dig_success")?;
        }
        if rng.draw(5) != 0 {
            action(store, set_id, setter, "assist")?;
        }
        action(
            store,
            set_id,
            hitter,
            rng.pick(&["is_k", "is_k", "oos_k", "unk_k"]),
        )?;
    } else {
        let (player, counter) = match rng.draw(6) {
            0 => (hitter, "is_e"),
            1 => (hitter, "oos_e"),
            2 => (rng.pick(floor), "dig_error"),
            3 => (setter, "setting_error"),
            _ => (hitter, "oos_c"),
        };
        action(store, set_id, player, counter)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn demo_replays_saved_actions_and_keeps_practice_changes_on_reopen() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("volley.sqlite3");
        seed_if_missing(&path).unwrap();
        let mut store = Store::open(&path).unwrap();
        let overview = store.overview().unwrap();
        assert_eq!(overview.seasons[0].name, "Spring 2027");
        assert_eq!(overview.players.len(), 10);
        let assignments: BTreeSet<_> = overview
            .memberships
            .iter()
            .filter_map(|row| row.details.team_role.as_deref())
            .collect();
        assert_eq!(
            assignments,
            BTreeSet::from([
                "A team starter",
                "A team sub",
                "B team starter",
                "B team sub"
            ])
        );
        assert_eq!(overview.matches.len(), 4);
        assert_eq!(overview.sets.iter().filter(|set| set.completed).count(), 12);

        for (opponent, _, scores) in MATCHES {
            let match_id = overview
                .matches
                .iter()
                .find(|record| record.opponent == opponent)
                .unwrap()
                .id;
            let review = store.review_match(match_id).unwrap();
            assert_eq!(
                review
                    .sets
                    .iter()
                    .map(|record| record.set.score.unwrap())
                    .collect::<Vec<_>>(),
                scores
            );
            for kind in ["action", "correct", "undo", "redo"] {
                assert!(review.history.iter().any(|entry| entry.kind == kind));
            }
            for record in &review.sets {
                let team_points: u32 = record
                    .recording
                    .players
                    .iter()
                    .map(|player| {
                        ["ace", "block_kill", "is_k", "oos_k", "unk_k"]
                            .into_iter()
                            .map(|counter| player.stats.count(counter))
                            .sum::<u32>()
                    })
                    .sum();
                assert_eq!(team_points, record.set.score.unwrap()[0]);
                for (name, expected) in [
                    ("Gabe Miller", Participation::Played),
                    ("Isaac Rivera", Participation::Dnp),
                ] {
                    let player = record
                        .recording
                        .players
                        .iter()
                        .find(|player| player.name == name)
                        .unwrap();
                    assert_eq!(player.stats.participation, expected);
                }
            }
        }

        let practice = overview
            .matches
            .iter()
            .find(|record| record.opponent == "Intrasquad scrimmage")
            .unwrap()
            .id;
        let practice_set = store.open_recording(practice, None).unwrap().unwrap();
        assert!(!practice_set.set.completed);
        assert!(store
            .recent_history(practice_set.set.id)
            .unwrap()
            .is_empty());
        action(
            &mut store,
            practice_set.set.id,
            overview.players[0].id,
            "ace",
        )
        .unwrap();
        drop(store);

        seed_if_missing(&path).unwrap();
        let reopened = Store::open(&path).unwrap();
        assert_eq!(reopened.overview().unwrap().matches.len(), 4);
        assert_eq!(
            reopened.recent_history(practice_set.set.id).unwrap().len(),
            1
        );
    }
}
