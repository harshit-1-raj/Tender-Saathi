import mongoose from 'mongoose';

const ingestionLogSchema = new mongoose.Schema(
  {
    sourceName: { type: String, required: true },
    mode: { type: String, enum: ['live', 'json-import', 'csv-import'], required: true },
    status: { type: String, enum: ['running', 'succeeded', 'partial_success', 'failed'], required: true },
    startedAt: { type: Date, required: true, default: Date.now },
    completedAt: { type: Date },
    fetched: { type: Number, default: 0 },
    processed: { type: Number, default: 0 },
    created: { type: Number, default: 0 },
    updated: { type: Number, default: 0 },
    skipped: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    warnings: [{ type: String }],
    failureDetails: [{
      row: { type: Number, required: true },
      reason: { type: String, required: true, maxlength: 150 },
    }],
    error: { type: String, maxlength: 500 },
    triggeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

ingestionLogSchema.index({ sourceName: 1, startedAt: -1 });

export default mongoose.model('IngestionLog', ingestionLogSchema);
