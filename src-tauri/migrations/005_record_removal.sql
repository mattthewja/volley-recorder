ALTER TABLE players ADD COLUMN archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1));

-- A stale edit or removal must never address a replacement record.
CREATE TABLE directory_id_sequences (
    entity TEXT PRIMARY KEY CHECK (entity IN ('season', 'player', 'match')),
    last_id INTEGER NOT NULL CHECK (last_id >= 0)
) STRICT;
INSERT INTO directory_id_sequences
SELECT 'season', coalesce(max(id), 0) FROM seasons
UNION ALL SELECT 'player', coalesce(max(id), 0) FROM players
UNION ALL SELECT 'match', coalesce(max(id), 0) FROM matches;
