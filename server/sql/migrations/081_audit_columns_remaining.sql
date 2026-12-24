-- Migration 081: add the missing created_by / updated_by audit columns.
-- Idempotent: each column is only added if it does not exist, and tables that
-- do not exist are skipped.

DROP PROCEDURE IF EXISTS add_audit_column;
DELIMITER //
CREATE PROCEDURE add_audit_column(IN tbl VARCHAR(64), IN col VARCHAR(64))
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl)
     AND NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col) THEN
    SET @ddl = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` INT NULL');
    PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
  END IF;
END//
DELIMITER ;

CALL add_audit_column('rmw_lots', 'updated_by');
CALL add_audit_column('rmw_pick_lists', 'updated_by');
CALL add_audit_column('batch_process_config', 'created_by');
CALL add_audit_column('stock_ledger_archive', 'updated_by');
CALL add_audit_column('warehouse_user_access', 'updated_by');
CALL add_audit_column('warehouse_bins', 'updated_by');
CALL add_audit_column('stock_ledger', 'updated_by');
CALL add_audit_column('payment_receipts', 'updated_by');
CALL add_audit_column('invoices', 'updated_by');
CALL add_audit_column('bom_versions', 'updated_by');

DROP PROCEDURE add_audit_column;
