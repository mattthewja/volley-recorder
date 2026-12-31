CREATE TABLE year_options (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (trim(name) <> '')
) STRICT;

INSERT INTO year_options (name) VALUES
    ('First year'), ('Second year'), ('Third year'), ('Fourth year'), ('4+');

-- Normalize clear equivalents without guessing what other labels mean.
UPDATE season_roster SET year = CASE lower(trim(year))
    WHEN 'first year' THEN 'First year'
    WHEN 'year 1' THEN 'First year'
    WHEN '1st year' THEN 'First year'
    WHEN 'second year' THEN 'Second year'
    WHEN 'year 2' THEN 'Second year'
    WHEN '2nd year' THEN 'Second year'
    WHEN 'third year' THEN 'Third year'
    WHEN 'year 3' THEN 'Third year'
    WHEN '3rd year' THEN 'Third year'
    WHEN 'fourth year' THEN 'Fourth year'
    WHEN 'year 4' THEN 'Fourth year'
    WHEN '4th year' THEN 'Fourth year'
    WHEN '4+' THEN '4+'
    ELSE year
END
WHERE year IS NOT NULL;
