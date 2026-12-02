import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import supertest from 'supertest';
import { createApp } from '../src/app.js';
import User from '../src/models/User.js';
import { connectTestDatabase, testDatabaseOptions } from './helpers/testDatabase.js';

test('authentication API flow', testDatabaseOptions, async (t) => {
  await connectTestDatabase();
  const app = createApp();
  const request = supertest(app);
  const email = `auth-test-${Date.now()}@example.com`;
  const password = 'TestPassword123';
  let accessToken;
  t.after(async () => {
    await User.deleteMany({ email });
    assert.equal(await User.countDocuments({ email }), 0);
    await mongoose.disconnect();
  });

  await t.test('rejects protected routes without authentication', async () => {
    const response = await request.get('/api/auth/me');
    assert.equal(response.status, 401);
  });

  await t.test('rejects invalid registration input', async () => {
    const response = await request.post('/api/auth/register').send({
      name: 'A',
      email: 'invalid',
      password: 'short',
    });
    assert.equal(response.status, 400);
  });

  await t.test('registers a contractor with a hashed password', async () => {
    const response = await request.post('/api/auth/register').send({
      name: 'Auth Test Contractor',
      email,
      password,
    });

    assert.equal(response.status, 201);
    assert.equal(response.body.user.email, email);
    assert.equal(response.body.user.role, 'contractor');
    assert.ok(response.body.token);
    assert.match(response.headers['set-cookie'][0], /access_token=/);
    accessToken = response.body.token;

    const stored = await User.findOne({ email }).select('+password');
    assert.notEqual(stored.password, password);
  });

  await t.test('rejects duplicate registration', async () => {
    const response = await request.post('/api/auth/register').send({
      name: 'Auth Test Contractor',
      email,
      password,
    });
    assert.equal(response.status, 409);
  });

  await t.test('returns the current user with a bearer token', async () => {
    const response = await request
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.user.email, email);
  });

  await t.test('rejects incorrect login credentials', async () => {
    const response = await request.post('/api/auth/login').send({
      email,
      password: 'WrongPassword123',
    });
    assert.equal(response.status, 401);
  });

  await t.test('logs in successfully', async () => {
    const response = await request.post('/api/auth/login').send({ email, password });
    assert.equal(response.status, 200);
    assert.ok(response.body.token);
  });

  await t.test('enforces role-based access', async () => {
    const response = await request
      .get('/api/auth/admin-check')
      .set('Authorization', `Bearer ${accessToken}`);
    assert.equal(response.status, 403);
  });

  await t.test('logs out and clears the cookie', async () => {
    const response = await request.post('/api/auth/logout');
    assert.equal(response.status, 200);
    assert.match(response.headers['set-cookie'][0], /access_token=;/);
  });
});
