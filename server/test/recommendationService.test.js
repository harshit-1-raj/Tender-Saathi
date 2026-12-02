import assert from 'node:assert/strict';
import test from 'node:test';
import {
  rankTenderRecommendations,
  RECOMMENDATION_WEIGHTS,
  scoreTenderMatch,
} from '../src/services/recommendationService.js';

const now = new Date('2026-11-23T12:00:00.000Z');
const profile = {
  categories: ['Civil Works'],
  district: 'Patna',
  state: 'Bihar',
  coverageDistricts: ['Gaya'],
  minTenderValue: 1_000_000,
  maxTenderValue: 10_000_000,
  eligibilityTerms: ['GST registration', '3 years of experience'],
  minimumPreparationDays: 14,
};

function tender(overrides = {}) {
  return {
    category: 'Civil Works',
    location: { district: 'Patna', state: 'Bihar' },
    estimatedValue: 5_000_000,
    eligibility: ['GST registration', '3 years of experience'],
    submissionDeadline: '2026-12-07T12:00:00.000Z',
    ...overrides,
  };
}

test('recommendation weights total 100 percent', () => {
  assert.equal(Object.values(RECOMMENDATION_WEIGHTS).reduce((sum, weight) => sum + weight, 0), 100);
});

test('known complete match scores 100 and exposes each weighted factor', () => {
  const result = scoreTenderMatch(profile, tender(), now);
  assert.equal(result.score, 100);
  assert.equal(result.activeWeight, 100);
  assert.deepEqual(result.breakdown.map((factor) => factor.score), [100, 100, 100, 100, 100]);
  assert.deepEqual(result.breakdown.map((factor) => factor.contribution), [25, 20, 20, 20, 15]);
});

test('combined category, covered-district, partial eligibility, and short deadline scores are auditable', () => {
  const result = scoreTenderMatch(profile, tender({
    category: 'Supplies',
    location: { district: 'Gaya', state: 'Bihar' },
    eligibility: ['GST registration', 'Valid labour licence'],
    submissionDeadline: '2026-11-30T12:00:00.000Z',
  }), now);

  assert.equal(result.breakdown[0].score, 0);
  assert.equal(result.breakdown[1].score, 85);
  assert.equal(result.breakdown[2].score, 100);
  assert.equal(result.breakdown[3].score, 50);
  assert.equal(result.breakdown[4].score, 50);
  assert.equal(result.score, 55);
  assert.ok(result.breakdown[1].reasons[0].includes('declared service districts'));
  assert.ok(result.breakdown[3].reasons.some((reason) => reason.includes('Not matched')));
  assert.ok(result.breakdown[4].reasons.some((reason) => reason.includes('proportional')));
});

test('missing tender data is unavailable and remaining factors are normalized', () => {
  const result = scoreTenderMatch(profile, tender({
    category: undefined,
    location: {},
    estimatedValue: undefined,
    eligibility: undefined,
  }), now);

  assert.equal(result.score, 100);
  assert.equal(result.activeWeight, 15);
  assert.deepEqual(result.breakdown.map((factor) => factor.available), [false, false, false, false, true]);
  assert.equal(result.breakdown[4].contribution, 100);
  assert.ok(result.breakdown.slice(0, 4).every((factor) => factor.reasons.length > 0));
});

test('budget scores decay to zero at a 50 percent deviation from the nearest bound', () => {
  const result = scoreTenderMatch(profile, tender({ estimatedValue: 500_000 }), now);
  assert.equal(result.breakdown[2].score, 0);
  assert.ok(result.breakdown[2].reasons[1].includes('50%'));
});

test('eligibility comparison is exact, self-declared, and never presented as verification', () => {
  const result = scoreTenderMatch(profile, tender({ eligibility: ['gst registration', 'Different certificate'] }), now);
  const eligibility = result.breakdown.find((factor) => factor.key === 'eligibility');
  assert.equal(eligibility.score, 50);
  assert.ok(eligibility.reasons.some((reason) => reason.includes('do not verify legal eligibility')));
});

test('eligibility phrase normalization retains non-Latin text', () => {
  const hindiTerm = 'अनुभवी ठेकेदार';
  const result = scoreTenderMatch({
    ...profile,
    eligibilityTerms: [hindiTerm],
  }, tender({ eligibility: [hindiTerm] }), now);
  assert.equal(result.breakdown.find((factor) => factor.key === 'eligibility').score, 100);
});

test('expired deadline scores zero without overriding other factors', () => {
  const result = scoreTenderMatch(profile, tender({ submissionDeadline: '2026-11-23T11:59:00.000Z' }), now);
  assert.equal(result.breakdown.find((factor) => factor.key === 'deadline').score, 0);
  assert.equal(result.score, 85);
});

test('same-state unlisted districts use the documented coarse proxy, not kilometers', () => {
  const result = scoreTenderMatch(profile, tender({
    location: { district: 'Darbhanga', state: 'Bihar' },
  }), now);
  const distance = result.breakdown.find((factor) => factor.key === 'distance');
  assert.equal(distance.score, 35);
  assert.ok(distance.reasons.some((reason) => reason.includes('not a measured travel distance')));
});

test('missing state is unavailable instead of being treated as out of coverage', () => {
  const result = scoreTenderMatch(profile, tender({
    location: { district: 'Darbhanga' },
  }), now);
  const distance = result.breakdown.find((factor) => factor.key === 'distance');
  assert.equal(distance.available, false);
  assert.ok(distance.reasons[0].includes('State information is incomplete'));
});

test('a same-named district in another state is not treated as a home-district match', () => {
  const result = scoreTenderMatch(profile, tender({
    location: { district: 'Patna', state: 'Uttar Pradesh' },
  }), now);
  const distance = result.breakdown.find((factor) => factor.key === 'distance');
  assert.equal(distance.score, 0);
  assert.ok(distance.reasons[0].includes('outside your declared state'));
});

test('recommendations are ranked by score and respect the requested result limit', () => {
  const ranked = rankTenderRecommendations(profile, [
    { ...tender({ category: 'Supplies' }), tenderNumber: 'LOW' },
    { ...tender(), tenderNumber: 'HIGH' },
  ], { now, limit: 1 });
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].tender.tenderNumber, 'HIGH');
});
