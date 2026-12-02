import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import supertest from 'supertest';
import { createApp } from '../src/app.js';
import Tender from '../src/models/Tender.js';
import User from '../src/models/User.js';
import { connectTestDatabase, testDatabaseOptions } from './helpers/testDatabase.js';

test('contractor profile and recommendation APIs', testDatabaseOptions, async (t) => {
  await connectTestDatabase();
  const request = supertest(createApp());
  const suffix = Date.now();
  const email = `contractor-profile-${suffix}@example.com`;
  const user = await User.create({
    name: 'Profile Test Contractor',
    email,
    password: 'ContractorPassword123',
  });
  const token = jwt.sign(
    { sub: user._id.toString(), role: 'contractor' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' },
  );
  const tenderNumbers = [
    `PROFILE-OPEN-${suffix}`,
    `PROFILE-CLOSED-${suffix}`,
    `PROFILE-EXPIRED-${suffix}`,
  ];

  t.after(async () => {
    await Tender.deleteMany({ tenderNumber: { $in: tenderNumbers } });
    await User.deleteOne({ _id: user._id });
    assert.equal(await Tender.countDocuments({ tenderNumber: { $in: tenderNumbers } }), 0);
    assert.equal(await User.countDocuments({ _id: user._id }), 0);
    await mongoose.disconnect();
  });

  await t.test('rejects unauthenticated access to profile and recommendations', async () => {
    const [profileResponse, recommendationsResponse] = await Promise.all([
      request.get('/api/contractor/profile'),
      request.get('/api/contractor/recommendations'),
    ]);
    assert.equal(profileResponse.status, 401);
    assert.equal(recommendationsResponse.status, 401);
  });

  await t.test('rejects non-contractor roles', async () => {
    const analyst = await User.create({
      name: 'Profile Test Analyst',
      email: `profile-analyst-${suffix}@example.com`,
      password: 'AnalystPassword123',
      role: 'analyst',
    });
    const analystToken = jwt.sign(
      { sub: analyst._id.toString(), role: 'analyst' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' },
    );
    const response = await request.get('/api/contractor/profile').set('Authorization', `Bearer ${analystToken}`);
    await User.deleteOne({ _id: analyst._id });
    assert.equal(response.status, 403);
  });

  await t.test('returns an incomplete-profile state without scoring defaults as a match', async () => {
    const response = await request
      .get('/api/contractor/recommendations')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(response.status, 200);
    assert.equal(response.body.profileReady, false);
    assert.deepEqual(response.body.data, []);
  });

  await t.test('validates business profile and saves it to the authenticated user', async () => {
    const invalid = await request
      .put('/api/contractor/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ minTenderValue: 100, maxTenderValue: 50 });
    assert.equal(invalid.status, 400);

    const response = await request
      .put('/api/contractor/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        businessName: 'Profile Test Works',
        categories: ['Civil Works'],
        state: 'Bihar',
        district: 'Patna',
        coverageDistricts: ['Gaya'],
        minTenderValue: 1_000_000,
        maxTenderValue: 10_000_000,
        eligibilityTerms: ['GST registration'],
        minimumPreparationDays: 14,
      });
    assert.equal(response.status, 200);
    assert.equal(response.body.profile.businessName, 'Profile Test Works');
    assert.equal(response.body.profile.categories[0], 'Civil Works');
    const stored = await User.findById(user._id);
    assert.equal(stored.contractorProfile.district, 'Patna');
  });

  await t.test('keeps a contractor profile private to its owner', async () => {
    const other = await User.create({
      name: 'Another Profile Contractor',
      email: `another-profile-${suffix}@example.com`,
      password: 'AnotherPassword123',
    });
    const otherToken = jwt.sign(
      { sub: other._id.toString(), role: 'contractor' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' },
    );
    const response = await request.get('/api/contractor/profile').set('Authorization', `Bearer ${otherToken}`);
    await User.deleteOne({ _id: other._id });
    assert.equal(response.status, 200);
    assert.equal(response.body.profile.district, '');
    assert.deepEqual(response.body.profile.categories, []);
  });

  await t.test('recommendations include scored listing provenance and exclude closed tenders', async () => {
    await Tender.create([
      {
        title: 'Profile Test Open Tender',
        tenderNumber: tenderNumbers[0],
        description: 'Tender record for isolated recommendation API verification.',
        department: 'Profile Test Department',
        category: 'Civil Works',
        location: { state: 'Bihar', district: 'Patna' },
        estimatedValue: 5_000_000,
        submissionDeadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        status: 'open',
        eligibility: ['GST registration'],
        sourceName: 'Profile test fixture',
        sourceReference: 'PROFILE-REFERENCE-001',
        sourceVerification: 'unverified',
        isDemo: true,
      },
      {
        title: 'Profile Test Closed Tender',
        tenderNumber: tenderNumbers[1],
        description: 'Closed tender record must not appear in active recommendations.',
        department: 'Profile Test Department',
        category: 'Civil Works',
        location: { state: 'Bihar', district: 'Patna' },
        estimatedValue: 5_000_000,
        submissionDeadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        status: 'closed',
        isDemo: false,
      },
      {
        title: 'Profile Test Expired Tender',
        tenderNumber: tenderNumbers[2],
        description: 'Expired tender record must not appear in active recommendations.',
        department: 'Profile Test Department',
        category: 'Civil Works',
        location: { state: 'Bihar', district: 'Patna' },
        estimatedValue: 5_000_000,
        submissionDeadline: new Date(Date.now() - 24 * 60 * 60 * 1000),
        status: 'open',
        isDemo: false,
      },
    ]);

    const response = await request
      .get('/api/contractor/recommendations')
      .set('Authorization', `Bearer ${token}`)
      .query({ limit: 50 });
    assert.equal(response.status, 200);
    assert.equal(response.body.profileReady, true);
    assert.deepEqual(response.body.weights, {
      category: 25,
      distance: 20,
      budget: 20,
      eligibility: 20,
      deadline: 15,
    });
    const openResult = response.body.data.find(({ tender }) => tender.tenderNumber === tenderNumbers[0]);
    assert.ok(openResult);
    assert.equal(openResult.match.score, 100);
    assert.equal(openResult.tender.isDemo, true);
    assert.equal(openResult.tender.sourceReference, 'PROFILE-REFERENCE-001');
    assert.ok(!response.body.data.some(({ tender }) => tender.tenderNumber === tenderNumbers[1]));
    assert.ok(!response.body.data.some(({ tender }) => tender.tenderNumber === tenderNumbers[2]));
    assert.ok(response.body.data.every(({ match }) => match.breakdown.length === 5));
  });
});
