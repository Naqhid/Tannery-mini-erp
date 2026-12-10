-- RM warehouse pieces: dispatched identification flag (0 = not dispatched, 1 = dispatched)
-- Idempotent: safe to run multiple times.
SET @db := DATABASE();
SET @c := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA=@db AND TABLE_NAME='rmw_pieces' AND COLUMN_NAME='dispatched');
SET @sql := IF(@c=0,
  'ALTER TABLE rmw_pieces ADD COLUMN dispatched TINYINT(1) NOT NULL DEFAULT 0 AFTER picked, ADD KEY idx_rmw_piece_dispatched (dispatched)',
  'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- Backfill from existing status
UPDATE rmw_pieces SET dispatched = 1 WHERE status = 'Dispatched' AND dispatched = 0;
