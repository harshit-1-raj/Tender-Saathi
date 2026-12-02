import { LISTING_URL } from '../adapters/biharEprocAdapter.js';
import { biharImportAdapter } from '../adapters/sourceRegistry.js';

const SOURCE_NAME = 'Bihar e-Procurement';
const CATEGORY_MAP = new Map([
  ['CIVIL', 'Civil Works'],
  ['ELECTRICAL', 'Electrical'],
  ['MECHANICAL', 'Mechanical'],
  ['IT-RELATED-WORKS', 'IT Services'],
  ['GENERAL', 'Other'],
]);

export function normalizeAmount(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'number') {
    if (Number.isFinite(value) && value >= 0) return value;
    throw new Error('Tender amount must be a non-negative number');
  }

  const cleaned = String(value)
    .replace(/^(?:INR|Rs\.?)\s*/i, '')
    .replace(/[₹,\s]/g, '');
  const amount = Number(cleaned);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`Invalid tender amount: ${String(value).slice(0, 40)}`);
  }
  return amount;
}

export function normalizeSourceDate(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (value instanceof Date) {
    if (!Number.isNaN(value.getTime())) return value;
    throw new Error('Invalid tender date');
  }
  if (typeof value === 'number' || /^\d{10,13}$/.test(String(value).trim())) {
    const epoch = Number(value);
    const date = new Date(epoch < 1000000000000 ? epoch * 1000 : epoch);
    if (!Number.isNaN(date.getTime())) return date;
    throw new Error('Invalid tender date');
  }

  const text = String(value).trim();
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text);
  if (hasTimezone) {
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) return parsed;
    throw new Error(`Invalid tender date: ${text.slice(0, 40)}`);
  }

  const localIso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?$/i);
  const localDmy = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?$/i);
  const match = localIso || localDmy;
  if (!match) {
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) return parsed;
    throw new Error(`Invalid tender date: ${text.slice(0, 40)}`);
  }

  const isoFormat = Boolean(localIso);
  const year = Number(isoFormat ? match[1] : match[3]);
  const month = Number(match[2]);
  const day = Number(isoFormat ? match[3] : match[1]);
  const hourText = match[4] || '0';
  const minuteText = match[5] || '0';
  const secondText = match[6] || '0';
  const meridiem = match[7];
  let hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  if (meridiem) {
    if (hour < 1 || hour > 12) throw new Error(`Invalid tender date: ${text.slice(0, 40)}`);
    hour %= 12;
    if (meridiem.toUpperCase() === 'PM') hour += 12;
  }
  if (
    month < 1
    || month > 12
    || day < 1
    || day > new Date(Date.UTC(year, month, 0)).getUTCDate()
    || (!meridiem && hour > 23)
    || minute > 59
    || second > 59
  ) {
    throw new Error(`Invalid tender date: ${text.slice(0, 40)}`);
  }
  const localDate = new Date(Date.UTC(
    year,
    month - 1,
    day,
    hour - 5,
    minute - 30,
    second,
  ));
  return localDate;
}

function sourceKeyFor(sourceRecordId, sourceReference, tenderNumber, prefix = 'bihar-eproc') {
  const reference = sourceReference?.trim();
  const identity = reference
    ? `reference:${encodeURIComponent(reference.toUpperCase())}`
    : `record:${encodeURIComponent(sourceRecordId || tenderNumber)}`;
  return `${prefix}:${identity}`;
}

function categoryName(code, categoryMap) {
  if (!code) return undefined;
  const fromPortal = categoryMap.get(String(code));
  const mappedName = fromPortal?.description || fromPortal?.name || fromPortal?.code || code;
  return CATEGORY_MAP.get(String(mappedName).trim().toUpperCase());
}

export function normalizeBiharTender(row, {
  departments = new Map(),
  categories = new Map(),
  syncedAt = new Date(),
  sourceVerification = 'unverified',
} = {}) {
  const sourceRecordId = String(row.currentOrgTenderId);
  const sourceReference = row.currenttenderrefno ? String(row.currenttenderrefno).trim() : undefined;
  const tenderNumber = sourceReference || sourceRecordId;
  const sourceDepartmentId = row.currentdeptid === undefined || row.currentdeptid === null
    ? undefined
    : String(row.currentdeptid);
  const sourceCategoryCode = row.currentproccatid === undefined || row.currentproccatid === null
    ? undefined
    : String(row.currentproccatid);
  const department = sourceDepartmentId
    ? departments.get(sourceDepartmentId)?.organizationName
    : undefined;

  return removeUndefined({
    title: row.currentdescription.trim(),
    description: row.currentdescription.trim(),
    tenderNumber,
    sourceReference,
    sourceName: SOURCE_NAME,
    sourceRecordId,
    sourceKey: sourceKeyFor(sourceRecordId, sourceReference, tenderNumber),
    sourceDepartmentId,
    sourceCategoryCode,
    sourceStatus: row.currentstatus === undefined || row.currentstatus === null
      ? undefined
      : String(row.currentstatus),
    department,
    category: categoryName(sourceCategoryCode, categories),
    location: { state: 'Bihar' },
    estimatedValue: normalizeAmount(row.currentpacamt),
    publishDate: normalizeSourceDate(row.currentTenderPublishDate),
    submissionDeadline: normalizeSourceDate(row.currentbidEndDate),
    openingDate: normalizeSourceDate(row.currentbidOpenDate),
    status: 'unverified',
    sourceUrl: LISTING_URL,
    sourceVerification,
    sourceLastSyncedAt: syncedAt,
    isDemo: false,
  });
}

export function normalizeImportedTender(row, {
  syncedAt = new Date(),
  sourceAdapter = biharImportAdapter,
} = {}) {
  const sourceRecordId = row.sourceRecordId ? String(row.sourceRecordId).trim() : undefined;
  const sourceReference = row.sourceReference ? String(row.sourceReference).trim() : undefined;
  const tenderNumber = row.tenderNumber || sourceReference || sourceRecordId;
  const documentUrls = row.documentUrls?.map((url) => sourceAdapter.validateUrl(url));

  return removeUndefined({
    title: row.title.trim(),
    description: row.description?.trim(),
    tenderNumber,
    sourceReference,
    sourceName: sourceAdapter.sourceName,
    sourceRecordId,
    sourceKey: sourceKeyFor(sourceRecordId, sourceReference, tenderNumber, sourceAdapter.sourceKeyPrefix),
    sourceCategoryCode: row.sourceCategoryCode,
    department: row.department?.trim(),
    organization: row.organization?.trim(),
    category: row.category,
    location: {
      state: row.state?.trim() || (sourceAdapter.id === 'bihar' ? 'Bihar' : undefined),
      district: row.district?.trim(),
    },
    estimatedValue: normalizeAmount(row.estimatedValue),
    emdAmount: normalizeAmount(row.emdAmount),
    tenderFeeAmount: normalizeAmount(row.tenderFeeAmount),
    publishDate: normalizeSourceDate(row.publishDate),
    submissionDeadline: normalizeSourceDate(row.submissionDeadline),
    openingDate: normalizeSourceDate(row.openingDate),
    status: 'unverified',
    sourceStatus: row.sourceStatus || (row.status && row.status !== 'unverified' ? row.status : undefined),
    sourceUrl: sourceAdapter.validateUrl(row.sourceUrl),
    documentUrls,
    sourceVerification: 'unverified',
    sourceLastSyncedAt: syncedAt,
    isDemo: false,
  });
}

function removeUndefined(value) {
  if (Array.isArray(value)) return value.map(removeUndefined);
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, child]) => child !== undefined)
        .map(([key, child]) => [key, removeUndefined(child)]),
    );
  }
  return value;
}

export { SOURCE_NAME };
