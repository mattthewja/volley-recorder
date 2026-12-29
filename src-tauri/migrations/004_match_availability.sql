-- Retain match roster rows as anchors for previously recorded player sets.
ALTER TABLE match_roster ADD COLUMN available INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0, 1));
