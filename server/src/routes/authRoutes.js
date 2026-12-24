import { Router } from 'express';
import * as ctrl from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Public routes
router.post('/login', ctrl.login);
router.post('/refresh', ctrl.refresh);
router.post('/2fa/verify', ctrl.verifyTwoFactorLogin);

// Protected routes
router.get('/me', requireAuth, ctrl.me);
router.post('/change-password', requireAuth, ctrl.changePassword);
router.post('/logout', requireAuth, ctrl.logout);
router.post('/2fa/setup', requireAuth, ctrl.twoFactorSetup);
router.post('/2fa/enable', requireAuth, ctrl.twoFactorEnable);
router.post('/2fa/disable', requireAuth, ctrl.twoFactorDisable);
router.post('/2fa/backup-codes', requireAuth, ctrl.twoFactorBackupCodes);
router.post('/2fa/reset/:userId', requireAuth, ctrl.twoFactorAdminReset);

export default router;
