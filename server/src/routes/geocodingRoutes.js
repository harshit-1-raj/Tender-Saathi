import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { geocodeTenderDistrict, getMapConfiguration } from '../controllers/geocodingController.js';
import { validateQuery } from '../middleware/validate.js';

const router = Router();
const geocodeQuerySchema = z.object({
  district: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
});

router.get('/config', getMapConfiguration);
router.get(
  '/district',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  }),
  validateQuery(geocodeQuerySchema),
  geocodeTenderDistrict,
);

export default router;
