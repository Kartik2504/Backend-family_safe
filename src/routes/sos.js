const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');

const SosAlert = require('../models/SosAlert');
const Connection = require('../models/Connection');
const { protect } = require('../middleware/auth');
const notificationService = require('../services/notificationService');

router.use(protect);

// ── POST /api/sos/trigger ────────────────────────
router.post(
  '/trigger',
  [
    body('lat').isFloat({ min: -90, max: 90 }),
    body('lng').isFloat({ min: -180, max: 180 }),
    body('message').optional().isString().isLength({ max: 200 }),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { lat, lng, message } = req.body;

    // Get all accepted connections
    const connections = await Connection.find({
      $or: [{ requester: req.user._id }, { recipient: req.user._id }],
      status: 'accepted',
    }).populate('requester recipient', 'name phone fcmToken');

    const connectedUsers = connections.map((c) =>
      c.requester._id.equals(req.user._id) ? c.recipient : c.requester
    );

    const alert = await SosAlert.create({
      triggeredBy: req.user._id,
      location: { lat, lng },
      message: message || '🆘 Emergency! I need help!',
      notifiedUsers: connectedUsers.map((u) => u._id),
    });

    // Real-time socket broadcast
    const io = req.app.get('io');
    connectedUsers.forEach((user) => {
      io.to(`user:${user._id}`).emit('sos:alert', {
        alertId: alert._id,
        triggeredBy: req.user.toPublicJSON(),
        location: { lat, lng },
        message: alert.message,
        timestamp: alert.createdAt,
      });
    });

    // Push notifications (fire and forget)
    notificationService.sendSosPush(connectedUsers, req.user, { lat, lng }, alert.message)
      .catch((err) => console.error('Push notification error:', err));

    res.status(201).json({ message: 'SOS triggered', alertId: alert._id });
  }
);

// ── PATCH /api/sos/:id/resolve ───────────────────
router.patch('/:id/resolve', async (req, res) => {
  const alert = await SosAlert.findById(req.params.id);
  if (!alert) return res.status(404).json({ error: 'Alert not found' });
  if (!alert.triggeredBy.equals(req.user._id)) return res.status(403).json({ error: 'Not authorized' });

  alert.isResolved = true;
  alert.resolvedAt = new Date();
  await alert.save();

  const io = req.app.get('io');
  alert.notifiedUsers.forEach((userId) => {
    io.to(`user:${userId}`).emit('sos:resolved', { alertId: alert._id });
  });

  res.json({ message: 'SOS resolved' });
});

// ── GET /api/sos/history ─────────────────────────
router.get('/history', async (req, res) => {
  const alerts = await SosAlert.find({
    $or: [
      { triggeredBy: req.user._id },
      { notifiedUsers: req.user._id },
    ],
  })
    .populate('triggeredBy', 'name phone')
    .sort({ createdAt: -1 })
    .limit(20);

  res.json({ alerts });
});

module.exports = router;
