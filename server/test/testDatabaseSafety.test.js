import assert from 'node:assert/strict';
import test from 'node:test';
import { validateTestDatabaseUris } from './helpers/testDatabase.js';

test('test database guard permits a separate database on the configured host', () => {
  const result = validateTestDatabaseUris(
    'mongodb+srv://test-user:test-password@cluster.example/TenderSaathi_test',
    'mongodb+srv://prod-user:prod-password@cluster.example/?retryWrites=true',
  );
  assert.deepEqual(result, {
    host: 'cluster.example',
    databaseName: 'TenderSaathi_test',
  });
});

test('test database guard rejects the production database including its implicit default', () => {
  assert.throws(
    () => validateTestDatabaseUris(
      'mongodb+srv://test-user:test-password@cluster.example/test',
      'mongodb+srv://prod-user:prod-password@cluster.example/?retryWrites=true',
    ),
    /resolves to the production database/,
  );
});

test('test database guard requires a test-named database and MongoDB URI', () => {
  assert.throws(
    () => validateTestDatabaseUris(
      'mongodb://localhost/tendersaathi',
      'mongodb://localhost/production',
    ),
    /database name must contain "test"/,
  );
  assert.throws(
    () => validateTestDatabaseUris(
      'https://example.test/TenderSaathi_test',
      'mongodb://localhost/production',
    ),
    /must use mongodb/,
  );
  assert.throws(() => validateTestDatabaseUris('', ''), /Set TEST_MONGODB_URI/);
});
