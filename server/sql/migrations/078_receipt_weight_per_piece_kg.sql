-- Material receipt items: total weight (kg) and per piece kg (= total weight / secondary UOM qty).
-- RM warehouse lots/pieces: per piece kg carried from the receipt.
-- Idempotent: safe to run multiple times.
SET @db := DATABASE();

SET @c := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='material_receipt_items' AND COLUMN_NAME='total_weight_kg');
SET @sql := IF(@c=0, 'ALTER TABLE material_receipt_items ADD COLUMN total_weight_kg DECIMAL(14,3) NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @c := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='material_receipt_items' AND COLUMN_NAME='per_piece_kg');
SET @sql := IF(@c=0, 'ALTER TABLE material_receipt_items ADD COLUMN per_piece_kg DECIMAL(14,3) NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @c := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='rmw_lots' AND COLUMN_NAME='per_piece_kg');
SET @sql := IF(@c=0, 'ALTER TABLE rmw_lots ADD COLUMN per_piece_kg DECIMAL(14,3) NULL', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @c := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='rmw_pieces' AND COLUMN_NAME='per_piece_kg');
SET @sql := IF(@c=0, 'ALTER TABLE rmw_pieces ADD COLUMN per_piece_kg DECIMAL(14,3) NULL AFTER sqft', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
