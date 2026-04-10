const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');

const Connection = require('../models/Connection');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

// All routes protected
router.use(protect);

// ── POST /api/connections/request ───────────────
// Send a connection request by email address
router.post(
  '/request',
  [
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('relation').optional().trim().isLength({ max: 30 }),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email, relation } = req.body;

    const recipient = await User.findOne({ email });
    if (!recipient) return res.status(404).json({ error: 'No user found with that email address' });
    if (recipient._id.equals(req.user._id)) return res.status(400).json({ error: 'Cannot connect with yourself' });

    const existing = await Connection.findOne({
      $or: [
        { requester: req.user._id, recipient: recipient._id },
        { requester: recipient._id, recipient: req.user._id },
      ],
    });
    if (existing) return res.status(400).json({ error: `Connection already ${existing.status}` });

    const conn = await Connection.create({
      requester: req.user._id,
      recipient: recipient._id,
      requesterRelation: relation,
    });

    // Real-time notify recipient
    const io = req.app.get('io');
    io.to(`user:${recipient._id}`).emit('connection:request', {
      from: req.user.toPublicJSON(),
      connectionId: conn._id,
      relation,
    });

    res.status(201).json({ message: 'Request sent', connection: conn });
  }
);

// ── PATCH /api/connections/:id/respond ──────────
router.patch(
  '/:id/respond',
  [body('action').isIn(['accept', 'reject']).withMessage('Action must be accept or reject'),
   body('relation').optional().trim().isLength({ max: 30 })],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const conn = await Connection.findById(req.params.id);
    if (!conn) return res.status(404).json({ error: 'Connection not found' });
    if (!conn.recipient.equals(req.user._id)) return res.status(403).json({ error: 'Not authorized' });
    if (conn.status !== 'pending') return res.status(400).json({ error: 'Already responded' });

    const { action, relation } = req.body;
    conn.status = action === 'accept' ? 'accepted' : 'rejected';
    if (relation) conn.recipientRelation = relation;
    await conn.save();

    if (action === 'accept') {
      const io = req.app.get('io');
      io.to(`user:${conn.requester}`).emit('connection:accepted', {
        by: req.user.toPublicJSON(),
        connectionId: conn._id,
      });
    }

    res.json({ message: `Request ${conn.status}`, connection: conn });
  }
);

// ── GET /api/connections ─────────────────────────
// Returns all accepted connections with populated user data
router.get('/', async (req, res) => {
  const connections = await Connection.find({
    $or: [{ requester: req.user._id }, { recipient: req.user._id }],
    status: 'accepted',
  })
    .populate('requester', 'name phone dob avatarUrl locationSharingOn lastLocation')
    .populate('recipient', 'name phone dob avatarUrl locationSharingOn lastLocation');

  const formatted = connections.map((c) => {
    const isRequester = c.requester._id.equals(req.user._id);
    const contact = isRequester ? c.recipient : c.requester;
    const relation = isRequester ? c.requesterRelation : c.recipientRelation;
    return { connectionId: c._id, relation, contact };
  });

  res.json({ connections: formatted });
});

// ── GET /api/connections/pending ─────────────────
router.get('/pending', async (req, res) => {
  const pending = await Connection.find({ recipient: req.user._id, status: 'pending' })
    .populate('requester', 'name phone avatarUrl');
  res.json({ pending });
});

// ── DELETE /api/connections/:id ──────────────────
router.delete('/:id', async (req, res) => {
  const conn = await Connection.findById(req.params.id);
  if (!conn) return res.status(404).json({ error: 'Not found' });
  if (!conn.requester.equals(req.user._id) && !conn.recipient.equals(req.user._id)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  await conn.deleteOne();
  res.json({ message: 'Connection removed' });
});

module.exports = router;
