import { Router } from 'express';
import mongoose from 'mongoose';

const router = Router();

router.get('/health', (req, res) => {
  const dbStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  const databaseStatus = dbStates[mongoose.connection.readyState] ?? 'unknown';

  res.status(200).json({
    status: 'ok',
    service: 'TenderSaathi API',
    timestamp: new Date().toISOString(),
    database: databaseStatus,
  });
});

export default router;
