import mongoose from 'mongoose';

const tenderSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 1000,
    },
    tenderNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 20000,
    },
    department: {
      type: String,
      trim: true,
      maxlength: 250,
    },
    organization: {
      type: String,
      trim: true,
      maxlength: 250,
    },
    category: {
      type: String,
      enum: [
        'Civil Works', 'IT Services', 'Healthcare', 'Electrical', 'Mechanical', 'Consulting', 'Supplies', 'Other',
        'Electrical Works', 'Mechanical Works', 'IT and Software', 'Consultancy Services',
        'Road Construction', 'Building Construction', 'Civil Engineering', 'Water Supply', 'Sanitation',
        'Drainage and Sewerage', 'Networking and Hardware', 'Medical Equipment', 'Hospital Services',
        'Education Infrastructure', 'Furniture Supply', 'Transportation', 'Security Services',
        'Cleaning and Maintenance', 'Solar Energy', 'Renewable Energy', 'Agriculture', 'Irrigation',
        'Railway Infrastructure', 'Public Works', 'Urban Development', 'Smart City Projects',
        'Government Vehicle Procurement', 'Printing and Stationery', 'Food Supply', 'Waste Management',
      ],
    },
    subCategory: { type: String, trim: true, maxlength: 150 },
    location: {
      state: { type: String, trim: true },
      district: { type: String, trim: true, maxlength: 100 },
      address: { type: String, trim: true, maxlength: 300 },
      pincode: { type: String, trim: true, maxlength: 12 },
      coordinates: {
        latitude: { type: Number, min: -90, max: 90 },
        longitude: { type: Number, min: -180, max: 180 },
        approximate: { type: Boolean, default: true },
      },
    },
    estimatedValue: {
      type: Number,
      min: 0,
    },
    emdAmount: {
      type: Number,
      min: 0,
    },
    tenderFeeAmount: {
      type: Number,
      min: 0,
    },
    publishDate: {
      type: Date,
    },
    submissionDeadline: {
      type: Date,
    },
    openingDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: ['draft', 'open', 'closed', 'cancelled', 'unverified'],
      default: 'open',
    },
    eligibility: [{ type: String, trim: true, maxlength: 300 }],
    sourceUrl: {
      type: String,
      trim: true,
      match: /^https?:\/\/.+/,
    },
    sourceName: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    sourceRecordId: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    sourceKey: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    sourceReference: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    sourceDepartmentId: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    sourceCategoryCode: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    sourceStatus: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    sourceLastSyncedAt: {
      type: Date,
    },
    sourceVerification: {
      type: String,
      enum: ['verified', 'unverified'],
      default: 'unverified',
    },
    documentUrls: [{
      type: String,
      trim: true,
      match: /^https?:\/\/.+/,
    }],
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
    recordType: {
      type: String,
      enum: ['live', 'sample'],
      default: 'live',
      index: true,
    },
  },
  { timestamps: true },
);

tenderSchema.index({
  title: 'text',
  description: 'text',
  department: 'text',
  tenderNumber: 'text',
});
tenderSchema.index({ category: 1, status: 1, submissionDeadline: 1 });
tenderSchema.index({ 'location.district': 1 });
tenderSchema.index({ sourceName: 1, sourceRecordId: 1 });

export default mongoose.model('Tender', tenderSchema);
