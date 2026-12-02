import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import Tender from '../src/models/Tender.js';
import User from '../src/models/User.js';
import { connectTestDatabase, testDatabaseOptions } from './helpers/testDatabase.js';

test('tender REST API flow', testDatabaseOptions, async (t) => {
  await connectTestDatabase();
  const app = createApp();
  const request = supertest(app);
  const suffix = Date.now();
  const admin = await User.create({
    name: 'Tender API Admin',
    email: `tender-admin-${suffix}@example.com`,
    password: 'AdminPassword123',
    role: 'admin',
  });
  const adminToken = jwt.sign(
    { sub: admin._id.toString(), role: 'admin' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' },
  );
  let tenderId;
  t.after(async () => {
    await Tender.deleteMany({ tenderNumber: `DEMO-API-${suffix}` });
    await User.deleteOne({ _id: admin._id });
    assert.equal(await Tender.countDocuments({ tenderNumber: `DEMO-API-${suffix}` }), 0);
    assert.equal(await User.countDocuments({ _id: admin._id }), 0);
    await mongoose.disconnect();
  });

  await t.test('rejects unauthorized tender creation', async () => {
    const response = await request.post('/api/tenders').send({ title: 'Unauthorized' });
    assert.equal(response.status, 401);
  });

  await t.test('validates tender creation input', async () => {
    const response = await request
      .post('/api/tenders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Bad' });
    assert.equal(response.status, 400);
  });

  await t.test('creates a clearly labeled demo tender', async () => {
    const response = await request
      .post('/api/tenders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: '[DEMO] API Test Road Contract',
        tenderNumber: `DEMO-API-${suffix}`,
        description: 'Demonstration tender record created and removed by the automated API test.',
        department: 'TenderSaathi API Test Department',
        category: 'Civil Works',
        location: { state: 'Bihar', district: 'Patna' },
        estimatedValue: 500000,
        emdAmount: 5000,
        submissionDeadline: '2026-12-31T18:00:00.000Z',
        eligibility: ['Registered contractor'],
        isDemo: true,
      });

    assert.equal(response.status, 201);
    assert.equal(response.body.data.isDemo, true);
    tenderId = response.body.data._id;
  });

  await t.test('lists tenders with demo filtering and pagination', async () => {
    const response = await request
      .get('/api/tenders')
      .query({ isDemo: 'true', category: 'Civil Works', sort: 'valueDesc', page: 1, limit: 5 });
    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.body.data));
    assert.ok(response.body.pagination.total >= 1);
  });

  await t.test('searches tenders', async () => {
    const response = await request
      .get('/api/tenders')
      .query({ search: 'API Test Road', isDemo: 'true' });
    assert.equal(response.status, 200);
    assert.ok(response.body.data.some((item) => item._id === tenderId));
  });

  await t.test('returns a tender by id', async () => {
    const response = await request.get(`/api/tenders/${tenderId}`);
    assert.equal(response.status, 200);
    assert.equal(response.body.data.tenderNumber, `DEMO-API-${suffix}`);
  });

  await t.test('rejects invalid list query parameters', async () => {
    const response = await request.get('/api/tenders').query({ page: 0, limit: 1000 });
    assert.equal(response.status, 400);
  });

  await t.test('updates a tender as admin', async () => {
    const response = await request
      .patch(`/api/tenders/${tenderId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'closed' });
    assert.equal(response.status, 200);
    assert.equal(response.body.data.status, 'closed');
  });

  await t.test('deletes a tender as admin', async () => {
    const response = await request
      .delete(`/api/tenders/${tenderId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(response.status, 200);
  });
});
