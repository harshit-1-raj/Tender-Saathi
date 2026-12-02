import { Router } from 'express';
import { z } from 'zod';
import {
  createTender,
  deleteTender,
  getTender,
  listTenders,
  updateTender,
} from '../controllers/tenderController.js';
import { protect, requireRole } from '../middleware/auth.js';
import { validate, validateQuery } from '../middleware/validate.js';

const router = Router();
const categories = [
  'Civil Works', 'IT Services', 'Healthcare', 'Electrical', 'Mechanical', 'Consulting', 'Supplies', 'Other',
  'Electrical Works', 'Mechanical Works', 'IT and Software', 'Consultancy Services',
  'Road Construction', 'Building Construction', 'Civil Engineering', 'Water Supply', 'Sanitation',
  'Drainage and Sewerage', 'Networking and Hardware', 'Medical Equipment', 'Hospital Services',
  'Education Infrastructure', 'Furniture Supply', 'Transportation', 'Security Services',
  'Cleaning and Maintenance', 'Solar Energy', 'Renewable Energy', 'Agriculture', 'Irrigation',
  'Railway Infrastructure', 'Public Works', 'Urban Development', 'Smart City Projects',
  'Government Vehicle Procurement', 'Printing and Stationery', 'Food Supply', 'Waste Management',
];
const statuses = ['draft', 'open', 'closed', 'cancelled', 'unverified'];

const locationSchema = z.object({
  state: z.string().trim().min(2).max(100).optional(),
  district: z.string().trim().min(2).max(100),
  address: z.string().trim().max(300).optional(),
  pincode: z.string().trim().max(12).optional(),
  coordinates: z.object({
    latitude: z.coerce.number().min(-90).max(90),
    longitude: z.coerce.number().min(-180).max(180),
    approximate: z.boolean().optional(),
  }).optional(),
});

const tenderSchema = z.object({
  title: z.string().trim().min(5).max(180),
  tenderNumber: z.string().trim().min(3).max(100),
  description: z.string().trim().min(20).max(5000),
  department: z.string().trim().min(2).max(150),
  category: z.enum(categories),
  location: locationSchema,
  estimatedValue: z.coerce.number().nonnegative(),
  emdAmount: z.coerce.number().nonnegative().optional(),
  publishDate: z.coerce.date().optional(),
  submissionDeadline: z.coerce.date(),
  status: z.enum(statuses).optional(),
  eligibility: z.array(z.string().trim().min(1).max(300)).optional(),
  sourceUrl: z.string().url().optional().or(z.literal('')),
  sourceName: z.string().trim().max(150).optional(),
  isDemo: z.boolean().optional(),
  recordType: z.enum(['live', 'sample']).optional(),
});

const partialTenderSchema = tenderSchema.partial();
const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
  search: z.string().trim().max(100).optional(),
  category: z.enum(categories).optional(),
  status: z.enum(statuses).optional(),
  district: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  isDemo: z.enum(['true', 'false']).optional(),
  minValue: z.coerce.number().nonnegative().optional(),
  maxValue: z.coerce.number().nonnegative().optional(),
  deadlineFrom: z.coerce.date().optional(),
  deadlineTo: z.coerce.date().optional(),
  sort: z.enum(['createdAt', 'deadline', 'valueAsc', 'valueDesc']).optional(),
});

router.get('/', validateQuery(listQuerySchema), listTenders);
router.get('/:id', getTender);
router.post('/', protect, requireRole('admin'), validate(tenderSchema), createTender);
router.patch('/:id', protect, requireRole('admin'), validate(partialTenderSchema), updateTender);
router.delete('/:id', protect, requireRole('admin'), deleteTender);

export default router;
