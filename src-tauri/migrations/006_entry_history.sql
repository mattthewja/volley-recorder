ALTER TABLE entry_history RENAME TO old_entry_history;
CREATE TABLE entry_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER NOT NULL REFERENCES matches(id),
    set_id INTEGER,
    kind TEXT NOT NULL,
    set_number INTEGER NOT NULL,
    new_number INTEGER,
    committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    related_id INTEGER REFERENCES entry_history(id) ON DELETE SET NULL,
    undone INTEGER NOT NULL DEFAULT 0 CHECK (undone IN (0, 1)),
    FOREIGN KEY (set_id, match_id) REFERENCES sets(id, match_id) ON DELETE CASCADE
) STRICT;
INSERT INTO entry_history (id, match_id, set_id, kind, set_number, new_number, committed_at)
SELECT id, match_id, set_id, kind, set_number, new_number, committed_at FROM old_entry_history;
DROP TABLE old_entry_history;
CREATE INDEX entry_history_match_order ON entry_history(match_id, id);
CREATE INDEX entry_history_set ON entry_history(set_id, match_id);
CREATE INDEX entry_history_related ON entry_history(related_id);

-- A shared correction can keep one player's changes when the other is deleted.
-- The remaining NULL side carries no identifying or statistical data.
CREATE TABLE entry_history_players (
    entry_id INTEGER NOT NULL REFERENCES entry_history(id) ON DELETE CASCADE,
    slot INTEGER NOT NULL,
    player_id INTEGER REFERENCES players(id),
    changes TEXT,
    CHECK ((player_id IS NULL) = (changes IS NULL)),
    PRIMARY KEY (entry_id, slot)
) STRICT;
CREATE INDEX entry_history_player ON entry_history_players(player_id);
