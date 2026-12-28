CREATE TABLE seasons (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL CHECK (trim(name) <> '')
) STRICT;

CREATE TABLE players (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL CHECK (trim(name) <> '')
) STRICT;

CREATE TABLE season_roster (
    season_id INTEGER NOT NULL REFERENCES seasons(id),
    player_id INTEGER NOT NULL REFERENCES players(id),
    PRIMARY KEY (season_id, player_id)
) STRICT;

CREATE TABLE matches (
    id INTEGER PRIMARY KEY,
    season_id INTEGER NOT NULL REFERENCES seasons(id),
    opponent TEXT NOT NULL CHECK (trim(opponent) <> ''),
    played_on TEXT
) STRICT;

CREATE TABLE match_roster (
    match_id INTEGER NOT NULL REFERENCES matches(id),
    player_id INTEGER NOT NULL REFERENCES players(id),
    PRIMARY KEY (match_id, player_id)
) STRICT;

CREATE TABLE sets (
    id INTEGER PRIMARY KEY,
    match_id INTEGER NOT NULL REFERENCES matches(id),
    number INTEGER NOT NULL CHECK (number > 0),
    notes TEXT NOT NULL DEFAULT '',
    UNIQUE (match_id, number),
    UNIQUE (id, match_id)
) STRICT;

CREATE TABLE player_sets (
    set_id INTEGER NOT NULL,
    match_id INTEGER NOT NULL,
    player_id INTEGER NOT NULL,
    participation TEXT NOT NULL DEFAULT 'unknown'
        CHECK (participation IN ('played', 'dnp', 'unknown')),
    notes TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (set_id, player_id),
    FOREIGN KEY (set_id, match_id) REFERENCES sets(id, match_id),
    FOREIGN KEY (match_id, player_id) REFERENCES match_roster(match_id, player_id)
) STRICT;

-- Absent cells represent zero. Only raw counts are persisted.
CREATE TABLE player_counts (
    set_id INTEGER NOT NULL,
    player_id INTEGER NOT NULL,
    counter TEXT NOT NULL CHECK (counter IN (
        'is_k', 'is_c', 'is_e', 'oos_k', 'oos_c', 'oos_e', 'unk_k', 'unk_c', 'unk_e',
        'ace', 's1', 's2', 's3', 'serve_error', 'r0', 'r1', 'r2', 'r3',
        'assist', 'setting_error', 'dig_success', 'dig_error',
        'block_kill', 'block_nonkill', 'block_assist', 'block_touch', 'block_error'
    )),
    count INTEGER NOT NULL CHECK (count BETWEEN 1 AND 4294967295),
    PRIMARY KEY (set_id, player_id, counter),
    FOREIGN KEY (set_id, player_id) REFERENCES player_sets(set_id, player_id)
) STRICT;

CREATE TABLE shortcuts (
    counter TEXT PRIMARY KEY,
    key TEXT NOT NULL UNIQUE
) STRICT;
