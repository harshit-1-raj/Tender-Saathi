import User from '../models/User.js';
import Tender from '../models/Tender.js';
import SavedTender from '../models/SavedTender.js';
import { rankTenderRecommendations, RECOMMENDATION_WEIGHTS } from '../services/recommendationService.js';

export async function getContractorProfile(req, res) {
  return res.json({
    status: 'success',
    profile: req.user.contractorProfile?.toObject() || {},
  });
}

export async function updateContractorProfile(req, res) {
  req.user.contractorProfile = req.body;
  await req.user.save();

  return res.json({
    status: 'success',
    profile: req.user.contractorProfile.toObject(),
  });
}

export async function getRecommendations(req, res) {
  const profile = req.user.contractorProfile?.toObject() || {};
  const profileReady = Boolean(profile.categories?.length && profile.district);
  if (!profileReady) {
    return res.json({
      status: 'success',
      profileReady: false,
      message: 'Add at least one business category and your business district to generate recommendations.',
      weights: RECOMMENDATION_WEIGHTS,
      data: [],
    });
  }

  const limit = Number(req.validatedQuery?.limit) || 20;
  const now = new Date();
  const tenders = await Tender.find({
    status: { $in: ['open', 'unverified'] },
    $or: [
      { submissionDeadline: { $gte: now } },
      { submissionDeadline: null },
      { submissionDeadline: { $exists: false } },
    ],
  })
    .select('title tenderNumber category location estimatedValue eligibility submissionDeadline department status sourceName sourceReference sourceVerification sourceUrl isDemo')
    .sort({ submissionDeadline: 1, createdAt: -1 })
    .lean();
  const recommendations = rankTenderRecommendations(profile, tenders, { now, limit });

  return res.json({
    status: 'success',
    profileReady: true,
    weights: RECOMMENDATION_WEIGHTS,
    normalization: 'Unavailable factors are omitted and the remaining configured weights are proportionally normalized to 100%.',
    distanceMethod: 'District-level coverage proxy; no kilometer distances are calculated.',
    data: recommendations.map(({ tender, match }) => ({
      tender,
      match,
    })),
  });
}

export async function getSavedTenders(req, res) {
  const savedRecords = await SavedTender.find({ user: req.user._id })
    .populate('tender')
    .sort({ createdAt: -1 })
    .lean();

  return res.json({
    status: 'success',
    data: savedRecords
      .filter((record) => record.tender)
      .map((record) => ({ ...record.tender, savedAt: record.createdAt })),
  });
}

export async function saveTender(req, res) {
  const tenderExists = await Tender.exists({ _id: req.params.tenderId });
  if (!tenderExists) {
    return res.status(404).json({ status: 'error', message: 'Tender not found' });
  }

  let inserted = false;
  try {
    const result = await SavedTender.updateOne(
      { user: req.user._id, tender: req.params.tenderId },
      { $setOnInsert: { user: req.user._id, tender: req.params.tenderId } },
      { upsert: true },
    );
    inserted = Boolean(result.upsertedCount);
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  const saved = await SavedTender.findOne({
    user: req.user._id,
    tender: req.params.tenderId,
  }).populate('tender');

  return res.status(inserted ? 201 : 200).json({
    status: 'success',
    data: saved?.tender,
  });
}

export async function removeSavedTender(req, res) {
  await SavedTender.deleteOne({
    user: req.user._id,
    tender: req.params.tenderId,
  });
  return res.json({ status: 'success', message: 'Tender removed from saved tenders' });
}
