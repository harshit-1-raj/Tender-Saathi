import Tender from '../../models/Tender.js';

function separateLocation(update) {
  const { location, ...fields } = update;
  const set = { ...fields };
  if (location) {
    for (const [key, value] of Object.entries(location)) {
      if (value !== undefined) set[`location.${key}`] = value;
    }
  }
  return set;
}

function identityFilter(record) {
  const identities = [{ sourceKey: record.sourceKey }];
  if (record.sourceRecordId) {
    identities.push({
      sourceName: record.sourceName,
      sourceRecordId: record.sourceRecordId,
    });
  }
  if (record.sourceReference) {
    identities.push({
      sourceName: record.sourceName,
      sourceReference: record.sourceReference,
    });
  }
  if (record.tenderNumber) {
    identities.push({
      sourceName: record.sourceName,
      tenderNumber: record.tenderNumber,
    });
  }
  return { $or: identities };
}

async function findCandidates(record) {
  return Tender.find(identityFilter(record))
    .select('_id isDemo sourceVerification')
    .limit(2);
}

function markSkipped(counts, skippedRows, row, reason) {
  counts.processed += 1;
  counts.skipped += 1;
  skippedRows.push({ row, reason });
}

function markFailed(counts, failedRows, row, error) {
  counts.processed += 1;
  counts.failed += 1;
  failedRows.push({
    row,
    reason: error?.name === 'ValidationError'
      ? 'Tender fields failed database validation'
      : 'Database operation failed',
  });
}

function unverifiedUpdateOfVerifiedRecord(record, candidates) {
  return record.sourceVerification !== 'verified'
    && candidates.some((candidate) => candidate.sourceVerification === 'verified');
}

export async function upsertSourceTenders(records, {
  initialCounts = {},
  onProgress = async () => {},
} = {}) {
  const counts = {
    processed: initialCounts.processed || 0,
    created: initialCounts.created || 0,
    updated: initialCounts.updated || 0,
    skipped: initialCounts.skipped || 0,
    failed: initialCounts.failed || 0,
  };
  const skippedRows = [];
  const failedRows = [];

  for (const [index, record] of records.entries()) {
    const row = index + 1;
    try {
      if (!record.sourceKey || !record.sourceName || !record.tenderNumber) {
        markSkipped(counts, skippedRows, row, 'Required source identity is missing');
      } else {
        const candidates = await findCandidates(record);
        const demoConflict = await Tender.exists({
          tenderNumber: record.tenderNumber,
          isDemo: true,
        });

        if (demoConflict || candidates.some((candidate) => candidate.isDemo)) {
          markSkipped(counts, skippedRows, row, 'Matching demo record is protected from source updates');
        } else if (candidates.length > 1) {
          markSkipped(counts, skippedRows, row, 'Source identities match multiple tender records');
        } else if (unverifiedUpdateOfVerifiedRecord(record, candidates)) {
          markSkipped(counts, skippedRows, row, 'Unverified import cannot replace a verified live-source record');
        } else {
          const existing = candidates[0];
          const update = separateLocation(record);
          const filter = existing
            ? {
              _id: existing._id,
              isDemo: { $ne: true },
              ...(record.sourceVerification === 'verified' ? {} : { sourceVerification: { $ne: 'verified' } }),
            }
            : {
              sourceKey: record.sourceKey,
              isDemo: { $ne: true },
              ...(record.sourceVerification === 'verified' ? {} : { sourceVerification: { $ne: 'verified' } }),
            };
          const result = await Tender.updateOne(
            filter,
            { $set: { ...update, sourceKey: record.sourceKey } },
            { upsert: !existing, runValidators: true, setDefaultsOnInsert: false },
          );

          if (existing && result.matchedCount === 0) {
            const current = await Tender.findById(existing._id).select('_id isDemo sourceVerification');
            if (current?.isDemo) {
              markSkipped(counts, skippedRows, row, 'Matching demo record is protected from source updates');
            } else if (current?.sourceVerification === 'verified' && record.sourceVerification !== 'verified') {
              markSkipped(counts, skippedRows, row, 'Unverified import cannot replace a verified live-source record');
            } else {
              markFailed(counts, failedRows, row);
            }
          } else if (result.upsertedCount > 0) {
            counts.processed += 1;
            counts.created += 1;
          } else if (result.matchedCount > 0) {
            counts.processed += 1;
            counts.updated += 1;
          } else {
            markFailed(counts, failedRows, row);
          }
        }
      }
    } catch (error) {
      if (error.code === 11000) {
        try {
          const candidates = await findCandidates(record);
          const demoConflict = await Tender.exists({
            tenderNumber: record.tenderNumber,
            isDemo: true,
          });
          if (demoConflict || candidates.some((candidate) => candidate.isDemo)) {
            markSkipped(counts, skippedRows, row, 'Matching demo record is protected from source updates');
          } else if (unverifiedUpdateOfVerifiedRecord(record, candidates)) {
            markSkipped(counts, skippedRows, row, 'Unverified import cannot replace a verified live-source record');
          } else if (candidates.length === 1) {
            const update = separateLocation(record);
            const result = await Tender.updateOne(
              {
                _id: candidates[0]._id,
                isDemo: { $ne: true },
                ...(record.sourceVerification === 'verified' ? {} : { sourceVerification: { $ne: 'verified' } }),
              },
              { $set: { ...update, sourceKey: record.sourceKey } },
              { runValidators: true },
            );
            if (result.matchedCount > 0) {
              counts.processed += 1;
              counts.updated += 1;
            } else {
              const current = await Tender.findById(candidates[0]._id).select('_id isDemo sourceVerification');
              if (current?.isDemo) {
                markSkipped(counts, skippedRows, row, 'Matching demo record is protected from source updates');
              } else if (current?.sourceVerification === 'verified' && record.sourceVerification !== 'verified') {
                markSkipped(counts, skippedRows, row, 'Unverified import cannot replace a verified live-source record');
              } else {
                markFailed(counts, failedRows, row);
              }
            }
          } else if (candidates.length > 1) {
            markSkipped(counts, skippedRows, row, 'Source identities match multiple tender records');
          } else {
            markFailed(counts, failedRows, row);
          }
        } catch (reconciliationError) {
          markFailed(counts, failedRows, row, reconciliationError);
        }
      } else {
        markFailed(counts, failedRows, row, error);
      }
    }

    await onProgress({ ...counts });
  }

  return { ...counts, skippedRows, failedRows };
}
