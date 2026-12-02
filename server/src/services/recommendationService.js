export const RECOMMENDATION_WEIGHTS = Object.freeze({
  category: 25,
  distance: 20,
  budget: 20,
  eligibility: 20,
  deadline: 15,
});

const DAY_MS = 24 * 60 * 60 * 1000;

function normalized(value) {
  return String(value || '').normalize('NFKC').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');
}

function round(value) {
  return Math.round(value * 10) / 10;
}

function unavailable(key, reason) {
  return {
    key,
    label: key[0].toUpperCase() + key.slice(1),
    weight: RECOMMENDATION_WEIGHTS[key],
    score: null,
    contribution: 0,
    available: false,
    reasons: [reason],
  };
}

function available(key, score, reasons) {
  return {
    key,
    label: key[0].toUpperCase() + key.slice(1),
    weight: RECOMMENDATION_WEIGHTS[key],
    score: Math.round(score),
    contribution: 0,
    available: true,
    reasons,
  };
}

function scoreCategory(profile, tender) {
  if (!profile.categories?.length) return unavailable('category', 'Add business categories to compare this tender.');
  if (!tender.category) return unavailable('category', 'The tender category is not provided.');
  const matches = profile.categories.some((category) => normalized(category) === normalized(tender.category));
  return available('category', matches ? 100 : 0, [
    matches
      ? `${tender.category} matches a category in your business profile.`
      : `${tender.category} is not among your selected business categories.`,
  ]);
}

function scoreDistance(profile, tender) {
  const homeDistrict = normalized(profile.district);
  const tenderDistrict = normalized(tender.location?.district);
  if (!homeDistrict) return unavailable('distance', 'Add your business district to compare location fit.');
  if (!tenderDistrict) return unavailable('distance', 'The tender district is not provided.');

  const profileState = normalized(profile.state);
  const tenderState = normalized(tender.location?.state);
  if (!profileState || !tenderState) {
    return unavailable('distance', 'State information is incomplete, so location fit cannot be compared.');
  }

  if (profileState !== tenderState) {
    return available('distance', 0, [
      `Tender location (${[tender.location.district, tender.location.state].filter(Boolean).join(', ')}) is outside your declared state and service districts.`,
      'This is a district-level coverage proxy, not a measured travel distance.',
    ]);
  }

  if (homeDistrict === tenderDistrict) {
    return available('distance', 100, [`Tender is in your home district (${tender.location.district}).`]);
  }

  const coveredDistricts = new Set((profile.coverageDistricts || []).map(normalized));
  if (coveredDistricts.has(tenderDistrict)) {
    return available('distance', 85, [`${tender.location.district} is in your declared service districts.`]);
  }

  return available('distance', 35, [
    `Tender is in your state, but ${tender.location.district} is not in your declared service districts.`,
    'This is a district-level coverage proxy, not a measured travel distance.',
  ]);
}

function budgetScore(profile, tender) {
  const min = profile.minTenderValue;
  const max = profile.maxTenderValue;
  const value = tender.estimatedValue;
  if ((min == null && max == null) || value == null || !Number.isFinite(Number(value))) {
    return unavailable('budget', 'Set a tender budget range and ensure the tender has an estimated value.');
  }

  if ((min == null || value >= min) && (max == null || value <= max)) {
    return available('budget', 100, [`Estimated value ${Number(value).toLocaleString('en-IN')} is within your stated budget range.`]);
  }

  const boundary = min != null && value < min ? min : max;
  const relativeDifference = boundary > 0 ? Math.abs(value - boundary) / boundary : 1;
  const score = Math.max(0, 100 * (1 - relativeDifference / 0.5));
  const relation = min != null && value < min ? 'below' : 'above';
  return available('budget', score, [
    `Estimated value is ${Number(value).toLocaleString('en-IN')}, ${relation} your stated budget range.`,
    'Budget fit decreases linearly to zero at a 50% difference from the nearest budget boundary.',
  ]);
}

function scoreEligibility(profile, tender) {
  if (!Array.isArray(tender.eligibility) || tender.eligibility.length === 0) {
    return unavailable('eligibility', 'No tender eligibility criteria are available to compare.');
  }

  const declaredTerms = new Set((profile.eligibilityTerms || []).map(normalized).filter(Boolean));
  if (declaredTerms.size === 0) {
    return available('eligibility', 0, [
      'No eligibility terms are declared in your business profile.',
      'Compare the tender requirements manually; profile terms are not legal eligibility verification.',
    ]);
  }

  const requirements = [...new Set(tender.eligibility.map((item) => String(item).trim()).filter(Boolean))];
  const matched = requirements.filter((requirement) => declaredTerms.has(normalized(requirement)));
  const missing = requirements.filter((requirement) => !declaredTerms.has(normalized(requirement)));
  const score = requirements.length ? (matched.length / requirements.length) * 100 : 0;
  const reasons = [
    `${matched.length} of ${requirements.length} listed criteria exactly match terms in your profile.`,
    'Profile term matches are self-declared and do not verify legal eligibility.',
  ];
  if (missing.length) reasons.push(`Not matched: ${missing.join('; ')}.`);
  return available('eligibility', score, reasons);
}

function scoreDeadline(profile, tender, now) {
  const deadline = tender.submissionDeadline ? new Date(tender.submissionDeadline) : null;
  if (!deadline || Number.isNaN(deadline.getTime())) {
    return unavailable('deadline', 'The tender submission deadline is not provided.');
  }

  const daysRemaining = Math.max(0, Math.ceil((deadline.getTime() - now.getTime()) / DAY_MS));
  const minimumDays = Number.isFinite(profile.minimumPreparationDays)
    ? profile.minimumPreparationDays
    : 14;
  const score = minimumDays === 0
    ? (daysRemaining > 0 ? 100 : 0)
    : Math.min(100, (daysRemaining / minimumDays) * 100);
  const reasons = daysRemaining === 0
    ? ['The submission deadline has passed or is today.']
    : [`${daysRemaining} day(s) remain; your minimum preparation preference is ${minimumDays} day(s).`];
  if (daysRemaining > 0 && daysRemaining < minimumDays) {
    reasons.push('Deadline fit is proportional to the preparation time available.');
  }
  return available('deadline', score, reasons);
}

export function scoreTenderMatch(profile, tender, now = new Date()) {
  const breakdown = [
    scoreCategory(profile, tender),
    scoreDistance(profile, tender),
    budgetScore(profile, tender),
    scoreEligibility(profile, tender),
    scoreDeadline(profile, tender, now),
  ];
  const activeWeight = breakdown.reduce((sum, factor) => sum + (factor.available ? factor.weight : 0), 0);

  if (activeWeight > 0) {
    for (const factor of breakdown) {
      if (factor.available) factor.contribution = round((factor.score * factor.weight) / activeWeight);
    }
  }

  const score = activeWeight
    ? Math.round(breakdown.reduce((sum, factor) => sum + factor.contribution, 0))
    : null;

  return {
    score,
    activeWeight,
    factorsAvailable: breakdown.filter((factor) => factor.available).length,
    totalFactors: breakdown.length,
    breakdown,
    reasons: breakdown.flatMap((factor) => factor.reasons),
  };
}

export function rankTenderRecommendations(profile, tenders, { now = new Date(), limit = 20 } = {}) {
  return tenders
    .map((tender) => ({ tender, match: scoreTenderMatch(profile, tender, now) }))
    .filter(({ match }) => match.score !== null)
    .sort((left, right) => right.match.score - left.match.score)
    .slice(0, limit);
}
