import GeocodeCache from '../models/GeocodeCache.js';
import GeocodeRateLimit from '../models/GeocodeRateLimit.js';

const MAX_RESPONSE_BYTES = 64 * 1024;
const MIN_REQUEST_INTERVAL_MS = 1200;
let requestQueue = Promise.resolve();

export function normalizeLocation(district, state) {
  const cleanDistrict = district.trim().replace(/\s+/g, ' ');
  const cleanState = state.trim().replace(/\s+/g, ' ');
  return {
    district: cleanDistrict,
    state: cleanState,
    key: `${cleanDistrict.toLocaleLowerCase('en-IN')}|${cleanState.toLocaleLowerCase('en-IN')}`,
  };
}

export function buildNominatimUrl(district, state) {
  const baseUrl = process.env.NOMINATIM_BASE_URL || 'https://nominatim.openstreetmap.org';
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:' || base.username || base.password) {
    throw new Error('NOMINATIM_BASE_URL must be an HTTPS URL without embedded credentials');
  }
  const url = new URL('search', base.toString().endsWith('/') ? base : `${base}/`);
  url.searchParams.set('q', `${district}, ${state}, India`);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '1');
  url.searchParams.set('countrycodes', 'in');
  url.searchParams.set('addressdetails', '0');
  return url;
}

async function readLimitedJson(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Geocoding response had no body');

  const chunks = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw new Error('Geocoding response exceeded the size limit');
    }
    chunks.push(value);
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(body));
}

export function parseNominatimResult(results) {
  if (!Array.isArray(results)) throw new Error('Geocoding response was not a result list');
  if (results.length === 0) return { matched: false };

  const [result] = results;
  const latitude = Number(result.lat);
  const longitude = Number(result.lon);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
    || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error('Geocoding response contained invalid coordinates');
  }

  return {
    matched: true,
    latitude,
    longitude,
    displayName: typeof result.display_name === 'string' ? result.display_name.slice(0, 500) : undefined,
    osmType: typeof result.osm_type === 'string' ? result.osm_type.slice(0, 30) : undefined,
    osmId: result.osm_id == null ? undefined : String(result.osm_id).slice(0, 50),
  };
}

function enqueueDistrictLookup(location) {
  const request = requestQueue.then(async () => {
    const existing = await GeocodeCache.findOne({ key: location.key }).lean();
    if (existing) return existing;

    const contact = process.env.NOMINATIM_CONTACT?.trim();
    if (process.env.MAP_GEOCODING_ENABLED !== 'true'
      || !contact || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
      const error = new Error('District geocoding is disabled or not configured. Enable it and set a monitored NOMINATIM_CONTACT email.');
      error.statusCode = 503;
      throw error;
    }

    const now = new Date();
    const rateSlot = await GeocodeRateLimit.findOneAndUpdate(
      { _id: 'public-nominatim' },
      [{
        $set: {
          nextAllowedAt: {
            $add: [
              { $max: [{ $ifNull: ['$nextAllowedAt', now] }, now] },
              MIN_REQUEST_INTERVAL_MS,
            ],
          },
        },
      }],
      { upsert: true, returnDocument: 'before', updatePipeline: true },
    );
    const wait = (rateSlot?.nextAllowedAt?.getTime() || now.getTime()) - now.getTime();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));

    const response = await fetch(buildNominatimUrl(location.district, location.state), {
      headers: {
        Accept: 'application/json',
        'User-Agent': `TenderSaathi/1.0 (mailto:${contact})`,
      },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Nominatim returned HTTP ${response.status}`);
    const result = parseNominatimResult(await readLimitedJson(response));
    await GeocodeCache.updateOne(
      { key: location.key },
      {
        $setOnInsert: {
          ...location,
          ...result,
          fetchedAt: new Date(),
        },
      },
      { upsert: true },
    );
    return GeocodeCache.findOne({ key: location.key }).lean();
  });
  requestQueue = request.then(() => undefined, () => undefined);
  return request;
}

export async function geocodeDistrict(district, state) {
  const location = normalizeLocation(district, state);
  const cached = await GeocodeCache.findOne({ key: location.key }).lean();
  if (cached) return cached;

  return enqueueDistrictLookup(location);
}
