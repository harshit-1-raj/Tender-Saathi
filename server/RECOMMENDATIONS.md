# Contractor Profiles and Tender Recommendations

## API

All routes require an authenticated `contractor` account:

- `GET /api/contractor/profile` returns the signed-in contractor's profile.
- `PUT /api/contractor/profile` validates and replaces that profile.
- `GET /api/contractor/recommendations?limit=20` returns ranked recommendations and per-factor explanations.

A profile needs at least one selected category and a home district before recommendations are generated. Profile values are self-declared; eligibility terms are not verified.

## Scoring

| Factor | Weight | Scoring rule |
|---|---:|---|
| Category | 25% | 100 for a selected-category match; 0 for a mismatch. |
| Distance | 20% | District-level proxy: home district 100; declared service district 85; other district in the same state 35; another state 0. No kilometer distance is inferred. |
| Budget | 20% | 100 inside the configured value range. Outside the nearest boundary, the score declines linearly to 0 at a 50% relative difference. |
| Eligibility | 20% | Share of listed tender criteria that exactly match normalized, self-declared profile terms. Phrase matches do not establish legal eligibility. |
| Deadline | 15% | Remaining days (rounded up to a whole day) divided by the contractor's minimum preparation days, capped at 100; expired or due-now deadlines score 0. A zero-day preparation preference scores future deadlines as 100. |

When a required profile or tender field is missing, that factor is marked unavailable and excluded. The available configured weights are then proportionally normalized to 100 for the total score. Each response includes the original factor weights, factor scores, normalized contributions, and reasons.

Recommendations include tenders marked `open` or `unverified` with a future or missing deadline. Closed, cancelled, and draft records are excluded. Demo records may be included for product evaluation and retain their `DEMO` provenance label.

## Verification

`npm test --prefix server` includes deterministic scoring examples and isolated database-backed profile/recommendation API tests. Test data uses the dedicated test database configuration and is removed by test teardown.
