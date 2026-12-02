import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { extname } from 'node:path';
import { importSource, ingestionLogs, ingestionStatus, syncBihar } from '../controllers/ingestionController.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();
const syncLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 0,
    parts: 1,
    fieldNameSize: 100,
    headerPairs: 50,
  },
  fileFilter: (req, file, callback) => {
    const extension = extname(file.originalname).toLowerCase();
    const allowedTypes = extension === '.csv'
      ? ['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain', 'application/octet-stream']
      : extension === '.json'
        ? ['application/json', 'text/json', 'text/plain', 'application/octet-stream']
        : [];
    if (allowedTypes.includes(file.mimetype.toLowerCase())) {
      callback(null, true);
      return;
    }
    callback(new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname));
  },
});

router.use(protect, requireRole('admin'));
router.post('/ingestion/bihar/sync', syncLimiter, syncBihar);
router.post('/ingestion/:source/import', upload.single('file'), importSource);
router.get('/ingestion/logs', ingestionLogs);
router.get('/ingestion/status', ingestionStatus);

export default router;
