ALTER TABLE seasons ADD COLUMN start_date TEXT NOT NULL
    CHECK (date(start_date, '+0 days') IS start_date AND start_date >= '0001-01-01');

ALTER TABLE players ADD COLUMN notes TEXT NOT NULL DEFAULT '';

ALTER TABLE season_roster ADD COLUMN jersey TEXT;
ALTER TABLE season_roster ADD COLUMN position TEXT;
ALTER TABLE season_roster ADD COLUMN team_role TEXT;
ALTER TABLE season_roster ADD COLUMN year TEXT;

ALTER TABLE match_roster ADD COLUMN jersey TEXT;
ALTER TABLE match_roster ADD COLUMN position TEXT;
