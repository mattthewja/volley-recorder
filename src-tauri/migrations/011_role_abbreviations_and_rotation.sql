ALTER TABLE roles ADD COLUMN short_name TEXT CHECK (short_name IS NULL OR trim(short_name) <> '');

UPDATE roles SET short_name = CASE name
    WHEN 'Setter' THEN 'S'
    WHEN 'Outside hitter' THEN 'OH'
    WHEN 'Opposite hitter' THEN 'OPP'
    WHEN 'Middle blocker' THEN 'MB'
    WHEN 'Libero' THEN 'L'
END WHERE name IN ('Setter', 'Outside hitter', 'Opposite hitter', 'Middle blocker', 'Libero');

CREATE UNIQUE INDEX roles_short_name ON roles(short_name COLLATE NOCASE) WHERE short_name IS NOT NULL;

ALTER TABLE lineup_snapshots ADD COLUMN rotated INTEGER NOT NULL DEFAULT 0
    CHECK (rotated IN (0, 1) AND (rotated = 0 OR kind = 'current'));
