const mongoose = require('mongoose');

const sosAlertSchema = new mongoose.Schema(
  {
    triggeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
      address: String,
    },
    message: { type: String, default: '🆘 Emergency! I need help!' },
    notifiedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    resolvedAt: { type: Date },
    isResolved: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SosAlert', sosAlertSchema);
