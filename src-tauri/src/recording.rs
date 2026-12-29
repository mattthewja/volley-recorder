use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Participation {
    #[default]
    Unknown,
    Played,
    Dnp,
}

impl Participation {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unknown => "unknown",
            Self::Played => "played",
            Self::Dnp => "dnp",
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct PlayerStats {
    pub participation: Participation,
    pub notes: String,
    pub counts: BTreeMap<String, u32>,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Edit {
    Action {
        player_id: i64,
        counter: String,
    },
    AdjustCount {
        player_id: i64,
        counter: String,
        before: u32,
        after: u32,
    },
    Reclassify {
        player_id: i64,
        from: String,
        to: String,
        amount: u32,
    },
    Correct {
        entry_id: i64,
        player_id: i64,
        counter: String,
    },
    Participation {
        player_id: i64,
        before: Participation,
        after: Participation,
    },
    Notes {
        player_id: Option<i64>,
        before: String,
        after: String,
    },
    Undo {
        entry_id: i64,
    },
    Redo {
        entry_id: i64,
    },
}

#[derive(Clone, Deserialize, Serialize)]
pub struct CountChange {
    pub counter: String,
    pub before: u32,
    pub after: u32,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct PlayerChange {
    pub counts: Vec<CountChange>,
    pub participation: Option<[Participation; 2]>,
}

impl PlayerStats {
    pub fn count(&self, counter: &str) -> u32 {
        self.counts.get(counter).copied().unwrap_or_default()
    }

    pub fn set_count(&mut self, counter: &str, count: u32) -> Result<(), &'static str> {
        if count == 0 {
            self.counts.remove(counter);
        } else {
            if self.participation == Participation::Dnp {
                return Err(
                    "This player is marked DNP. Change participation before recording a count.",
                );
            }
            self.counts.insert(counter.to_owned(), count);
            self.participation = Participation::Played;
        }
        Ok(())
    }

    pub fn move_out(&mut self, counter: &str, amount: u32) -> Result<(), &'static str> {
        let count = self
            .count(counter)
            .checked_sub(amount)
            .ok_or("There are not enough counts in the source bin.")?;
        self.set_count(counter, count)
    }

    pub fn move_in(&mut self, counter: &str, amount: u32) -> Result<(), &'static str> {
        let count = self
            .count(counter)
            .checked_add(amount)
            .ok_or("The destination count would exceed the maximum.")?;
        self.set_count(counter, count)
    }

    pub fn changes_to(&self, after: &Self) -> PlayerChange {
        let counts = self
            .counts
            .keys()
            .chain(after.counts.keys())
            .collect::<std::collections::BTreeSet<_>>()
            .into_iter()
            .filter_map(|counter| {
                let before = self.count(counter);
                let after = after.count(counter);
                (before != after).then(|| CountChange {
                    counter: counter.clone(),
                    before,
                    after,
                })
            })
            .collect();
        PlayerChange {
            counts,
            participation: (self.participation != after.participation)
                .then_some([self.participation, after.participation]),
        }
    }
}

impl PlayerChange {
    pub fn reverse(&mut self) {
        for count in &mut self.counts {
            std::mem::swap(&mut count.before, &mut count.after);
        }
        if let Some(pair) = &mut self.participation {
            pair.swap(0, 1);
        }
    }

    pub fn is_empty(&self) -> bool {
        self.counts.is_empty() && self.participation.is_none()
    }
}
