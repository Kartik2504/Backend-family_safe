const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      trim: true,
      sparse: true, // optional — unique only when set
      match: [/^\+?[1-9]\d{7,14}$/, 'Invalid phone number'],
    },
    name: { type: String, trim: true, maxlength: 60 },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email'],
    },
    passwordHash: { type: String, select: false },
    dob: { type: Date },
    avatarUrl: { type: String },

    // Location
    locationSharingOn: { type: Boolean, default: false },
    lastLocation: {
      lat: Number,
      lng: Number,
      accuracy: Number,
      updatedAt: Date,
    },

    // Push notifications
    fcmToken: { type: String, select: false },
    pushSubscription: { type: Object, select: false },

    isVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Hash password before save
userSchema.pre('save', async function (next) {
  if (!this.isModified('passwordHash')) return next();
  this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
  next();
});

userSchema.methods.comparePassword = async function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.toPublicJSON = function () {
  return {
    _id: this._id,
    name: this.name,
    email: this.email,
    phone: this.phone,
    dob: this.dob,
    avatarUrl: this.avatarUrl,
    locationSharingOn: this.locationSharingOn,
    lastLocation: this.lastLocation,
    isVerified: this.isVerified,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
