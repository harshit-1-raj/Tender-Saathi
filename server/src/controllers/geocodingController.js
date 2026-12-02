import { geocodeDistrict } from '../services/geocodingService.js';

function validHttpsUrl(value, fallback) {
  const url = new URL(value || fallback);
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Map provider URLs must use HTTPS and cannot contain credentials.');
  }
  return url.toString();
}

export function getMapConfiguration(req, res) {
  try {
    const tileUrl = process.env.MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const parsedTileUrl = new URL(tileUrl.replaceAll('{s}', 'a').replaceAll('{z}', '0').replaceAll('{x}', '0').replaceAll('{y}', '0'));
    if (parsedTileUrl.protocol !== 'https:' || parsedTileUrl.username || parsedTileUrl.password) {
      throw new Error('MAP_TILE_URL must use HTTPS and cannot contain credentials.');
    }

    return res.json({
      status: 'success',
      data: {
        tileUrl,
        attribution: process.env.MAP_TILE_ATTRIBUTION || '© OpenStreetMap contributors',
        copyrightUrl: validHttpsUrl(
          process.env.MAP_TILE_COPYRIGHT_URL,
          'https://www.openstreetmap.org/copyright',
        ),
        geocodingEnabled: process.env.MAP_GEOCODING_ENABLED === 'true'
          && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.NOMINATIM_CONTACT?.trim() || ''),
      },
    });
  } catch {
    return res.status(500).json({
      status: 'error',
      message: 'Map provider configuration is invalid.',
    });
  }
}

export async function geocodeTenderDistrict(req, res) {
  try {
    const result = await geocodeDistrict(req.validatedQuery.district, req.validatedQuery.state);
    return res.json({
      status: 'success',
      data: result,
      attribution: '© OpenStreetMap contributors',
      precision: 'District-level location; not a precise tender site address.',
    });
  } catch (error) {
    if (error.statusCode === 503) {
      return res.status(503).json({ status: 'error', message: error.message });
    }
    return res.status(502).json({
      status: 'error',
      message: 'District geocoding is temporarily unavailable.',
    });
  }
}
