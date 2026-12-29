DELETE FROM entry_history
WHERE related_id IN (SELECT id FROM entry_history WHERE kind = 'reclassify');

DELETE FROM entry_history WHERE kind = 'reclassify';
