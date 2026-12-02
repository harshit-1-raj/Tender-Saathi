import mongoose from 'mongoose';

const geocodeCacheSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    district: { type: String, required: true, maxlength: 100 },
    state: { type: String, required: true, maxlength: 100 },
    matched: { type: Boolean, required: true },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
    displayName: { type: String, maxlength: 500 },
    osmType: { type: String, maxlength: 30 },
    osmId: { type: String, maxlength: 50 },
    fetchedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

export default mongoose.model('GeocodeCache', geocodeCacheSchema);
