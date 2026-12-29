ALTER TABLE matches ADD COLUMN track_results INTEGER NOT NULL DEFAULT 1 CHECK (track_results IN (0, 1));
ALTER TABLE matches ADD COLUMN completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1));
ALTER TABLE matches ADD COLUMN wins_override INTEGER CHECK (wins_override >= 0);
ALTER TABLE matches ADD COLUMN losses_override INTEGER CHECK (losses_override >= 0);
ALTER TABLE matches ADD COLUMN outcome_override TEXT CHECK (outcome_override IN ('won', 'lost', 'tied'));

ALTER TABLE sets ADD COLUMN team_score INTEGER CHECK (team_score >= 0);
ALTER TABLE sets ADD COLUMN opponent_score INTEGER CHECK (opponent_score >= 0);
ALTER TABLE sets ADD COLUMN outcome_override TEXT CHECK (outcome_override IN ('won', 'lost'));

CREATE VIEW set_results AS
SELECT s.*,
    CASE WHEN m.track_results AND s.completed THEN
        coalesce(s.outcome_override, CASE
            WHEN s.team_score > s.opponent_score THEN 'won'
            WHEN s.team_score < s.opponent_score THEN 'lost'
        END)
    END AS outcome
FROM sets s JOIN matches m ON m.id = s.match_id;

CREATE VIEW match_results AS
WITH tallies AS (
    SELECT match_id, count(*) AS sets,
        count(outcome) AS decided,
        count(CASE WHEN outcome = 'won' THEN 1 END) AS wins,
        count(CASE WHEN outcome = 'lost' THEN 1 END) AS losses
    FROM set_results GROUP BY match_id
), results AS (
    SELECT m.*,
        CASE WHEN t.sets = t.decided THEN t.wins END AS calculated_wins,
        CASE WHEN t.sets = t.decided THEN t.losses END AS calculated_losses
    FROM matches m LEFT JOIN tallies t ON t.match_id = m.id
)
SELECT results.*,
    CASE WHEN track_results AND completed THEN
        coalesce(outcome_override, CASE
            WHEN coalesce(wins_override, calculated_wins) > coalesce(losses_override, calculated_losses) THEN 'won'
            WHEN coalesce(wins_override, calculated_wins) < coalesce(losses_override, calculated_losses) THEN 'lost'
            WHEN coalesce(wins_override, calculated_wins) = coalesce(losses_override, calculated_losses) THEN 'tied'
        END)
    END AS outcome
FROM results;

CREATE TABLE preferences (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    value TEXT NOT NULL
) STRICT;

CREATE TABLE roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (trim(name) <> '')
) STRICT;
INSERT INTO roles(name) VALUES ('Setter'), ('Outside hitter'), ('Opposite hitter'), ('Middle blocker'),
    ('Libero'), ('Defensive specialist'), ('Utility'), ('Starter'), ('Bench');
INSERT OR IGNORE INTO roles(name)
SELECT trim(preferred_position) FROM players WHERE trim(preferred_position) <> ''
UNION
SELECT trim(position) FROM season_roster WHERE trim(position) <> ''
UNION
SELECT trim(team_role) FROM season_roster WHERE trim(team_role) <> '';
