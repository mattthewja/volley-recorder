CREATE TABLE lineup_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    set_id INTEGER NOT NULL REFERENCES sets(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('current', 'starting', 'copy', 'availability')),
    saved_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE INDEX lineup_snapshots_by_set ON lineup_snapshots(set_id, id DESC);

CREATE TABLE lineup_positions (
    snapshot_id INTEGER NOT NULL REFERENCES lineup_snapshots(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 6),
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    PRIMARY KEY (snapshot_id, position),
    UNIQUE (snapshot_id, player_id)
) STRICT;

CREATE INDEX lineup_positions_by_player ON lineup_positions(player_id);
