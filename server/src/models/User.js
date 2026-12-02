import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const tenderCategories = ['Civil Works', 'IT Services', 'Healthcare', 'Electrical', 'Mechanical', 'Consulting', 'Supplies', 'Other'];

const contractorProfileSchema = new mongoose.Schema(
  {
    businessName: { type: String, trim: true, maxlength: 150, default: '' },
    categories: { type: [{ type: String, enum: tenderCategories }], default: [] },
    state: { type: String, trim: true, maxlength: 100, default: 'Bihar' },
    district: { type: String, trim: true, maxlength: 100, default: '' },
    coverageDistricts: { type: [{ type: String, trim: true, maxlength: 100 }], default: [] },
    minTenderValue: { type: Number, min: 0 },
    maxTenderValue: { type: Number, min: 0 },
    eligibilityTerms: { type: [{ type: String, trim: true, maxlength: 150 }], default: [] },
    minimumPreparationDays: { type: Number, min: 0, max: 180, default: 14 },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },
    role: {
      type: String,
      enum: ['contractor', 'admin', 'analyst'],
      default: 'contractor',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    contractorProfile: {
      type: contractorProfileSchema,
      default: () => ({}),
    },
  },
  { timestamps: true },
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.set('toJSON', {
  transform: (document, returnedObject) => {
    delete returnedObject.password;
    delete returnedObject.__v;
    return returnedObject;
  },
});

export default mongoose.model('User', userSchema);
