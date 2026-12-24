-- Migration 080: Two-factor authentication (TOTP authenticator app)
-- Idempotent: safe to run multiple times.

SET @db := DATABASE();

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='users' AND COLUMN_NAME='totp_secret');
SET @sql := IF(@c=0, 'ALTER TABLE users ADD COLUMN totp_secret VARCHAR(255) NULL', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='users' AND COLUMN_NAME='totp_enabled');
SET @sql := IF(@c=0, 'ALTER TABLE users ADD COLUMN totp_enabled TINYINT(1) NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- Last accepted time-step, to reject re-use of the same code.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='users' AND COLUMN_NAME='totp_last_step');
SET @sql := IF(@c=0, 'ALTER TABLE users ADD COLUMN totp_last_step BIGINT NULL', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS user_backup_codes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  code_hash VARCHAR(100) NOT NULL,
  used_at TIMESTAMP NULL,
  INDEX idx_ubc_user (user_id)
);

CREATE TABLE IF NOT EXISTS two_factor_attempts (
  user_id INT PRIMARY KEY,
  failed_count INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL
);
