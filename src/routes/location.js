const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');

const User = require('../models/User');
const Location = require('../models/Location');
const Connection = require('../models/Connection');
const { protect } = require('../middleware/auth');

router.use(protect);

// ── POST /api/location/update ────────────────────
// Client sends location every N seconds when sharing is ON
router.post(
  '/update',
  [
    body('lat').isFloat({ min: -90, max: 90 }),
    body('lng').isFloat({ min: -180, max: 180 }),
    body('accuracy').optional().isFloat({ min: 0 }),
    body('battery').optional().isInt({ min: 0, max: 100 }),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { lat, lng, accuracy, battery } = req.body;

    // Update user's last known location
    await User.findByIdAndUpdate(req.user._id, {
      'lastLocation.lat': lat,
      'lastLocation.lng': lng,
      'lastLocation.accuracy': accuracy,
      'lastLocation.updatedAt': new Date(),
      locationSharingOn: true,
    });

    // Log to history
    await Location.create({ userId: req.user._id, lat, lng, accuracy, battery });

    // Broadcast to all accepted connections via Socket.io
    const connections = await Connection.find({
      $or: [{ requester: req.user._id }, { recipient: req.user._id }],
      status: 'accepted',
    });

    const connectedUserIds = connections.map((c) =>
      c.requester.equals(req.user._id) ? c.recipient : c.requester
    );

    const io = req.app.get('io');
    connectedUserIds.forEach((userId) => {
      io.to(`user:${userId}`).emit('location:update', {
        userId: req.user._id,
        lat, lng, accuracy, battery,
        timestamp: new Date(),
      });
    });

    res.json({ message: 'Location updated' });
  }
);

// ── POST /api/location/toggle ────────────────────
router.post(
  '/toggle',
  [body('enabled').isBoolean()],
  async (req, res) => {
    const { enabled } = req.body;
    await User.findByIdAndUpdate(req.user._id, { locationSharingOn: enabled });

    const io = req.app.get('io');
    // Notify connected users of toggle
    const connections = await Connection.find({
      $or: [{ requester: req.user._id }, { recipient: req.user._id }],
      status: 'accepted',
    });
    connections.forEach((c) => {
      const otherId = c.requester.equals(req.user._id) ? c.recipient : c.requester;
      io.to(`user:${otherId}`).emit('location:toggle', {
        userId: req.user._id,
        enabled,
      });
    });

    res.json({ message: `Location sharing ${enabled ? 'enabled' : 'disabled'}` });
  }
);

// ── GET /api/location/history/:userId ────────────
router.get('/history/:userId', async (req, res) => {
  // Ensure requester is connected to the target user
  const connection = await Connection.findOne({
    $or: [
      { requester: req.user._id, recipient: req.params.userId },
      { requester: req.params.userId, recipient: req.user._id },
    ],
    status: 'accepted',
  });
  if (!connection) return res.status(403).json({ error: 'Not connected to this user' });

  const history = await Location.find({ userId: req.params.userId })
    .sort({ timestamp: -1 })
    .limit(50);

  res.json({ history });
});

module.exports = router;
