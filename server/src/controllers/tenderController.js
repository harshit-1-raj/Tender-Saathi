import Tender from '../models/Tender.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listTenders(req, res) {
  const query = req.validatedQuery || req.query;
  const page = Number(query.page) || 1;
  const limit = Math.min(Number(query.limit) || 10, 100);
  const skip = (page - 1) * limit;
  const filter = {};

  if (query.category) filter.category = query.category;
  if (query.status) filter.status = query.status;
  if (query.state) filter['location.state'] = query.state;
  if (query.district) filter['location.district'] = query.district;
  if (query.isDemo !== undefined) filter.isDemo = query.isDemo === 'true';
  if (query.search) {
    const search = escapeRegex(query.search.trim());
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { department: { $regex: search, $options: 'i' } },
      { tenderNumber: { $regex: search, $options: 'i' } },
    ];
  }

  if (query.minValue || query.maxValue) {
    filter.estimatedValue = {};
    if (query.minValue) filter.estimatedValue.$gte = Number(query.minValue);
    if (query.maxValue) filter.estimatedValue.$lte = Number(query.maxValue);
  }

  if (query.deadlineFrom || query.deadlineTo) {
    filter.submissionDeadline = {};
    if (query.deadlineFrom) filter.submissionDeadline.$gte = new Date(query.deadlineFrom);
    if (query.deadlineTo) filter.submissionDeadline.$lte = new Date(query.deadlineTo);
  }

  const allowedSort = {
    createdAt: '-createdAt',
    deadline: 'submissionDeadline',
    valueAsc: 'estimatedValue',
    valueDesc: '-estimatedValue',
  };
  const sort = allowedSort[query.sort] || '-createdAt';

  const [tenders, total] = await Promise.all([
    Tender.find(filter).sort(sort).skip(skip).limit(limit),
    Tender.countDocuments(filter),
  ]);

  res.json({
    status: 'success',
    data: tenders,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  });
}

export async function getTender(req, res) {
  const tender = await Tender.findById(req.params.id);
  if (!tender) {
    return res.status(404).json({ status: 'error', message: 'Tender not found' });
  }
  return res.json({ status: 'success', data: tender });
}

export async function createTender(req, res) {
  const tender = await Tender.create(req.body);
  return res.status(201).json({ status: 'success', data: tender });
}

export async function updateTender(req, res) {
  const tender = await Tender.findByIdAndUpdate(req.params.id, req.body, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!tender) {
    return res.status(404).json({ status: 'error', message: 'Tender not found' });
  }
  return res.json({ status: 'success', data: tender });
}

export async function deleteTender(req, res) {
  const tender = await Tender.findByIdAndDelete(req.params.id);
  if (!tender) {
    return res.status(404).json({ status: 'error', message: 'Tender not found' });
  }
  return res.json({ status: 'success', message: 'Tender deleted successfully' });
}
