const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');

const User = require('../models/User');
const { protect } = require('../middleware/auth');

router.use(protect);

// ── GET /api/users/profile ────────────────────────
router.get('/profile', (req, res) => {
  res.json({ user: req.user.toPublicJSON() });
});

// ── PATCH /api/users/profile ─────────────────────
router.patch(
  '/profile',
  [
    body('name').optional().trim().isLength({ min: 1, max: 60 }),
    body('email').optional().isEmail().normalizeEmail(),
    body('dob').optional().isISO8601().toDate(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const allowed = ['name', 'email', 'dob', 'avatarUrl'];
    const updates = {};
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    });

    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true });
    res.json({ user: user.toPublicJSON() });
  }
);

// ── PATCH /api/users/fcm-token ───────────────────
router.patch('/fcm-token', async (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Token required' });
  await User.findByIdAndUpdate(req.user._id, { fcmToken: token });
  res.json({ message: 'FCM token updated' });
});

// POST /api/users/push-subscription
router.post('/push-subscription', protect, async (req, res) => {
  const { subscription } = req.body;
  if (!subscription) return res.status(400).json({ error: 'No subscription provided' });
  await User.findByIdAndUpdate(req.user._id, { pushSubscription: subscription });
  res.json({ message: 'Subscription saved' });
});

module.exports = router;
