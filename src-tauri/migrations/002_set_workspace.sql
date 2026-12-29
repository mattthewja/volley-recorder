ALTER TABLE sets ADD COLUMN completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1));

-- Public set numbers can be reused. Committed set identities cannot.
CREATE TABLE set_id_sequence (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    last_id INTEGER NOT NULL
) STRICT;
INSERT INTO set_id_sequence SELECT 1, coalesce(max(id), 0) FROM sets;

CREATE TABLE last_opened_sets (
    match_id INTEGER PRIMARY KEY REFERENCES matches(id),
    set_id INTEGER NOT NULL,
    FOREIGN KEY (set_id, match_id) REFERENCES sets(id, match_id) ON DELETE CASCADE
) STRICT;

-- Match-level deletion receipts have no set ID. Other entries belong to the
-- live set and are erased with it. Version 1 rows do not get synthetic entries.
CREATE TABLE entry_history (
    id INTEGER PRIMARY KEY,
    match_id INTEGER NOT NULL REFERENCES matches(id),
    set_id INTEGER,
    kind TEXT NOT NULL,
    set_number INTEGER NOT NULL,
    new_number INTEGER,
    committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (set_id, match_id) REFERENCES sets(id, match_id) ON DELETE CASCADE
) STRICT;
CREATE INDEX entry_history_match_order ON entry_history(match_id, id);
CREATE INDEX entry_history_set ON entry_history(set_id, match_id);
