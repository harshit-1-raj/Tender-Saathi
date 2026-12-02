import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import supertest from 'supertest';
import { createApp } from '../src/app.js';
import SavedTender from '../src/models/SavedTender.js';
import Tender from '../src/models/Tender.js';
import User from '../src/models/User.js';
import { connectTestDatabase, testDatabaseOptions } from './helpers/testDatabase.js';

test('saved tender API is private, idempotent and owner-scoped', testDatabaseOptions, async (t) => {
  await connectTestDatabase();
  await SavedTender.init();
  const request = supertest(createApp());
  const suffix = Date.now();
  const contractor = await User.create({
    name: 'Saved Tender Test Contractor',
    email: `saved-tender-${suffix}@example.com`,
    password: 'SavedTenderPassword123',
  });
  const otherContractor = await User.create({
    name: 'Saved Tender Other Contractor',
    email: `saved-tender-other-${suffix}@example.com`,
    password: 'SavedTenderPassword123',
  });
  const analyst = await User.create({
    name: 'Saved Tender Test Analyst',
    email: `saved-tender-analyst-${suffix}@example.com`,
    password: 'SavedTenderPassword123',
    role: 'analyst',
  });
  const contractorToken = jwt.sign(
    { sub: contractor._id.toString(), role: 'contractor' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' },
  );
  const otherToken = jwt.sign(
    { sub: otherContractor._id.toString(), role: 'contractor' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' },
  );
  const analystToken = jwt.sign(
    { sub: analyst._id.toString(), role: 'analyst' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' },
  );
  const tenderNumber = `SAVED-PHASE7-${suffix}`;
  const tender = await Tender.create({
    title: 'Saved Tender Feature Integration Test',
    tenderNumber,
    description: 'Isolated fixture for verifying contractor tender shortlists.',
    department: 'Saved Tender Test Department',
    category: 'Civil Works',
    location: { state: 'Bihar', district: 'Patna' },
    estimatedValue: 1_000_000,
    submissionDeadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    status: 'open',
    isDemo: true,
  });

  t.after(async () => {
    await SavedTender.deleteMany({ user: { $in: [contractor._id, otherContractor._id, analyst._id] } });
    await Tender.deleteOne({ _id: tender._id });
    await User.deleteMany({ _id: { $in: [contractor._id, otherContractor._id, analyst._id] } });
    assert.equal(await SavedTender.countDocuments({ user: contractor._id }), 0);
    assert.equal(await Tender.countDocuments({ _id: tender._id }), 0);
    assert.equal(await User.countDocuments({ _id: contractor._id }), 0);
    await mongoose.disconnect();
  });

  await t.test('rejects unauthenticated and non-contractor requests', async () => {
    const [unauthenticated, analystResponse] = await Promise.all([
      request.get('/api/contractor/saved-tenders'),
      request.get('/api/contractor/saved-tenders').set('Authorization', `Bearer ${analystToken}`),
    ]);
    assert.equal(unauthenticated.status, 401);
    assert.equal(analystResponse.status, 403);
  });

  await t.test('saves once, returns only the owner list, and removes idempotently', async () => {
    const saved = await request
      .post(`/api/contractor/saved-tenders/${tender._id}`)
      .set('Authorization', `Bearer ${contractorToken}`);
    assert.equal(saved.status, 201);
    assert.equal(saved.body.data._id, tender._id.toString());

    const repeated = await request
      .post(`/api/contractor/saved-tenders/${tender._id}`)
      .set('Authorization', `Bearer ${contractorToken}`);
    assert.equal(repeated.status, 200);
    assert.equal(await SavedTender.countDocuments({ user: contractor._id, tender: tender._id }), 1);

    const ownerList = await request
      .get('/api/contractor/saved-tenders')
      .set('Authorization', `Bearer ${contractorToken}`);
    assert.equal(ownerList.status, 200);
    assert.equal(ownerList.body.data.length, 1);
    assert.equal(ownerList.body.data[0]._id, tender._id.toString());
    assert.equal(ownerList.body.data[0].isDemo, true);

    const otherList = await request
      .get('/api/contractor/saved-tenders')
      .set('Authorization', `Bearer ${otherToken}`);
    assert.equal(otherList.status, 200);
    assert.deepEqual(otherList.body.data, []);

    await request
      .delete(`/api/contractor/saved-tenders/${tender._id}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200);
    assert.equal(await SavedTender.countDocuments({ user: contractor._id, tender: tender._id }), 1);

    await request
      .delete(`/api/contractor/saved-tenders/${tender._id}`)
      .set('Authorization', `Bearer ${contractorToken}`)
      .expect(200);
    assert.equal(await SavedTender.countDocuments({ user: contractor._id, tender: tender._id }), 0);
  });

  await t.test('validates tender identifiers and reports missing records', async () => {
    await request
      .post('/api/contractor/saved-tenders/not-an-object-id')
      .set('Authorization', `Bearer ${contractorToken}`)
      .expect(400);
    await request
      .post(`/api/contractor/saved-tenders/${new mongoose.Types.ObjectId()}`)
      .set('Authorization', `Bearer ${contractorToken}`)
      .expect(404);
  });
});
