ALTER TABLE matches ADD COLUMN number INTEGER NOT NULL DEFAULT 1 CHECK (number > 0);
ALTER TABLE seasons ADD COLUMN last_match_number INTEGER NOT NULL DEFAULT 0;

WITH numbered AS (
    SELECT id, row_number() OVER (PARTITION BY season_id ORDER BY id) AS number FROM matches
)
UPDATE matches SET number = (SELECT numbered.number FROM numbered WHERE numbered.id = matches.id);

UPDATE seasons SET last_match_number = coalesce((
    SELECT max(number) FROM matches WHERE matches.season_id = seasons.id
), 0);

CREATE UNIQUE INDEX matches_season_number ON matches(season_id, number);
