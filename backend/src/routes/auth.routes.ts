import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { authRateLimiter, signupRateLimiter, suspiciousIpGuard } from '../middleware/rate-limit.middleware';

const router = Router();

router.get('/challenge', (req, res) => authController.issueChallenge(req, res));

router.post('/signup', signupRateLimiter, suspiciousIpGuard, (req, res) => authController.signup(req, res));
router.post('/login', authRateLimiter, suspiciousIpGuard, (req, res) => authController.login(req, res));
router.post('/mfa/verify', authRateLimiter, suspiciousIpGuard, (req, res) => authController.mfaVerifyChallenge(req, res));
router.post('/forgot-password', authRateLimiter, suspiciousIpGuard, (req, res) => authController.forgotPassword(req, res));
router.post('/reset-password', authRateLimiter, suspiciousIpGuard, (req, res) => authController.resetPassword(req, res));
router.post('/google', authRateLimiter, suspiciousIpGuard, (req, res) => authController.googleAuth(req, res));
router.post('/phone/send-otp', authRateLimiter, suspiciousIpGuard, (req, res) => authController.sendPhoneOtp(req, res));
router.post('/phone/verify-otp', authRateLimiter, suspiciousIpGuard, (req, res) => authController.verifyPhoneOtp(req, res));
router.post('/workstation-session', authRateLimiter, suspiciousIpGuard, (req, res) => authController.workstationSession(req, res));
router.post('/demo-session', authRateLimiter, suspiciousIpGuard, (req, res) => authController.demoSession(req, res));
router.post('/demo-reset', requireAuth, authRateLimiter, (req, res) => authController.demoReset(req, res));
router.post('/logout', (req, res) => authController.logout(req, res));
router.get('/session', (req, res) => authController.session(req, res));

router.get('/me', requireAuth, (req, res) => authController.me(req, res));
router.get('/security-audit', requireAuth, requireRole('admin'), (req, res) => authController.getSecurityAudit(req, res));
router.patch('/profile', requireAuth, (req, res) => authController.updateProfile(req, res));
router.post('/change-password', requireAuth, authRateLimiter, (req, res) => authController.changePassword(req, res));
router.post('/mfa/setup', requireAuth, authRateLimiter, (req, res) => authController.mfaSetup(req, res));
router.post('/mfa/confirm', requireAuth, authRateLimiter, (req, res) => authController.mfaConfirm(req, res));
router.post('/mfa/disable', requireAuth, authRateLimiter, (req, res) => authController.mfaDisable(req, res));
router.patch('/preferences', requireAuth, (req, res) => authController.updatePreferences(req, res));
router.patch('/consent', requireAuth, (req, res) => authController.updateConsent(req, res));

export default router;
