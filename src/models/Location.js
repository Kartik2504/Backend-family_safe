const mongoose = require('mongoose');

const locationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  accuracy: { type: Number },          // metres
  battery: { type: Number },           // 0-100 bonus field
  timestamp: { type: Date, default: Date.now, index: true },
});

// Keep only last 500 entries per user (TTL-like via cron or cleanup)
locationSchema.index({ userId: 1, timestamp: -1 });

module.exports = mongoose.model('Location', locationSchema);
