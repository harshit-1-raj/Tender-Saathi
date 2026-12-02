import IngestionLog from '../models/IngestionLog.js';
import {
  importSourceTenders,
  IngestionRunError,
  syncBiharTenders,
} from '../services/ingestion/ingestionService.js';
import { getSourceAdapter, sourceAdapters } from '../services/ingestion/adapters/sourceRegistry.js';

export async function syncBihar(req, res) {
  try {
    const result = await syncBiharTenders(req.user._id);
    const statusCode = result.status === 'failed' ? 500 : 200;
    return res.status(statusCode).json({
      status: result.status === 'succeeded' ? 'success' : result.status,
      data: result,
    });
  } catch (error) {
    if (!(error instanceof IngestionRunError)) throw error;
    return res.status(error.statusCode).json({
      status: 'error',
      message: error.message,
      runId: error.runId,
      data: error.counts,
    });
  }
}

export async function importSource(req, res) {
  if (!req.file) {
    return res.status(400).json({ status: 'error', message: 'Upload a CSV or JSON file in the "file" field' });
  }

  const sourceAdapter = getSourceAdapter(req.params.source);
  if (!sourceAdapter) {
    return res.status(400).json({ status: 'error', message: 'Unsupported ingestion source' });
  }

  try {
    const result = await importSourceTenders(
      req.file.buffer,
      req.file.originalname,
      req.user._id,
      sourceAdapter.id,
    );
    const statusCode = result.status === 'failed' ? 500 : 200;
    return res.status(statusCode).json({
      status: result.status === 'succeeded' ? 'success' : result.status,
      data: result,
    });
  } catch (error) {
    if (!(error instanceof IngestionRunError)) throw error;
    return res.status(error.statusCode).json({
      status: 'error',
      message: error.message,
      runId: error.runId,
      data: error.counts,
    });
  }
}

export async function ingestionLogs(req, res) {
  const parsedPage = Number(req.query.page) || 1;
  const parsedLimit = Number(req.query.limit) || 20;
  if (!Number.isInteger(parsedPage) || parsedPage < 1 || !Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
    return res.status(400).json({ status: 'error', message: 'page must be positive and limit must be between 1 and 100' });
  }

  const sourceAdapter = req.query.source ? getSourceAdapter(req.query.source) : null;
  if (req.query.source && !sourceAdapter) {
    return res.status(400).json({ status: 'error', message: 'Unsupported ingestion source filter' });
  }
  const filter = sourceAdapter ? { sourceName: sourceAdapter.sourceName } : {};
  const [logs, total] = await Promise.all([
    IngestionLog.find(filter)
      .sort({ startedAt: -1 })
      .skip((parsedPage - 1) * parsedLimit)
      .limit(parsedLimit)
      .select('-__v'),
    IngestionLog.countDocuments(filter),
  ]);

  return res.json({
    status: 'success',
    data: logs,
    pagination: {
      page: parsedPage,
      limit: parsedLimit,
      total,
      pages: Math.ceil(total / parsedLimit),
    },
  });
}

export async function ingestionStatus(req, res) {
  const histories = await Promise.all(sourceAdapters.map(async (adapter) => {
    const sourceFilter = { sourceName: adapter.sourceName };
    const importFilter = {
      ...sourceFilter,
      mode: { $in: ['csv-import', 'json-import'] },
    };
    const [
      latestRun,
      latestLiveRun,
      latestImportRun,
      lastSuccessfulRun,
      lastSuccessfulImport,
    ] = await Promise.all([
      IngestionLog.findOne(sourceFilter).sort({ startedAt: -1 }).select('-__v'),
      IngestionLog.findOne({ ...sourceFilter, mode: 'live' }).sort({ startedAt: -1 }).select('-__v'),
      IngestionLog.findOne(importFilter).sort({ startedAt: -1 }).select('-__v'),
      IngestionLog.findOne({ ...sourceFilter, mode: 'live', status: 'succeeded' })
        .sort({ completedAt: -1 })
        .select('-__v'),
      IngestionLog.findOne({ ...importFilter, status: 'succeeded' })
        .sort({ completedAt: -1 })
        .select('-__v'),
    ]);
    const hasImportedRecords = lastSuccessfulRun
      && lastSuccessfulRun.fetched > 0
      && lastSuccessfulRun.created + lastSuccessfulRun.updated > 0
      && adapter.liveSync.permissionVerified;
    return {
      sourceId: adapter.id,
      sourceName: adapter.sourceName,
      listingUrl: adapter.listingUrl,
      liveSync: adapter.liveSync.enabled ? 'admin-triggered' : 'disabled',
      liveSyncPermissionVerified: adapter.liveSync.permissionVerified,
      liveSyncNote: adapter.liveSync.reason,
      connectionStatus: hasImportedRecords ? 'connected' : 'not_verified',
      importFormats: adapter.importFormats,
      latestRun,
      latestLiveRun,
      latestImportRun,
      lastSuccessfulSyncAt: lastSuccessfulRun?.completedAt || null,
      lastSuccessfulImportAt: lastSuccessfulImport?.completedAt || null,
    };
  }));
  const bihar = histories.find(({ sourceId }) => sourceId === 'bihar');

  return res.json({
    status: 'success',
    data: {
      ...bihar,
      sources: histories,
    },
  });
}
