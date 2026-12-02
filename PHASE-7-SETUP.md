# TenderSaathi Phase 7: Saved Tenders, Profitability, and Map

Phase 7 adds contractor-owned saved tenders, a user-input profitability estimate, and a district-level tender map. Notifications, the expanded admin panel, broader security work, and deployment belong to later phases and are not included here.

## Setup

1. Install the existing server and client dependencies:

   ```sh
   cd server && npm install
   cd ../client && npm install
   ```

2. Configure `server/.env` using `server/.env.example`. Set a MongoDB database URI, a unique `JWT_SECRET` (for example, generate one with `openssl rand -base64 32`), `CLIENT_URL`, and `COOKIE_SECURE=false` for local HTTP development. Do not use the example secret or database URI in a deployed environment.

3. Keep map geocoding disabled until the operator has reviewed the provider policy and entered a monitored contact address:

   ```dotenv
   MAP_GEOCODING_ENABLED=true
   NOMINATIM_CONTACT=operator@example.org
   NOMINATIM_BASE_URL=https://nominatim.openstreetmap.org
   ```

   Replace the example address with a real contact controlled by the operator. Leaving `MAP_GEOCODING_ENABLED=false` prevents uncached district lookups. The map can still display results already present in the geocode cache.

4. The map tile URL, attribution and copyright URL are read by the API at runtime:

   ```dotenv
   MAP_TILE_URL=https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png
   MAP_TILE_ATTRIBUTION=© OpenStreetMap contributors
   MAP_TILE_COPYRIGHT_URL=https://www.openstreetmap.org/copyright
   ```

   These can be replaced with an HTTPS tile provider the operator is authorized to use. Restart the API after changing server environment settings; no frontend code change is needed.

5. Start the server and client in separate terminals:

   ```sh
   cd server && npm run dev
   cd client && npm run dev
   ```

   Open the Vite URL and use the same host consistently (`localhost` or `127.0.0.1`).

## Feature behavior

- Contractors can save a tender from the explorer/detail view. `GET /api/contractor/saved-tenders`, `POST /api/contractor/saved-tenders/:tenderId`, and `DELETE /api/contractor/saved-tenders/:tenderId` require contractor authentication. A unique user/tender index makes repeated saves idempotent.
- Profitability is calculated in the browser from the contractor's expected revenue and estimated costs (materials, labour/subcontractors, equipment, logistics, non-refundable tender fee, and other costs/taxes). The tender's estimated value is only a prefill and must be reviewed. Refundable EMD is displayed as a cash requirement but is not included in expenses. The result is a planning estimate, not a bid recommendation or guarantee.
- The map is district-level only. Users select tenders and explicitly request a lookup for up to five distinct locations at a time; it does not automatically geocode the catalog. Search results are cached in MongoDB. Unmapped records remain listed; a district marker is not a precise project/site location.
- Missing tender state is no longer defaulted to Bihar, which avoids assigning national tenders an invented state. Existing database records are not auto-migrated; review old records whose state may have been populated by the former Bihar default before relying on their map pin.
- Nominatim calls go through the server, use an identifying User-Agent, and are globally queued through MongoDB at a minimum 1.2-second interval across API workers. Only HTTPS provider URLs are accepted. Do not submit confidential or personal information.

## OpenStreetMap service requirements

The public Nominatim and tile services have limited donated capacity. The current implementation is user-triggered, caches results, identifies the application, and displays attribution. Do not add scheduled/bulk lookups, autocomplete, or repeated catalog-wide geocoding. The public Nominatim policy sets a maximum of one request per second per application and may change; at higher traffic, use an authorized provider or a separately operated service and change the runtime endpoint/tile configuration. The public tile service is not a guaranteed production map CDN; review its current policy before deployment.

- [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/)
- [OSM Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/)
- [OpenStreetMap copyright and attribution](https://www.openstreetmap.org/copyright)

No live Nominatim lookup is performed by the automated tests. A manually initiated lookup requires an enabled configuration, database availability, network access, and compliance with the current provider policy.

## Tests

Run:

```sh
cd server && npm test
cd client && npm test
cd client && npm run build
cd client && npm run lint
```

Server database-backed integration tests require a dedicated `TEST_MONGODB_URI` whose database name contains `test` and which does not resolve to the production database. Without it, those tests are skipped; they must never run against `MONGODB_URI`.
