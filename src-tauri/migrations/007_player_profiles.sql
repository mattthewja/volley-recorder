-- Preserve existing display names without guessing how to split them.
ALTER TABLE players RENAME COLUMN name TO first_name;
ALTER TABLE players ADD COLUMN middle_name TEXT;
ALTER TABLE players ADD COLUMN last_name TEXT;
ALTER TABLE players ADD COLUMN preferred_position TEXT;
ALTER TABLE players ADD COLUMN name TEXT GENERATED ALWAYS AS (
    first_name || coalesce(' ' || middle_name, '') || coalesce(' ' || last_name, '')
) VIRTUAL;
