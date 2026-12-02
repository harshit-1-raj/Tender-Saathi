import IngestionLog from '../../models/IngestionLog.js';
import { BiharEprocAdapter } from './adapters/biharEprocAdapter.js';
import { getSourceAdapter } from './adapters/sourceRegistry.js';
import { upsertSourceTenders } from './deduplicationService.js';
import { ImportValidationError, parseBiharListing, parseImportFile } from './parsers/tenderParser.js';
import {
  normalizeBiharTender,
  normalizeImportedTender,
  SOURCE_NAME,
} from './normalizers/tenderNormalizer.js';

export class IngestionRunError extends Error {
  constructor(message, { runId, statusCode = 502, counts } = {}) {
    super(message);
    this.name = 'IngestionRunError';
    this.runId = runId;
    this.statusCode = statusCode;
    this.counts = counts;
  }
}

function summarizeError(error) {
  const code = error?.cause?.code || error?.code;
  if (['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'CERT_HAS_EXPIRED', 'SELF_SIGNED_CERT_IN_CHAIN'].includes(code)) {
    return 'The source TLS certificate could not be verified. Sync stopped without disabling TLS verification.';
  }
  if (error?.name === 'TimeoutError' || code === 'ETIMEDOUT') {
    return 'The public Bihar e-Procurement endpoint timed out.';
  }
  if (error instanceof ImportValidationError) {
    return 'The import file failed validation. Check its format and required fields.';
  }
  return 'Ingestion failed because of a source, database, or processing error.';
}

function normalizeCounts(counts = {}) {
  return {
    fetched: counts.fetched || 0,
    processed: counts.processed || 0,
    created: counts.created || 0,
    updated: counts.updated || 0,
    skipped: counts.skipped || 0,
    failed: counts.failed || 0,
  };
}

function completedStatus(counts, hasRunError = false) {
  const completed = counts.created + counts.updated + counts.skipped;
  if (counts.failed > 0) return completed > 0 ? 'partial_success' : 'failed';
  if (hasRunError) return completed > 0 ? 'partial_success' : 'failed';
  return 'succeeded';
}

async function beginRun(mode, triggeredBy, sourceName = SOURCE_NAME) {
  return IngestionLog.create({
    sourceName,
    mode,
    status: 'running',
    triggeredBy,
  });
}

async function persistProgress(log, counts) {
  await IngestionLog.updateOne(
    { _id: log._id, status: 'running' },
    { $set: normalizeCounts(counts) },
  );
}

async function failRun(log, error, currentCounts = {}) {
  const counts = normalizeCounts(currentCounts);
  const message = summarizeError(error);
  const status = completedStatus(counts, true);
  await IngestionLog.updateOne(
    { _id: log._id },
    {
      $set: {
        ...counts,
        status,
        completedAt: new Date(),
        error: message,
      },
    },
  );
  throw new IngestionRunError(message, {
    runId: log._id.toString(),
    statusCode: error.statusCode || 502,
    counts: { ...counts, status },
  });
}

function mappingsFor(source) {
  return {
    departments: new Map(source.departments.map((entry) => [
      String(entry.organizationId),
      entry,
    ])),
    categories: new Map(source.categories.map((entry) => [
      String(entry.proccatId),
      entry,
    ])),
  };
}

function normalizePortalRecords(records, mappings, syncedAt, sourceVerification) {
  const normalized = [];
  const rejected = [];

  records.forEach((record, index) => {
    try {
      normalized.push(normalizeBiharTender(record, {
        ...mappings,
        syncedAt,
        sourceVerification,
      }));
    } catch {
      rejected.push({ row: index + 1, reason: 'Source record could not be normalized' });
    }
  });

  return { normalized, rejected };
}

async function finishRun(log, {
  mode,
  fetched,
  normalized,
  rejected,
  warnings = [],
  countsState,
}) {
  const initialCounts = {
    fetched,
    processed: rejected.length,
    skipped: rejected.length,
  };
  Object.assign(countsState, initialCounts);
  const result = await upsertSourceTenders(normalized, {
    initialCounts,
    onProgress: async (progress) => {
      Object.assign(countsState, { fetched, ...progress });
      await persistProgress(log, countsState);
    },
  });
  Object.assign(countsState, {
    fetched,
    processed: result.processed,
    created: result.created,
    updated: result.updated,
    skipped: result.skipped,
    failed: result.failed,
  });
  const status = completedStatus(countsState);
  const completedAt = new Date();
  const logUpdate = {
    $set: {
      ...normalizeCounts(countsState),
      status,
      completedAt,
      warnings: warnings.slice(0, 25),
      failureDetails: result.failedRows.slice(0, 25),
    },
  };
  if (result.failed > 0) {
    logUpdate.$set.error = 'One or more tender records could not be written.';
  } else {
    logUpdate.$unset = { error: 1 };
  }
  await IngestionLog.updateOne(
    { _id: log._id },
    logUpdate,
  );

  return {
    runId: log._id.toString(),
    sourceName: log.sourceName,
    mode,
    status,
    ...normalizeCounts(countsState),
    warnings,
    rejected: [...rejected, ...result.skippedRows].slice(0, 25),
    failures: result.failedRows.slice(0, 25),
    completedAt,
  };
}

export async function syncBiharTenders(triggeredBy) {
  const log = await beginRun('live', triggeredBy);
  const counts = normalizeCounts();
  try {
    const adapter = new BiharEprocAdapter();
    const source = await adapter.fetchListings();
    counts.fetched = Array.isArray(source.records) ? source.records.length : 0;
    const parsed = parseBiharListing(source.records);
    const mappings = mappingsFor(source);
    const syncedAt = new Date();
    const { normalized, rejected } = normalizePortalRecords(
      parsed.records,
      mappings,
      syncedAt,
      'verified',
    );

    return await finishRun(log, {
      mode: 'live',
      fetched: source.records.length,
      normalized,
      rejected: [...parsed.rejected, ...rejected],
      warnings: source.warnings,
      countsState: counts,
    });
  } catch (error) {
    return failRun(log, error, counts);
  }
}

export async function importSourceTenders(buffer, fileName, triggeredBy, sourceId = 'bihar') {
  const sourceAdapter = getSourceAdapter(sourceId);
  if (!sourceAdapter) {
    throw new ImportValidationError('Unsupported ingestion source');
  }
  const mode = typeof fileName === 'string' && /\.csv$/i.test(fileName) ? 'csv-import' : 'json-import';
  const log = await beginRun(mode, triggeredBy, sourceAdapter.sourceName);
  const counts = normalizeCounts();

  try {
    const parsed = parseImportFile(buffer, fileName);
    const fetched = parsed.records.length + parsed.rejected.length;
    counts.fetched = fetched;
    const syncedAt = new Date();
    const isPortalPayload = parsed.records.some((record) => Object.hasOwn(record, 'currentOrgTenderId'));
    if (isPortalPayload && sourceAdapter.id !== 'bihar') {
      throw new ImportValidationError('Bihar portal payloads may only be imported using the Bihar source');
    }
    const normalized = [];
    const rejected = [];

    parsed.records.forEach((record, index) => {
      try {
        normalized.push(isPortalPayload
          ? normalizeBiharTender(record, { syncedAt, sourceVerification: 'unverified' })
          : normalizeImportedTender(record, { syncedAt, sourceAdapter }));
      } catch {
        rejected.push({ row: index + 1, reason: 'Imported record could not be normalized' });
      }
    });

    return await finishRun(log, {
      mode: parsed.format,
      fetched,
      normalized,
      rejected: [...parsed.rejected, ...rejected],
      countsState: counts,
    });
  } catch (error) {
    if (error instanceof ImportValidationError) error.statusCode = 400;
    else error.statusCode = 500;
    return failRun(log, error, counts);
  }
}

export async function importBiharTenders(buffer, fileName, triggeredBy) {
  return importSourceTenders(buffer, fileName, triggeredBy, 'bihar');
}
