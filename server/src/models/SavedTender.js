import mongoose from 'mongoose';

const savedTenderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    tender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tender',
      required: true,
    },
  },
  { timestamps: true },
);

savedTenderSchema.index({ user: 1, tender: 1 }, { unique: true });

export default mongoose.model('SavedTender', savedTenderSchema);
