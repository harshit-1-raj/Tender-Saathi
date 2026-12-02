import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';
import supertest from 'supertest';
import { createApp } from '../src/app.js';
import GeocodeCache from '../src/models/GeocodeCache.js';
import GeocodeRateLimit from '../src/models/GeocodeRateLimit.js';
import {
  buildNominatimUrl,
  geocodeDistrict,
  normalizeLocation,
  parseNominatimResult,
} from '../src/services/geocodingService.js';
import mongoose from 'mongoose';
import { connectTestDatabase, testDatabaseOptions } from './helpers/testDatabase.js';

test('normalizes and encodes a district query for India', () => {
  const normalized = normalizeLocation('  New   Delhi ', ' Delhi ');
  assert.equal(normalized.district, 'New Delhi');
  assert.equal(normalized.state, 'Delhi');
  assert.equal(normalized.key, 'new delhi|delhi');

  const url = buildNominatimUrl('New Delhi', 'Delhi');
  assert.equal(url.origin, 'https://nominatim.openstreetmap.org');
  assert.equal(url.pathname, '/search');
  assert.equal(url.searchParams.get('q'), 'New Delhi, Delhi, India');
  assert.equal(url.searchParams.get('countrycodes'), 'in');
  assert.equal(url.searchParams.get('limit'), '1');
});

test('accepts valid district-level coordinates and caches no-match semantics', () => {
  assert.deepEqual(parseNominatimResult([]), { matched: false });
  assert.deepEqual(parseNominatimResult([{
    lat: '25.5941',
    lon: '85.1376',
    display_name: 'Patna, Bihar, India',
    osm_type: 'relation',
    osm_id: 123,
  }]), {
    matched: true,
    latitude: 25.5941,
    longitude: 85.1376,
    displayName: 'Patna, Bihar, India',
    osmType: 'relation',
    osmId: '123',
  });
});

test('rejects invalid external geocoder coordinates', () => {
  assert.throws(() => parseNominatimResult([{ lat: '91', lon: '85' }]), /invalid coordinates/);
  assert.throws(() => parseNominatimResult({ lat: '25', lon: '85' }), /result list/);
});

test('validates geocoder query shape without contacting the external service', async () => {
  const app = supertest(createApp());
  const response = await app.get('/api/geocode/district').query({ district: 'P', state: 'Bihar' });
  assert.equal(response.status, 400);
});

test('map config exposes runtime tile settings without exposing geocoder credentials', async () => {
  const response = await supertest(createApp()).get('/api/geocode/config');
  assert.equal(response.status, 200);
  assert.equal(response.body.data.tileUrl, process.env.MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png');
  assert.equal('contact' in response.body.data, false);
});

test('geocoding caches results and never calls a live provider during this fixture', testDatabaseOptions, async (t) => {
  await connectTestDatabase();
  await Promise.all([GeocodeCache.init(), GeocodeRateLimit.init()]);

  const savedEnvironment = {
    enabled: process.env.MAP_GEOCODING_ENABLED,
    contact: process.env.NOMINATIM_CONTACT,
    fetch: globalThis.fetch,
  };
  const location = normalizeLocation('Feature Test District', 'Feature Test State');
  await GeocodeCache.deleteMany({ key: location.key });
  await GeocodeRateLimit.deleteOne({ _id: 'public-nominatim' });
  let fetchCalls = 0;
  process.env.MAP_GEOCODING_ENABLED = 'true';
  process.env.NOMINATIM_CONTACT = 'operator@example.test';
  globalThis.fetch = async (url, options) => {
    fetchCalls += 1;
    assert.equal(new URL(url).hostname, new URL(process.env.NOMINATIM_BASE_URL || 'https://nominatim.openstreetmap.org').hostname);
    assert.match(options.headers['User-Agent'], /TenderSaathi\/1\.0/);
    return new Response(JSON.stringify([{
      lat: '25.5',
      lon: '85.1',
      display_name: 'Feature Test District, Feature Test State, India',
      osm_type: 'relation',
      osm_id: 100,
    }]), { headers: { 'Content-Type': 'application/json' } });
  };

  t.after(async () => {
    await GeocodeCache.deleteMany({ key: location.key });
    await GeocodeRateLimit.deleteOne({ _id: 'public-nominatim' });
    assert.equal(await GeocodeCache.countDocuments({ key: location.key }), 0);
    assert.equal(await GeocodeRateLimit.countDocuments({ _id: 'public-nominatim' }), 0);
    if (savedEnvironment.enabled === undefined) delete process.env.MAP_GEOCODING_ENABLED;
    else process.env.MAP_GEOCODING_ENABLED = savedEnvironment.enabled;
    if (savedEnvironment.contact === undefined) delete process.env.NOMINATIM_CONTACT;
    else process.env.NOMINATIM_CONTACT = savedEnvironment.contact;
    globalThis.fetch = savedEnvironment.fetch;
    await mongoose.disconnect();
  });

  const first = await geocodeDistrict(location.district, location.state);
  const second = await geocodeDistrict(location.district, location.state);
  assert.equal(first.latitude, 25.5);
  assert.equal(second.longitude, 85.1);
  assert.equal(fetchCalls, 1);
});

test('disabled geocoding does not contact the configured service', testDatabaseOptions, async (t) => {
  await connectTestDatabase();
  const savedEnabled = process.env.MAP_GEOCODING_ENABLED;
  const savedContact = process.env.NOMINATIM_CONTACT;
  const savedFetch = globalThis.fetch;
  const location = normalizeLocation('Disabled Test District', 'Disabled Test State');
  await GeocodeCache.deleteMany({ key: location.key });
  let fetchCalls = 0;
  process.env.MAP_GEOCODING_ENABLED = 'false';
  process.env.NOMINATIM_CONTACT = 'operator@example.test';
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error('The disabled integration must not fetch');
  };

  t.after(async () => {
    await GeocodeCache.deleteMany({ key: location.key });
    assert.equal(await GeocodeCache.countDocuments({ key: location.key }), 0);
    if (savedEnabled === undefined) delete process.env.MAP_GEOCODING_ENABLED;
    else process.env.MAP_GEOCODING_ENABLED = savedEnabled;
    if (savedContact === undefined) delete process.env.NOMINATIM_CONTACT;
    else process.env.NOMINATIM_CONTACT = savedContact;
    globalThis.fetch = savedFetch;
    await mongoose.disconnect();
  });

  await assert.rejects(
    geocodeDistrict(location.district, location.state),
    (error) => error.statusCode === 503,
  );
  assert.equal(fetchCalls, 0);
});
