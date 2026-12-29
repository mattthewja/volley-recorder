ALTER TABLE lineup_snapshots ADD COLUMN before_swap_id INTEGER
    REFERENCES lineup_snapshots(id) ON DELETE SET NULL;

ALTER TABLE roles ADD COLUMN color TEXT NOT NULL DEFAULT '#64748b'
    CHECK (color GLOB '#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]');

UPDATE roles SET color = CASE name
    WHEN 'Setter' THEN '#2563eb'
    WHEN 'Opposite hitter' THEN '#7c3aed'
    WHEN 'Outside hitter' THEN '#ea580c'
    WHEN 'Libero' THEN '#dc2626'
    WHEN 'Middle blocker' THEN '#16a34a'
END WHERE name IN ('Setter', 'Opposite hitter', 'Outside hitter', 'Libero', 'Middle blocker');
