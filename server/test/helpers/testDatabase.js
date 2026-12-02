import 'dotenv/config';
import mongoose from 'mongoose';

function parseMongoUri(uri, variableName) {
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error(`${variableName} must be a valid MongoDB URI`);
  }
  if (!['mongodb:', 'mongodb+srv:'].includes(parsed.protocol)) {
    throw new Error(`${variableName} must use mongodb:// or mongodb+srv://`);
  }

  const pathDatabase = decodeURIComponent(parsed.pathname.replace(/^\/+/, '').split('/')[0]);
  const databaseName = parsed.searchParams.get('dbName') || pathDatabase || 'test';
  return {
    host: parsed.hostname.toLowerCase(),
    databaseName,
  };
}

export function validateTestDatabaseUris(testUri, productionUri) {
  if (!testUri) throw new Error('Set TEST_MONGODB_URI to run isolated database integration tests');

  const test = parseMongoUri(testUri, 'TEST_MONGODB_URI');
  if (!/test/i.test(test.databaseName)) {
    throw new Error('TEST_MONGODB_URI database name must contain "test"');
  }

  if (productionUri) {
    const production = parseMongoUri(productionUri, 'MONGODB_URI');
    if (test.host === production.host && test.databaseName === production.databaseName) {
      throw new Error('TEST_MONGODB_URI resolves to the production database');
    }
  }

  return test;
}

const testMongoUri = process.env.TEST_MONGODB_URI;
const expectedTestDatabase = testMongoUri
  ? validateTestDatabaseUris(testMongoUri, process.env.MONGODB_URI)
  : null;

export const testDatabaseOptions = { skip: !testMongoUri };

export async function connectTestDatabase() {
  if (!testMongoUri || !expectedTestDatabase) {
    throw new Error('Set TEST_MONGODB_URI to run isolated database integration tests');
  }

  await mongoose.connect(testMongoUri);
  const actualDatabaseName = mongoose.connection.db?.databaseName;
  if (actualDatabaseName !== expectedTestDatabase.databaseName) {
    await mongoose.disconnect();
    throw new Error('Connected database does not match the dedicated TEST_MONGODB_URI database');
  }
  return mongoose.connection;
}
