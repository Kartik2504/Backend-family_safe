const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');

const User = require('../models/User');
const otpService = require('../services/otpService');
const { protect } = require('../middleware/auth');

const otpLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 5 });

const generateToken = (userId) =>
  jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

// ── POST /api/auth/send-otp ─────────────────────
// Accepts email (primary) or phone (optional, just stored on user)
router.post(
  '/send-otp',
  otpLimiter,
  [body('email').isEmail().normalizeEmail().withMessage('Valid email is required')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email } = req.body;
    try {
      await otpService.sendOtp(email);
      res.json({ message: 'OTP sent to ' + email });
    } catch (err) {
      console.error('Send OTP error:', err);
      res.status(500).json({ error: 'Failed to send OTP. Check SMTP config.' });
    }
  }
);

// ── POST /api/auth/verify-otp ───────────────────
router.post(
  '/verify-otp',
  [
    body('email').isEmail().normalizeEmail(),
    body('otp').trim().isLength({ min: 4, max: 8 }),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email, otp, phone } = req.body;
    try {
      const verified = await otpService.verifyOtp(email, otp);
      if (!verified) return res.status(400).json({ error: 'Invalid or expired OTP' });

      // Upsert user by email
      let user = await User.findOne({ email });
      const isNew = !user;
      if (!user) {
        user = await User.create({
          email,
          phone: phone || undefined,
          isVerified: true,
        });
      } else {
        user.isVerified = true;
        if (phone && !user.phone) user.phone = phone;
        await user.save();
      }

      const token = generateToken(user._id);
      res.json({ token, user: user.toPublicJSON(), isNew });
    } catch (err) {
      console.error('Verify OTP error:', err);
      res.status(500).json({ error: err.message });
    }
  }
);

// ── GET /api/auth/me ────────────────────────────
router.get('/me', protect, (req, res) => {
  res.json({ user: req.user.toPublicJSON() });
});

// ── POST /api/auth/logout ───────────────────────
router.post('/logout', protect, async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $unset: { fcmToken: '' } });
  res.json({ message: 'Logged out' });
});

module.exports = router;
