import pool from '../config/db.js';
import { hashPassword, comparePassword } from '../middleware/auth.js';
import {
  generateSecret, verifyTotp, buildQr, encryptSecret, decryptSecret,
  generateBackupCodes, normalizeBackupCode,
} from '../services/twoFactor.js';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

async function getUser(userId) {
  const [rows] = await pool.query(
    'SELECT id, username, totp_secret, totp_enabled, totp_last_step FROM users WHERE id = ?',
    [userId]
  );
  return rows[0] || null;
}

async function isLocked(userId) {
  const [rows] = await pool.query(
    'SELECT locked_until FROM two_factor_attempts WHERE user_id = ? AND locked_until > NOW()',
    [userId]
  );
  return rows.length > 0;
}

async function recordFailure(userId) {
  await pool.query(
    `INSERT INTO two_factor_attempts (user_id, failed_count) VALUES (?, 1)
     ON DUPLICATE KEY UPDATE failed_count = failed_count + 1`,
    [userId]
  );
  await pool.query(
    `UPDATE two_factor_attempts
        SET locked_until = DATE_ADD(NOW(), INTERVAL ? MINUTE), failed_count = 0
      WHERE user_id = ? AND failed_count >= ?`,
    [LOCK_MINUTES, userId, MAX_FAILED]
  );
}

async function clearFailures(userId) {
  await pool.query('DELETE FROM two_factor_attempts WHERE user_id = ?', [userId]);
}

async function saveBackupCodes(userId) {
  const codes = generateBackupCodes(10);
  await pool.query('DELETE FROM user_backup_codes WHERE user_id = ?', [userId]);
  for (const c of codes) {
    await pool.query('INSERT INTO user_backup_codes (user_id, code_hash) VALUES (?, ?)', [userId, hashPassword(normalizeBackupCode(c))]);
  }
  return codes;
}

/** Verify an authenticator code, or an unused backup code, for a user. */
export async function verifyUserCode(userId, code) {
  if (await isLocked(userId)) {
    return { ok: false, error: `Too many attempts. Try again in ${LOCK_MINUTES} minutes.` };
  }
  const user = await getUser(userId);
  if (!user || !user.totp_secret) return { ok: false, error: 'Two-factor authentication is not set up' };

  const secret = decryptSecret(user.totp_secret);
  const step = verifyTotp(secret, code);
  if (step !== null) {
    // Reject re-use of a code that was already accepted.
    if (user.totp_last_step !== null && Number(user.totp_last_step) >= step) {
      await recordFailure(userId);
      return { ok: false, error: 'This code was already used. Wait for the next one.' };
    }
    await pool.query('UPDATE users SET totp_last_step = ? WHERE id = ?', [step, userId]);
    await clearFailures(userId);
    return { ok: true };
  }

  const normalized = normalizeBackupCode(code);
  if (normalized.length === 10) {
    const [codes] = await pool.query('SELECT id, code_hash FROM user_backup_codes WHERE user_id = ? AND used_at IS NULL', [userId]);
    for (const row of codes) {
      if (comparePassword(normalized, row.code_hash)) {
        await pool.query('UPDATE user_backup_codes SET used_at = NOW() WHERE id = ?', [row.id]);
        await clearFailures(userId);
        return { ok: true, usedBackupCode: true };
      }
    }
  }

  await recordFailure(userId);
  return { ok: false, error: 'Invalid code' };
}

export async function beginSetup(userId) {
  const user = await getUser(userId);
  if (!user) return { success: false, error: 'User not found' };
  if (user.totp_enabled) return { success: false, error: 'Two-factor authentication is already enabled' };

  const secret = generateSecret();
  await pool.query('UPDATE users SET totp_secret = ?, totp_last_step = NULL WHERE id = ?', [encryptSecret(secret), userId]);
  const { qrDataUrl } = await buildQr(user.username, secret);
  return { success: true, secret, qrDataUrl };
}

export async function confirmSetup(userId, code) {
  const user = await getUser(userId);
  if (!user || !user.totp_secret) return { success: false, error: 'Start setup first' };
  if (user.totp_enabled) return { success: false, error: 'Two-factor authentication is already enabled' };
  if (await isLocked(userId)) return { success: false, error: `Too many attempts. Try again in ${LOCK_MINUTES} minutes.` };

  const step = verifyTotp(decryptSecret(user.totp_secret), code);
  if (step === null) {
    await recordFailure(userId);
    return { success: false, error: 'Invalid code. Check the time on your phone and try again.' };
  }
  await clearFailures(userId);
  await pool.query('UPDATE users SET totp_enabled = 1, totp_last_step = ? WHERE id = ?', [step, userId]);
  const backupCodes = await saveBackupCodes(userId);
  return { success: true, backupCodes };
}

export async function disableTwoFactor(userId, code) {
  const check = await verifyUserCode(userId, code);
  if (!check.ok) return { success: false, error: check.error };
  await resetTwoFactor(userId);
  return { success: true };
}

/** Remove 2FA from a user (also used by admin reset for lost phones). */
export async function resetTwoFactor(userId) {
  await pool.query('UPDATE users SET totp_enabled = 0, totp_secret = NULL, totp_last_step = NULL WHERE id = ?', [userId]);
  await pool.query('DELETE FROM user_backup_codes WHERE user_id = ?', [userId]);
  await clearFailures(userId);
}

export async function regenerateBackupCodes(userId, code) {
  const check = await verifyUserCode(userId, code);
  if (!check.ok) return { success: false, error: check.error };
  return { success: true, backupCodes: await saveBackupCodes(userId) };
}
