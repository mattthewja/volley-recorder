CREATE TABLE team_roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (trim(name) <> '')
) STRICT;

INSERT INTO team_roles (name) VALUES
    ('A team starter'), ('A team sub'), ('B team starter'), ('B team sub');

-- The old shared catalog also accepted position labels in the team-role field.
-- Keep names used only as team roles; do not infer a team assignment from a position.
INSERT OR IGNORE INTO team_roles (name)
SELECT min(trim(assignment.team_role))
FROM season_roster AS assignment
WHERE trim(assignment.team_role) <> ''
  AND trim(assignment.team_role) COLLATE NOCASE NOT IN (
      'Setter', 'Outside hitter', 'Opposite hitter', 'Middle blocker',
      'Libero', 'Defensive specialist', 'Utility'
  )
  AND NOT EXISTS (SELECT 1 FROM players WHERE trim(preferred_position) = trim(assignment.team_role) COLLATE NOCASE)
  AND NOT EXISTS (SELECT 1 FROM season_roster AS member WHERE trim(member.position) = trim(assignment.team_role) COLLATE NOCASE)
  AND NOT EXISTS (SELECT 1 FROM match_roster WHERE trim(position) = trim(assignment.team_role) COLLATE NOCASE)
GROUP BY trim(assignment.team_role) COLLATE NOCASE;

UPDATE season_roster
SET team_role = (SELECT name FROM team_roles WHERE name = trim(season_roster.team_role))
WHERE team_role IS NOT NULL;

DELETE FROM roles
WHERE name IN ('Starter', 'Bench') OR name IN (SELECT name FROM team_roles);
