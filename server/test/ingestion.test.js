import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import supertest from 'supertest';
import { createApp } from '../src/app.js';
import IngestionLog from '../src/models/IngestionLog.js';
import Tender from '../src/models/Tender.js';
import User from '../src/models/User.js';
import { BiharEprocAdapter } from '../src/services/ingestion/adapters/biharEprocAdapter.js';
import { cpppAdapter } from '../src/services/ingestion/adapters/cpppAdapter.js';
import { gemAdapter } from '../src/services/ingestion/adapters/gemAdapter.js';
import { upsertSourceTenders } from '../src/services/ingestion/deduplicationService.js';
import { extractOfficialPdfText, extractPdfText } from '../src/services/ingestion/parsers/pdfParser.js';
import { parseBiharListing, parseImportFile } from '../src/services/ingestion/parsers/tenderParser.js';
import {
  normalizeAmount,
  normalizeBiharTender,
  normalizeImportedTender,
  normalizeSourceDate,
} from '../src/services/ingestion/normalizers/tenderNormalizer.js';
import { connectTestDatabase, testDatabaseOptions } from './helpers/testDatabase.js';

const sourceListingUrl = 'https://eproc2.bihar.gov.in/EPSV2Web/openarea/tenderListingPage.action#latestTenders';

test('all ingestion endpoints reject unauthenticated requests', async () => {
  const request = supertest(createApp());
  const responses = await Promise.all([
    request.post('/api/admin/ingestion/bihar/sync'),
    request.post('/api/admin/ingestion/bihar/import'),
    request.post('/api/admin/ingestion/cppp/import'),
    request.post('/api/admin/ingestion/gem/import'),
    request.get('/api/admin/ingestion/logs'),
    request.get('/api/admin/ingestion/status'),
  ]);
  assert.deepEqual(responses.map((response) => response.status), [401, 401, 401, 401, 401, 401]);
});

test('Bihar adapter calls the observed public listing and lookup routes', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (input, options) => {
    const url = new URL(input);
    requests.push({ path: `${url.pathname}${url.search}`, method: options.method, body: options.body });
    const response = url.pathname.endsWith('/getTenderList')
      ? [{ currentOrgTenderId: 139260, currentdescription: 'An observed public tender listing record' }]
      : url.pathname.includes('loadAllDeptWithParent')
        ? [{ organizationId: 800, organizationName: 'A department' }]
        : { procCatList: [{ proccatId: 1557, description: 'CIVIL' }] };
    return new Response(JSON.stringify(response), {
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const source = await new BiharEprocAdapter().fetchListings();
    assert.equal(source.records[0].currentOrgTenderId, 139260);
    assert.equal(source.departments[0].organizationId, 800);
    assert.equal(source.categories[0].proccatId, 1557);
    assert.deepEqual(requests.map(({ path }) => path).sort(), [
      '/EPSV2Web/rest/master/showRfqCategoryRfqTypeProcCatBidPartList',
      '/EPSV2Web/rest/openarea/getTenderList',
      '/EPSV2Web/rest/organization/loadAllDeptWithParent?orgId=538',
    ]);
    assert.ok(requests.every(({ method }) => method === 'POST'));
    assert.equal(JSON.parse(requests.find(({ path }) => path.endsWith('/getTenderList')).body).orgId, '538');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('portal response size is enforced while reading the response stream', async () => {
  const originalFetch = globalThis.fetch;
  const oversizedChunk = new Uint8Array(15 * 1024 * 1024 + 1);
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    if (url.pathname.endsWith('/getTenderList')) {
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(oversizedChunk);
          controller.close();
        },
      }), { headers: { 'content-length': '1' } });
    }
    return new Response(url.pathname.includes('showRfqCategory')
      ? JSON.stringify({ procCatList: [] })
      : '[]', { headers: { 'content-type': 'application/json' } });
  };

  try {
    await assert.rejects(() => new BiharEprocAdapter().fetchListings(), /size limit/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Bihar source parsing and status provenance remain explicit', () => {
  const parsed = parseBiharListing([
    {
      currentOrgTenderId: 139260,
      currenttenderrefno: 'RE NIT 08/2026-27',
      currentdescription: 'Design, Build, construct, install, and commissioning of Material Recovery Facility (MRF) of 05 TPD for dry waste along with operation and maintenance of the plant for 5 years.',
      currentdeptid: 800,
      currentproccatid: 1557,
      currentstatus: 3,
      currentTenderPublishDate: 1788858995000,
      currentbidEndDate: 1795426200000,
      currentbidOpenDate: 1795678200000,
      currentpacamt: null,
    },
    { currentOrgTenderId: null, currentdescription: '' },
  ]);
  const normalized = normalizeBiharTender(parsed.records[0], {
    departments: new Map([['800', { organizationName: 'Urban Development and Housing Department' }]]),
    categories: new Map([['1557', { description: 'CIVIL' }]]),
    syncedAt: new Date('2026-11-23T09:00:00.000Z'),
    sourceVerification: 'verified',
  });
  const imported = normalizeBiharTender(parsed.records[0]);
  const referenceOnly = normalizeImportedTender({
    sourceReference: 'RE NIT 08/2026-27',
    tenderNumber: 'RE NIT 08/2026-27',
    title: 'A valid imported tender title',
    sourceUrl: sourceListingUrl,
  });

  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.rejected.length, 1);
  assert.equal(normalized.sourceRecordId, '139260');
  assert.equal(normalized.tenderNumber, 'RE NIT 08/2026-27');
  assert.equal(normalized.department, 'Urban Development and Housing Department');
  assert.equal(normalized.category, 'Civil Works');
  assert.equal(normalized.estimatedValue, undefined);
  assert.equal(normalized.status, 'unverified');
  assert.equal(normalized.sourceVerification, 'verified');
  assert.equal(imported.sourceVerification, 'unverified');
  assert.equal(normalized.sourceKey, referenceOnly.sourceKey);
  assert.equal(normalized.sourceUrl, sourceListingUrl);
  assert.equal(normalizeAmount('₹ 10,236,400'), 10236400);
  assert.equal(normalizeSourceDate('24-11-2026 03:30 PM').toISOString(), '2026-11-24T10:00:00.000Z');
});

test('CPPP and GeM imports use source-specific identity and official URL allowlists', () => {
  const cpppRecord = normalizeImportedTender({
    sourceReference: 'CPPP/2026/001',
    tenderNumber: 'CPPP/2026/001',
    title: 'A CPPP tender imported from an official download',
    status: 'open',
    sourceUrl: 'https://eprocure.gov.in/eprocure/app',
  }, { sourceAdapter: cpppAdapter });
  const gemRecord = normalizeImportedTender({
    sourceRecordId: 'GEM/2026/B/12345',
    tenderNumber: 'GEM/2026/B/12345',
    title: 'A GeM bid imported from an official download',
  }, { sourceAdapter: gemAdapter });

  assert.equal(cpppRecord.sourceName, 'CPPP eProcurement');
  assert.match(cpppRecord.sourceKey, /^cppp-eproc:/);
  assert.equal(cpppRecord.status, 'unverified');
  assert.equal(cpppRecord.sourceStatus, 'open');
  assert.equal(cpppRecord.sourceUrl, 'https://eprocure.gov.in/eprocure/app');
  assert.equal(gemRecord.sourceName, 'Government e Marketplace (GeM)');
  assert.match(gemRecord.sourceKey, /^gem:/);
  assert.equal(gemRecord.sourceUrl, undefined);
  assert.equal(gemAdapter.liveSync.enabled, false);
  assert.equal(cpppAdapter.liveSync.enabled, false);
  assert.throws(() => normalizeImportedTender({
    sourceReference: 'CPPP/2026/002',
    title: 'A CPPP tender with an untrusted source URL',
    sourceUrl: 'https://example.com/tender',
  }, { sourceAdapter: cpppAdapter }), /approved official CPPP eProcurement host/);
  assert.throws(() => normalizeImportedTender({
    sourceReference: 'CPPP/2026/003',
    title: 'A CPPP tender with an unsafe port',
    sourceUrl: 'https://eprocure.gov.in:8443/tender',
  }, { sourceAdapter: cpppAdapter }), /approved official CPPP eProcurement host/);
  assert.throws(() => normalizeImportedTender({
    sourceReference: 'GEM/2026/B/12346',
    title: 'A GeM tender with an untrusted document URL',
    documentUrls: ['https://example.com/document.pdf'],
  }, { sourceAdapter: gemAdapter }), /approved official Government e Marketplace/);
});

test('CSV and JSON imports enforce their row, byte, and content limits', () => {
  const headers = 'Tender/RFQ ID,Tender Description\n';
  const row = (number) => `${number},A valid procurement tender ${number}`;
  const fiveThousandRows = Buffer.from(
    headers + Array.from({ length: 5000 }, (_, index) => row(index + 1)).join('\n'),
  );
  const fiveThousandOneRows = Buffer.from(
    headers + Array.from({ length: 5001 }, (_, index) => row(index + 1)).join('\n'),
  );
  const accepted = parseImportFile(fiveThousandRows, 'official.csv');
  assert.equal(accepted.records.length, 5000);
  const referenceOnlyCsv = parseImportFile(Buffer.from(
    'Tender/RFQ ID,Reference No.,Tender Description\n'
      + ',REF-ONLY-1,A valid reference-only CSV tender',
  ), 'reference-only.csv');
  assert.equal(referenceOnlyCsv.records[0].tenderNumber, 'REF-ONLY-1');
  const cpppExport = parseImportFile(Buffer.from(
    'Tender Reference Number,Tender Title,Department Name,Bid Closing Date\n'
      + 'CPPP-REF-2,A CPPP tender from a CSV export,Public Works,2027-01-15',
  ), 'cppp-export.csv');
  assert.equal(cpppExport.records[0].sourceReference, 'CPPP-REF-2');
  assert.equal(cpppExport.records[0].tenderNumber, 'CPPP-REF-2');
  assert.equal(cpppExport.records[0].title, 'A CPPP tender from a CSV export');
  assert.equal(cpppExport.records[0].department, 'Public Works');
  assert.equal(cpppExport.records[0].submissionDeadline, '2027-01-15');
  assert.throws(
    () => parseImportFile(fiveThousandOneRows, 'official.csv'),
    /more than 5000 data rows/,
  );

  const tooManyJsonRows = Buffer.from(JSON.stringify({
    records: Array.from({ length: 5001 }, (_, index) => ({
      sourceRecordId: String(index),
      title: 'A valid procurement tender',
    })),
  }));
  assert.throws(() => parseImportFile(tooManyJsonRows, 'official.json'), /5,000 records/);
  assert.throws(() => parseImportFile(Buffer.from('{bad'), 'official.json'), /invalid JSON/);
  assert.throws(() => parseImportFile(Buffer.from('id,title\n1,test'), 'official.txt'), /Only CSV and JSON/);
  assert.throws(() => parseImportFile(Buffer.from([0xff, 0xfe]), 'official.json'), /valid UTF-8/);
  assert.throws(
    () => parseImportFile(Buffer.from('Unknown,Columns\none,two'), 'wrong-content.csv'),
    /does not contain any valid tender records/,
  );
  assert.throws(() => parseImportFile(Buffer.alloc(0), 'empty.csv'), /empty or exceeds/);
  assert.throws(() => parseImportFile(Buffer.alloc(5 * 1024 * 1024 + 1), 'large.json'), /empty or exceeds/);
});

test('PDF input rejects malformed data and unsafe redirect destinations', async () => {
  await assert.rejects(() => extractPdfText(Buffer.from('not a PDF')), /not a PDF/);
  await assert.rejects(() => extractPdfText(Buffer.from('%PDF-not a valid document')), /./);

  const originalFetch = globalThis.fetch;
  const requestedUrls = [];
  globalThis.fetch = async (input) => {
    requestedUrls.push(String(input));
    const location = requestedUrls.length === 1
      ? '/public/document.pdf'
      : 'http://127.0.0.1/private.pdf';
    return new Response(null, { status: 302, headers: { location } });
  };
  try {
    await assert.rejects(
      () => extractOfficialPdfText('https://eprocure.gov.in:8443/public/document.pdf'),
      /official Bihar e-Procurement host/,
    );
    assert.equal(requestedUrls.length, 0);
    await assert.rejects(
      () => extractOfficialPdfText('https://eproc2.bihar.gov.in/EPSV2Web/public/document.pdf'),
      /official Bihar e-Procurement host/,
    );
    assert.equal(requestedUrls.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('PDF response size is enforced while reading the response stream', async () => {
  const originalFetch = globalThis.fetch;
  const oversizedChunk = new Uint8Array(15 * 1024 * 1024 + 1);
  globalThis.fetch = async () => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(oversizedChunk);
      controller.close();
    },
  }), {
    headers: {
      'content-length': '1',
      'content-type': 'application/pdf',
    },
  });
  try {
    await assert.rejects(
      () => extractOfficialPdfText('https://eproc2.bihar.gov.in/document.pdf'),
      /15 MB processing limit/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('database-backed ingestion hardening', testDatabaseOptions, async (t) => {
  await connectTestDatabase();
  const request = supertest(createApp());
  const suffix = `test-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const adminEmail = `ingestion-admin-${suffix}@example.test`;
  const contractorEmail = `ingestion-contractor-${suffix}@example.test`;
  const admin = await User.create({
    name: 'Isolated Ingestion Admin',
    email: adminEmail,
    password: 'IngestionPassword123',
    role: 'admin',
  });
  const contractor = await User.create({
    name: 'Isolated Ingestion Contractor',
    email: contractorEmail,
    password: 'IngestionPassword123',
    role: 'contractor',
  });
  const tokenFor = (user) => jwt.sign(
    { sub: user._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: '1h' },
  );
  const adminToken = tokenFor(admin);
  const contractorToken = tokenFor(contractor);
  const tenderNumbers = [];
  const sourceKeys = [];

  t.after(async () => {
    const fixturePrefix = new RegExp(`^${suffix}`);
    const tenderFilter = {
      $or: [
        { tenderNumber: { $in: tenderNumbers } },
        { sourceKey: { $in: sourceKeys } },
        { sourceRecordId: fixturePrefix },
        { sourceReference: fixturePrefix },
        { tenderNumber: fixturePrefix },
      ],
    };
    const logFilter = { triggeredBy: { $in: [admin._id, contractor._id] } };
    const userFilter = { _id: { $in: [admin._id, contractor._id] } };
    try {
      await Tender.deleteMany(tenderFilter);
      await IngestionLog.deleteMany(logFilter);
      await User.deleteMany(userFilter);
      assert.equal(await Tender.countDocuments(tenderFilter), 0);
      assert.equal(await IngestionLog.countDocuments(logFilter), 0);
      assert.equal(await User.countDocuments(userFilter), 0);
    } finally {
      await mongoose.disconnect();
    }
  });

  const protectedRequests = [
    () => request.post('/api/admin/ingestion/bihar/sync'),
    () => request.post('/api/admin/ingestion/bihar/import'),
    () => request.post('/api/admin/ingestion/cppp/import'),
    () => request.post('/api/admin/ingestion/gem/import'),
    () => request.get('/api/admin/ingestion/logs'),
    () => request.get('/api/admin/ingestion/status'),
  ];
  for (const invoke of protectedRequests) {
    const response = await invoke().set('Authorization', `Bearer ${contractorToken}`);
    assert.equal(response.status, 403);
  }

  const uploadAuth = `Bearer ${adminToken}`;
  const wrongMime = await request
    .post('/api/admin/ingestion/bihar/import')
    .set('Authorization', uploadAuth)
    .attach('file', Buffer.from('{"records":[]}'), { filename: 'tenders.json', contentType: 'text/csv' });
  assert.equal(wrongMime.status, 400);

  const wrongExtension = await request
    .post('/api/admin/ingestion/bihar/import')
    .set('Authorization', uploadAuth)
    .attach('file', Buffer.from('{"records":[]}'), { filename: 'tenders.txt', contentType: 'application/json' });
  assert.equal(wrongExtension.status, 400);

  const extraField = await request
    .post('/api/admin/ingestion/bihar/import')
    .set('Authorization', uploadAuth)
    .field('unexpected', 'value')
    .attach('file', Buffer.from('{"records":[]}'), { filename: 'tenders.json', contentType: 'application/json' });
  assert.equal(extraField.status, 400);

  const multipleFiles = await request
    .post('/api/admin/ingestion/bihar/import')
    .set('Authorization', uploadAuth)
    .attach('file', Buffer.from('{"records":[]}'), { filename: 'first.json', contentType: 'application/json' })
    .attach('file', Buffer.from('{"records":[]}'), { filename: 'second.json', contentType: 'application/json' });
  assert.equal(multipleFiles.status, 400);

  const oversizeUpload = await request
    .post('/api/admin/ingestion/bihar/import')
    .set('Authorization', uploadAuth)
    .attach('file', Buffer.alloc(5 * 1024 * 1024 + 1), { filename: 'large.json', contentType: 'application/json' });
  assert.equal(oversizeUpload.status, 413);

  const referenceOnly = `${suffix}-reference-only`;
  const importedTenderNumber = `${suffix}-imported-reference`;
  tenderNumbers.push(importedTenderNumber);
  sourceKeys.push(`bihar-eproc:${importedTenderNumber}`);
  const importPayload = Buffer.from(JSON.stringify({ records: [{
    tenderNumber: importedTenderNumber,
    sourceReference: referenceOnly,
    title: 'A reference-only imported government tender',
    sourceUrl: sourceListingUrl,
  }] }));
  const importResponse = await request
    .post('/api/admin/ingestion/bihar/import')
    .set('Authorization', uploadAuth)
    .attach('file', importPayload, { filename: 'official-listing.json', contentType: 'application/json' });

  assert.equal(importResponse.status, 200);
  assert.equal(importResponse.body.data.status, 'succeeded');
  assert.equal(importResponse.body.data.fetched, 1);
  assert.equal(importResponse.body.data.processed, 1);
  assert.equal(importResponse.body.data.created, 1);
  assert.equal(importResponse.body.data.sourceName, 'Bihar e-Procurement');

  const cpppTenderNumber = `${suffix}-cppp-reference`;
  tenderNumbers.push(cpppTenderNumber);
  sourceKeys.push(`cppp-eproc:reference:${encodeURIComponent(cpppTenderNumber.toUpperCase())}`);
  const cpppImport = Buffer.from(JSON.stringify({ records: [{
    sourceReference: cpppTenderNumber,
    title: 'A CPPP tender from an official downloaded export',
    sourceUrl: 'https://eprocure.gov.in/eprocure/app',
  }] }));
  const cpppResponse = await request
    .post('/api/admin/ingestion/cppp/import')
    .set('Authorization', uploadAuth)
    .attach('file', cpppImport, { filename: 'cppp-export.json', contentType: 'application/json' });
  assert.equal(cpppResponse.status, 200);
  assert.equal(cpppResponse.body.data.sourceName, 'CPPP eProcurement');
  assert.equal(cpppResponse.body.data.created, 1);
  const cpppTender = await Tender.findOne({ tenderNumber: cpppTenderNumber });
  assert.equal(cpppTender.sourceVerification, 'unverified');
  assert.equal(cpppTender.sourceName, 'CPPP eProcurement');
  const cpppCsvDuplicate = Buffer.from(
    'Tender Reference Number,Tender Title,Original URL\n'
      + `${cpppTenderNumber},A CPPP tender updated through CSV,https://eprocure.gov.in/eprocure/app\n`,
  );
  const cpppDuplicateResponse = await request
    .post('/api/admin/ingestion/cppp/import')
    .set('Authorization', uploadAuth)
    .attach('file', cpppCsvDuplicate, { filename: 'cppp-update.csv', contentType: 'text/csv' });
  assert.equal(cpppDuplicateResponse.status, 200);
  assert.equal(cpppDuplicateResponse.body.data.created, 0);
  assert.equal(cpppDuplicateResponse.body.data.updated, 1);
  assert.equal(await Tender.countDocuments({ tenderNumber: cpppTenderNumber }), 1);
  assert.equal(
    (await Tender.findOne({ tenderNumber: cpppTenderNumber })).title,
    'A CPPP tender updated through CSV',
  );

  const gemTenderNumber = `${suffix}-gem-reference`;
  tenderNumbers.push(gemTenderNumber);
  sourceKeys.push(`gem:reference:${encodeURIComponent(gemTenderNumber.toUpperCase())}`);
  const gemImport = Buffer.from(JSON.stringify({ records: [{
    sourceReference: gemTenderNumber,
    title: 'A GeM bid from an official downloaded export',
  }] }));
  const gemResponse = await request
    .post('/api/admin/ingestion/gem/import')
    .set('Authorization', uploadAuth)
    .attach('file', gemImport, { filename: 'gem-export.json', contentType: 'application/json' });
  assert.equal(gemResponse.status, 200);
  assert.equal(gemResponse.body.data.sourceName, 'Government e Marketplace (GeM)');
  assert.equal(gemResponse.body.data.created, 1);
  assert.equal((await Tender.findOne({ tenderNumber: gemTenderNumber })).sourceUrl, undefined);

  const csvTenderNumber = `${suffix}-csv-reference`;
  tenderNumbers.push(csvTenderNumber);
  const csvImport = Buffer.from(
    'Tender/RFQ ID,Reference No.,Tender Description,Original URL\n'
      + `,${csvTenderNumber},A valid CSV-imported tender record,${sourceListingUrl}\n`,
  );
  const csvResponse = await request
    .post('/api/admin/ingestion/bihar/import')
    .set('Authorization', uploadAuth)
    .attach('file', csvImport, { filename: 'official-listing.csv', contentType: 'text/csv' });
  assert.equal(csvResponse.status, 200);
  assert.equal(csvResponse.body.data.mode, 'csv-import');
  assert.equal(csvResponse.body.data.created, 1);
  assert.equal(await Tender.countDocuments({ tenderNumber: csvTenderNumber }), 1);

  const secretMarker = `secret-${suffix}`;
  const malformedResponse = await request
    .post('/api/admin/ingestion/bihar/import')
    .set('Authorization', uploadAuth)
    .attach('file', Buffer.from(`{"private":"${secretMarker}"`), {
      filename: 'malformed.json',
      contentType: 'application/json',
    });
  assert.equal(malformedResponse.status, 400);
  const malformedLog = await IngestionLog.findById(malformedResponse.body.runId);
  assert.equal(malformedLog.status, 'failed');
  assert.doesNotMatch(malformedLog.error, new RegExp(secretMarker));

  const liveEquivalent = normalizeBiharTender({
    currentOrgTenderId: `portal-${suffix}`,
    currenttenderrefno: referenceOnly,
    currentdescription: 'A reference-only imported government tender with updated portal description',
  }, { sourceVerification: 'verified' });
  sourceKeys.push(liveEquivalent.sourceKey);
  const dedupResult = await upsertSourceTenders([liveEquivalent]);
  assert.equal(dedupResult.created, 0);
  assert.equal(dedupResult.updated, 1);
  assert.equal(await Tender.countDocuments({ sourceReference: referenceOnly }), 1);
  const deduplicated = await Tender.findOne({ sourceReference: referenceOnly });
  assert.equal(deduplicated.sourceRecordId, `portal-${suffix}`);
  assert.equal(deduplicated.sourceVerification, 'verified');
  const staleImport = normalizeImportedTender({
    tenderNumber: referenceOnly,
    sourceReference: referenceOnly,
    title: 'A stale import must not replace the live verified source record',
    sourceUrl: sourceListingUrl,
  });
  const protectedLiveResult = await upsertSourceTenders([staleImport]);
  assert.equal(protectedLiveResult.skipped, 1);
  assert.match(protectedLiveResult.skippedRows[0].reason, /verified live-source/);
  assert.equal(
    (await Tender.findOne({ sourceReference: referenceOnly })).title,
    'A reference-only imported government tender with updated portal description',
  );

  const collisionNumber = `${suffix}-existing-tender-number`;
  const partialSuccessNumber = `${suffix}-partial-success`;
  tenderNumbers.push(collisionNumber, partialSuccessNumber);
  const legacyTender = await Tender.create({
    title: 'A legacy tender with a colliding government number',
    tenderNumber: collisionNumber,
    sourceName: 'Manual entry',
    isDemo: false,
  });
  const partialPayload = Buffer.from(JSON.stringify({ records: [
    {
      sourceRecordId: `${suffix}-partial-success-id`,
      tenderNumber: partialSuccessNumber,
      title: 'A valid import row before a database conflict',
      sourceUrl: sourceListingUrl,
    },
    {
      sourceRecordId: `${suffix}-partial-failure-id`,
      tenderNumber: collisionNumber,
      title: 'An import row that conflicts with an existing tender number',
      sourceUrl: sourceListingUrl,
    },
  ] }));
  sourceKeys.push(
    `bihar-eproc:${suffix}-partial-success-id`,
    `bihar-eproc:${suffix}-partial-failure-id`,
  );
  const partialResponse = await request
    .post('/api/admin/ingestion/bihar/import')
    .set('Authorization', uploadAuth)
    .attach('file', partialPayload, { filename: 'partial-import.json', contentType: 'application/json' });
  assert.equal(partialResponse.status, 200);
  assert.equal(partialResponse.body.status, 'partial_success');
  assert.equal(partialResponse.body.data.status, 'partial_success');
  assert.equal(partialResponse.body.data.fetched, 2);
  assert.equal(partialResponse.body.data.processed, 2);
  assert.equal(partialResponse.body.data.created, 1);
  assert.equal(partialResponse.body.data.failed, 1);
  const partialLog = await IngestionLog.findById(partialResponse.body.data.runId);
  assert.equal(partialLog.status, 'partial_success');
  assert.equal(partialLog.created, 1);
  assert.equal(partialLog.failed, 1);
  assert.equal(partialLog.failureDetails.length, 1);
  await Tender.deleteOne({ _id: legacyTender._id });

  const liveSyncFixtureAt = new Date(Date.now() - 60_000);
  await IngestionLog.create({
    sourceName: 'Bihar e-Procurement',
    mode: 'live',
    status: 'succeeded',
    startedAt: liveSyncFixtureAt,
    completedAt: liveSyncFixtureAt,
    triggeredBy: admin._id,
    fetched: 0,
    processed: 0,
  });

  const demoNumber = `${suffix}-demo-conflict`;
  const demoKey = `bihar-eproc:${suffix}-demo-id`;
  tenderNumbers.push(demoNumber);
  sourceKeys.push(demoKey);
  await Tender.create({
    title: 'A protected demo tender record',
    tenderNumber: demoNumber,
    sourceReference: `${suffix}-demo-reference`,
    sourceName: 'Bihar e-Procurement',
    sourceRecordId: `${suffix}-demo-id`,
    sourceKey: demoKey,
    isDemo: true,
  });
  const demoUpdate = normalizeBiharTender({
    currentOrgTenderId: `${suffix}-demo-id`,
    currenttenderrefno: `${suffix}-demo-reference`,
    currentdescription: 'A government record that must not overwrite the demo record',
  });
  const demoResult = await upsertSourceTenders([demoUpdate]);
  assert.equal(demoResult.skipped, 1);
  assert.equal(demoResult.updated, 0);
  assert.equal((await Tender.findOne({ tenderNumber: demoNumber })).title, 'A protected demo tender record');

  const partialRecords = [
    normalizeBiharTender({
      currentOrgTenderId: `${suffix}-partial-one`,
      currenttenderrefno: `${suffix}-partial-one`,
      currentdescription: 'A valid first tender record for partial failure accounting',
    }),
    {
      sourceKey: `bihar-eproc:${suffix}-invalid`,
      sourceName: 'Bihar e-Procurement',
      sourceRecordId: `${suffix}-invalid`,
      tenderNumber: `${suffix}-invalid`,
      title: 'bad',
      isDemo: false,
    },
    normalizeBiharTender({
      currentOrgTenderId: `${suffix}-partial-two`,
      currenttenderrefno: `${suffix}-partial-two`,
      currentdescription: 'A valid final tender record after one validation failure',
    }),
  ];
  tenderNumbers.push(`${suffix}-partial-one`, `${suffix}-partial-two`, `${suffix}-invalid`);
  sourceKeys.push(...partialRecords.map((record) => record.sourceKey));
  const partial = await upsertSourceTenders(partialRecords);
  assert.equal(partial.processed, 3);
  assert.equal(partial.created, 2);
  assert.equal(partial.failed, 1);
  assert.equal(partial.failedRows.length, 1);
  assert.equal(await Tender.countDocuments({ sourceKey: { $in: [partialRecords[0].sourceKey, partialRecords[2].sourceKey] } }), 2);

  const [statusResponse, logsResponse] = await Promise.all([
    request.get('/api/admin/ingestion/status').set('Authorization', uploadAuth),
    request.get('/api/admin/ingestion/logs').set('Authorization', uploadAuth),
  ]);
  assert.equal(statusResponse.status, 200);
  assert.equal(
    new Date(statusResponse.body.data.lastSuccessfulSyncAt).getTime(),
    liveSyncFixtureAt.getTime(),
  );
  assert.ok(statusResponse.body.data.lastSuccessfulImportAt);
  assert.equal(statusResponse.body.data.sources.length, 3);
  assert.equal(
    statusResponse.body.data.sources.find((source) => source.sourceId === 'cppp').connectionStatus,
    'not_verified',
  );
  assert.equal(
    statusResponse.body.data.sources.find((source) => source.sourceId === 'bihar').connectionStatus,
    'not_verified',
  );
  assert.equal(
    statusResponse.body.data.sources.find((source) => source.sourceId === 'gem').liveSync,
    'disabled',
  );
  assert.equal(statusResponse.body.data.latestImportRun.mode, 'json-import');
  assert.equal(statusResponse.body.data.latestImportRun.status, 'partial_success');
  assert.equal(statusResponse.body.data.latestLiveRun.mode, 'live');
  assert.equal(statusResponse.body.data.latestLiveRun.status, 'succeeded');
  assert.equal(logsResponse.status, 200);
  assert.ok(logsResponse.body.pagination.total >= 1);
  const cpppLogs = await request
    .get('/api/admin/ingestion/logs?source=cppp')
    .set('Authorization', uploadAuth);
  assert.equal(cpppLogs.status, 200);
  assert.equal(cpppLogs.body.data[0].sourceName, 'CPPP eProcurement');
});
