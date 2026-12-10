-- Location / Rack: total standard weight in kgs.
-- Idempotent: safe to run multiple times.
SET @db := DATABASE();
SET @c := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='location_racks' AND COLUMN_NAME='total_std_weight_kg');
SET @sql := IF(@c=0, 'ALTER TABLE location_racks ADD COLUMN total_std_weight_kg DECIMAL(14,3) NULL AFTER warehouse_id', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
