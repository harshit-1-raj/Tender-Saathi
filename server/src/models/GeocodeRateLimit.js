import mongoose from 'mongoose';

const geocodeRateLimitSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    nextAllowedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

export default mongoose.model('GeocodeRateLimit', geocodeRateLimitSchema);
