import { Router } from 'express';
import * as ctrl from '../controllers/authController.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// Public routes
router.post('/login', ctrl.login);
router.post('/refresh', ctrl.refresh);
router.post('/2fa/verify', ctrl.verifyTwoFactorLogin);

// Protected routes
router.get('/me', requireAuth, ctrl.me);
router.post('/change-password', requireAuth, ctrl.changePassword);
router.post('/logout', requireAuth, ctrl.logout);
router.post('/2fa/setup', requireAuth, requireAdmin, ctrl.twoFactorSetup);
router.post('/2fa/enable', requireAuth, requireAdmin, ctrl.twoFactorEnable);
router.post('/2fa/disable', requireAuth, requireAdmin, ctrl.twoFactorDisable);
router.post('/2fa/backup-codes', requireAuth, requireAdmin, ctrl.twoFactorBackupCodes);
router.post('/2fa/reset/:userId', requireAuth, requireAdmin, ctrl.twoFactorAdminReset);

export default router;
