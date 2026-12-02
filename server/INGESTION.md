# Government tender data ingestion

## Source investigation and current collection modes

| Source | Publicly observed behavior | Automated sync | Current supported mode |
| --- | --- | --- | --- |
| Bihar e-Procurement | The public portal exposes latest, cancelled, corrigendum, upcoming, and past tender sections. The existing adapter uses previously observed public service routes; no official API documentation or automation permission was found during this review. | Existing admin-triggered sync remains available. Permission is unverified; do not treat it as approved for scheduled or production-scale collection. | Admin-triggered sync and CSV/JSON import |
| CPPP eProcurement | Public pages display recent tender listings. The full Active Tenders view presents a CAPTCHA. Official Terms of Use say the tender material is owned by the relevant departments and reproduction requires permission from the owner. | Disabled. Do not automate the CAPTCHA-gated list or reproduce portal material before obtaining permission. | CSV/JSON import of an official downloaded export |
| GeM | The public `all-bids` page response inspected did not expose a usable tender listing. The portal's collection permission and a stable public export/API were not verified. Robots rules alone are not authorization. | Disabled. | CSV/JSON import of an official downloaded export |

Portal pages and policy reviewed:

- [Bihar e-Procurement](https://eproc2.bihar.gov.in/EPSV2Web/)
- [CPPP eProcurement](https://eprocure.gov.in/eprocure/app)
- [CPPP Terms of Use and Copyright Policy](https://eprocure.gov.in/eprocure/app?page=Disclaimer&service=page)
- [CPPP ePublish portal policies](https://eprocure.gov.in/epublish/app?page=Disclaimer&service=page)
- [GeM all bids](https://bidplus.gem.gov.in/all-bids)

No undocumented endpoints were added, no CAPTCHA or access control was bypassed, and TLS verification remains enabled. A source is marked connected only after both live-ingestion success and verified permission. None of the three sources currently meets both conditions.

## Admin API

All ingestion endpoints require an authenticated user with the `admin` role.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/admin/ingestion/bihar/sync` | Manually fetch the existing Bihar public listing adapter and upsert records |
| `POST` | `/api/admin/ingestion/:source/import` | Import one CSV or JSON file for `bihar`, `cppp`, or `gem` |
| `GET` | `/api/admin/ingestion/logs?page=1&limit=20` | Read paginated history across sources; optionally filter with `source=bihar`, `source=cppp`, or `source=gem` |
| `GET` | `/api/admin/ingestion/status` | Read per-source live/import history, connection state, and permission notes |

Imports support official downloaded exports that can be mapped to the normalized tender fields. Import only data you are authorized to reproduce; the importer does not grant that permission. CPPP and GeM imports do not establish that the portal permits automated collection or that a record is independently verified.

## Upload limits and validation

- One file part only; additional multipart fields/parts are rejected.
- Maximum file size is 5 MB.
- Accepted extensions are `.csv` and `.json`; MIME type is checked against the matching allowlist. MIME is client-supplied, so content is also parsed and validated.
- CSV and JSON may contain at most 5,000 data records; a larger file is rejected, not truncated.
- CSV must be valid UTF-8 with unique, non-empty headers. JSON must be valid UTF-8 JSON containing an array, `{ "records": [...] }`, or `{ "data": [...] }`.
- Tender rows require a source ID or reference and a valid title. Invalid rows are counted as skipped; a file with no valid rows is rejected.
- Uploaded files remain in memory; filenames are not used as filesystem paths.
- Source URLs and document URLs must use HTTPS and an exact allowlisted host for the selected portal. URL fields may be omitted; the importer does not invent a tender detail URL.

CSV accepts normalized aliases and common portal labels, for example:

```csv
Tender Reference Number,Tender Title,Department Name,Organization Name,State,District,Estimated Tender Value,Bid Closing Date,Original URL,Document URLs
```

Multiple document URLs may be separated with `|`. Leave unavailable fields blank.

## Provenance and status

- Bihar records fetched by the existing live adapter are marked `sourceVerification: verified` because they were received directly from the official Bihar host over normally verified HTTPS. This does not constitute portal permission or independent confirmation of every tender field.
- All CSV/JSON imports, including files labelled as official, are marked `sourceVerification: unverified`. A source name, uploaded file, or claimed URL does not establish authenticity.
- Imported status values are retained as `sourceStatus`; application `status` remains `unverified` until the record is verified through an approved source workflow.
- Demo records retain `isDemo: true` and take precedence over source labels in the UI. The UI distinguishes DEMO, verified, and unverified records and displays source/reference where available.
- Missing amounts, dates, department/category mappings, and document links are not fabricated.

## Counts, failures, and deduplication

`fetched` counts input rows. `processed` accounts for created, updated, skipped, and failed rows:

```text
processed = created + updated + skipped + failed
```

Progress is persisted after each accounted tender. A run with writes and record failures is `partial_success`; a run with failures and no completed row outcomes is `failed`; otherwise it is `succeeded`. Failure details stored in run logs are generic and do not include raw exception text or uploaded row contents.

Writes are sequential and **not transactional**. A partial failure does not roll back earlier writes. Per-record failures are counted and later records are still attempted. Progress is written after each tender update; a process or database failure between a tender write and its corresponding log update can leave the log behind by one operation. A run marked failed or partial must not be interpreted as a rollback.

Deduplication uses a normalized government reference as the stable source key when available, falling back to the source ID otherwise. Source keys are namespaced per portal. Existing source-record/reference matching, demo protections, and provenance-aware atomic updates are shared by all imports. Ambiguous identities are skipped rather than merged.

`lastSuccessfulSyncAt` includes only fully successful live runs. `lastSuccessfulImportAt` includes only fully successful imports. Partial runs appear in history but do not advance either timestamp. A source is shown as connected only after a successful live run fetched records and created or updated at least one record, and automated collection permission has been verified. No source currently meets both conditions.

## PDF handling

PDF retrieval is HTTPS-only and restricted to exact Bihar, CPPP, and GeM hosts. Every redirect destination is revalidated, unsafe protocols and hosts are rejected, and response bodies are limited to 15 MB while streaming. The generic PDF parser validates uploaded bytes and malformed files. No third-party hosts or arbitrary URLs are fetched.

## Remaining verification

- Obtain written permission or an official documented feed/API before enabling CPPP or GeM live collection. CPPP's CAPTCHA-gated active-tender page must not be automated or bypassed.
- Confirm CPPP/GeM export formats and permissions with the relevant portal/operator. No live CPPP/GeM record was collected by this implementation.
- Confirm permission for production-scale or scheduled Bihar collection; its currently implemented public service routes do not have official API documentation in the reviewed pages.
- Run a controlled approved-host sync with isolated test data and Atlas access before relying on live records. This implementation work does not itself verify a live portal fetch or a MongoDB write.
- Database integration tests require `TEST_MONGODB_URI` to point to a separate database whose name contains `test`; it must not equal `MONGODB_URI`. Without that setting, database-writing tests are skipped. Never point test runs at a production or user database.

Import the Postman collection at [`postman/TenderSaathi-Phase3.5.postman_collection.json`](./postman/TenderSaathi-Phase3.5.postman_collection.json).
