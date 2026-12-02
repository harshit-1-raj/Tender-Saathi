import { Router } from 'express';
import { z } from 'zod';
import {
  getContractorProfile,
  getRecommendations,
  getSavedTenders,
  removeSavedTender,
  saveTender,
  updateContractorProfile,
} from '../controllers/contractorController.js';
import { protect, requireRole } from '../middleware/auth.js';
import { validate, validateParams, validateQuery } from '../middleware/validate.js';

const router = Router();
const categories = ['Civil Works', 'IT Services', 'Healthcare', 'Electrical', 'Mechanical', 'Consulting', 'Supplies', 'Other'];
const profileSchema = z.object({
  businessName: z.string().trim().max(150).default(''),
  categories: z.array(z.enum(categories)).max(categories.length).default([]),
  state: z.string().trim().max(100).default('Bihar'),
  district: z.string().trim().max(100).default(''),
  coverageDistricts: z.array(z.string().trim().min(2).max(100)).max(50).default([]),
  minTenderValue: z.coerce.number().nonnegative().optional(),
  maxTenderValue: z.coerce.number().nonnegative().optional(),
  eligibilityTerms: z.array(z.string().trim().min(1).max(150)).max(50).default([]),
  minimumPreparationDays: z.coerce.number().int().min(0).max(180).default(14),
}).refine(
  (profile) => profile.minTenderValue == null || profile.maxTenderValue == null || profile.minTenderValue <= profile.maxTenderValue,
  { message: 'Minimum tender value cannot exceed maximum tender value', path: ['minTenderValue'] },
);
const recommendationQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).default(20),
});

router.use(protect, requireRole('contractor'));
router.get('/profile', getContractorProfile);
router.put('/profile', validate(profileSchema), updateContractorProfile);
router.get('/recommendations', validateQuery(recommendationQuerySchema), getRecommendations);
router.get('/saved-tenders', getSavedTenders);
router.post('/saved-tenders/:tenderId', validateParams(z.object({ tenderId: z.string().regex(/^[a-f\d]{24}$/i) })), saveTender);
router.delete('/saved-tenders/:tenderId', validateParams(z.object({ tenderId: z.string().regex(/^[a-f\d]{24}$/i) })), removeSavedTender);

export default router;
