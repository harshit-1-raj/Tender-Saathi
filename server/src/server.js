import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';

const port = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    await connectDatabase();
    console.log(`MongoDB connected: ${process.env.MONGODB_URI?.split('@')[1]?.split('/')[0] ?? 'configured cluster'}`);
  } catch (error) {
    console.error(`MongoDB connection failed: ${error.message}`);
  }

  const app = createApp();
  app.listen(port, () => {
    console.log(`TenderSaathi API listening at http://localhost:${port}`);
  });
}

startServer();

