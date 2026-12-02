import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js';
import tenderRoutes from './routes/tenderRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import contractorRoutes from './routes/contractorRoutes.js';
import geocodingRoutes from './routes/geocodingRoutes.js';

export function createApp() {
  const app = express();
  const clientOrigin = new URL(process.env.CLIENT_URL || 'http://localhost:5173').origin;
  const allowedOrigins = [clientOrigin];
  const localHostAlternatives = {
    localhost: '127.0.0.1',
    '127.0.0.1': 'localhost',
  };
  const clientUrl = new URL(clientOrigin);

  if (Object.hasOwn(localHostAlternatives, clientUrl.hostname)) {
    clientUrl.hostname = localHostAlternatives[clientUrl.hostname];
    allowedOrigins.push(clientUrl.origin);
  }

  app.use(helmet());
  app.use(cookieParser());
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
    }),
  );

  app.use('/api', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/tenders', tenderRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/contractor', contractorRoutes);
  app.use('/api/geocode', geocodingRoutes);

  app.use((req, res) => {
    res.status(404).json({
      status: 'error',
      message: 'Route not found',
    });
  });

  app.use((error, req, res, next) => {
    if (error.name === 'MulterError') {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({
        status: 'error',
        message: status === 413 ? 'Import file exceeds the 5 MB limit' : 'Upload one CSV or JSON file in the "file" field',
      });
    }
    console.error(error);

    if (error.name === 'CastError') {
      return res.status(404).json({ status: 'error', message: 'Resource not found' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        status: 'error',
        message: 'Validation failed',
        errors: Object.values(error.errors).map((issue) => ({
          field: issue.path,
          message: issue.message,
        })),
      });
    }
    if (error.code === 11000) {
      return res.status(409).json({ status: 'error', message: 'Duplicate record' });
    }

    return res.status(500).json({
      status: 'error',
      message: 'Internal server error',
    });
  });

  return app;
}
