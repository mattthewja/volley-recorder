CREATE TABLE season_roster_order (
    season_id INTEGER NOT NULL,
    player_id INTEGER NOT NULL,
    sort_index INTEGER NOT NULL CHECK (sort_index >= 0),
    PRIMARY KEY (season_id, player_id),
    UNIQUE (season_id, sort_index),
    FOREIGN KEY (season_id, player_id) REFERENCES season_roster(season_id, player_id) ON DELETE CASCADE
) STRICT;
