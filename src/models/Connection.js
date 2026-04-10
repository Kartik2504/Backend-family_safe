const mongoose = require('mongoose');

const connectionSchema = new mongoose.Schema(
  {
    requester: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'blocked'],
      default: 'pending',
    },
    // Relation as seen by each party
    requesterRelation: { type: String, maxlength: 30 },  // e.g. "Father"
    recipientRelation: { type: String, maxlength: 30 },  // e.g. "Son"
  },
  { timestamps: true }
);

// Prevent duplicate connections
connectionSchema.index({ requester: 1, recipient: 1 }, { unique: true });

module.exports = mongoose.model('Connection', connectionSchema);
