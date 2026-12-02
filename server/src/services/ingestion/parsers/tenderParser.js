import { parse as parseCsv } from 'csv-parse/sync';
import { z } from 'zod';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 5000;

const portalRowSchema = z.object({
  currentOrgTenderId: z.union([z.string().trim().min(1).max(150), z.number().int().positive()]),
  currenttenderrefno: z.string().trim().max(200).nullable().optional(),
  currentdescription: z.string().trim().min(5).max(1000),
}).passthrough();

const importRowSchema = z.object({
  sourceRecordId: z.string().trim().min(1).max(150).optional(),
  tenderNumber: z.string().trim().min(1).max(200).optional(),
  sourceReference: z.string().trim().max(200).optional(),
  title: z.string().trim().min(5).max(1000),
  description: z.string().trim().max(20000).optional(),
  department: z.string().trim().max(250).optional(),
  organization: z.string().trim().max(250).optional(),
  category: z.enum(['Civil Works', 'IT Services', 'Healthcare', 'Electrical', 'Mechanical', 'Consulting', 'Supplies', 'Other']).optional(),
  sourceCategoryCode: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  district: z.string().trim().max(100).optional(),
  estimatedValue: z.union([z.number(), z.string()]).optional(),
  emdAmount: z.union([z.number(), z.string()]).optional(),
  tenderFeeAmount: z.union([z.number(), z.string()]).optional(),
  publishDate: z.union([z.number(), z.string(), z.date()]).optional(),
  submissionDeadline: z.union([z.number(), z.string(), z.date()]).optional(),
  openingDate: z.union([z.number(), z.string(), z.date()]).optional(),
  status: z.enum(['draft', 'open', 'closed', 'cancelled', 'unverified']).optional(),
  sourceStatus: z.string().trim().max(100).optional(),
  sourceUrl: z.string().url().optional(),
  documentUrls: z.array(z.string().url()).optional(),
}).refine((row) => row.sourceRecordId || row.tenderNumber || row.sourceReference, {
  message: 'A source record ID or official tender reference is required',
});

const csvColumns = {
  'Tender/RFQ ID': 'sourceRecordId',
  'Tender ID': 'sourceRecordId',
  'Tender ID Number': 'sourceRecordId',
  'Reference No.': 'sourceReference',
  'Reference Number': 'sourceReference',
  'Tender Number': 'sourceReference',
  'Tender Reference No.': 'sourceReference',
  'Tender Reference Number': 'sourceReference',
  'Bid No.': 'sourceReference',
  'Bid Number': 'sourceReference',
  'Tender Description': 'title',
  'Tender Title': 'title',
  'Tender Name': 'title',
  'Bid Title': 'title',
  'Detailed Description': 'description',
  Department: 'department',
  'Department Name': 'department',
  'Name of Department': 'department',
  Organization: 'organization',
  Organisation: 'organization',
  'Organization Name': 'organization',
  'Name of Organization': 'organization',
  'Buyer Organization': 'organization',
  Category: 'category',
  State: 'state',
  'State Name': 'state',
  District: 'district',
  'District Name': 'district',
  'Estimated Value': 'estimatedValue',
  'Estimated Tender Value': 'estimatedValue',
  'Estimated Value in INR': 'estimatedValue',
  EMD: 'emdAmount',
  'Tender Fee': 'tenderFeeAmount',
  'Publication Date': 'publishDate',
  'Publish Date': 'publishDate',
  'Published Date': 'publishDate',
  'End Date': 'submissionDeadline',
  'Bid End Date': 'submissionDeadline',
  'Bid Closing Date': 'submissionDeadline',
  'Tender Closing Date': 'submissionDeadline',
  'Bid Submission Due Date': 'submissionDeadline',
  'Bid Open Date': 'openingDate',
  'Bid Opening Date': 'openingDate',
  'Original URL': 'sourceUrl',
  'Source URL': 'sourceUrl',
  'Document URLs': 'documentUrls',
};

export class ImportValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ImportValidationError';
  }
}

function parseCsvDocument(buffer) {
  let rows;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    rows = parseCsv(text, {
      columns: (headers) => {
        const normalizedHeaders = headers.map((header) => header.trim());
        if (normalizedHeaders.some((header) => !header) || new Set(normalizedHeaders).size !== normalizedHeaders.length) {
          throw new ImportValidationError('CSV headers must be non-empty and unique');
        }
        return normalizedHeaders;
      },
      bom: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch (error) {
    if (error instanceof ImportValidationError) throw error;
    if (error instanceof TypeError) {
      throw new ImportValidationError('CSV file must contain valid UTF-8 text');
    }
    throw new ImportValidationError(`CSV parsing failed: ${error.message}`);
  }

  if (rows.length > MAX_IMPORT_ROWS) {
    throw new ImportValidationError(`Import file cannot contain more than ${MAX_IMPORT_ROWS} data rows`);
  }

  return rows.map((row) => {
    const normalized = {};
    for (const [header, value] of Object.entries(row)) {
      const target = csvColumns[header] || header;
      if (target === 'documentUrls') {
        normalized[target] = value ? value.split('|').map((url) => url.trim()).filter(Boolean) : [];
      } else {
        normalized[target] = value === '' ? undefined : value;
      }
    }
    if (!normalized.tenderNumber && normalized.sourceReference) {
      normalized.tenderNumber = normalized.sourceReference;
    }
    if (!normalized.tenderNumber && normalized.sourceRecordId) {
      normalized.tenderNumber = normalized.sourceRecordId;
    }
    return normalized;
  });
}

function extractRecords(payload) {
  let records;
  if (Array.isArray(payload)) records = payload;
  else if (payload && Array.isArray(payload.records)) records = payload.records;
  else if (payload && Array.isArray(payload.data)) records = payload.data;
  else throw new ImportValidationError('Import file must contain an array of tender records');
  if (records.length > 5000) {
    throw new ImportValidationError('Import file cannot contain more than 5,000 records');
  }
  return records;
}

export function parseBiharListing(payload) {
  if (!Array.isArray(payload)) {
    throw new Error('Bihar e-Procurement listing response was not a record array');
  }

  const records = [];
  const rejected = [];

  payload.forEach((row, index) => {
    const result = portalRowSchema.safeParse(row);
    if (!result.success) {
      rejected.push({ row: index + 1, reason: 'Missing public tender ID or title' });
      return;
    }

    records.push(result.data);
  });

  return { records, rejected };
}

export function parseImportFile(buffer, fileName) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_IMPORT_BYTES) {
    throw new ImportValidationError('Import file is empty or exceeds the 5 MB limit');
  }
  if (typeof fileName !== 'string') {
    throw new ImportValidationError('Import filename must end in .csv or .json');
  }

  let payload;

  if (/\.csv$/i.test(fileName)) {
    payload = parseCsvDocument(buffer);
  } else if (/\.json$/i.test(fileName)) {
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
      payload = extractRecords(JSON.parse(text));
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new ImportValidationError('Import file contains invalid JSON');
      }
      if (error instanceof TypeError) {
        throw new ImportValidationError('JSON file must contain valid UTF-8 text');
      }
      throw error;
    }
  } else {
    throw new ImportValidationError('Only CSV and JSON files are supported');
  }
  if (payload.length === 0) {
    throw new ImportValidationError('Import file does not contain any tender rows');
  }

  if (payload.some((row) => row && Object.hasOwn(row, 'currentOrgTenderId'))) {
    const parsed = parseBiharListing(payload);
    if (parsed.records.length === 0) {
      throw new ImportValidationError('Import file does not contain any valid tender records');
    }
    return { ...parsed, format: /\.csv$/i.test(fileName) ? 'csv-import' : 'json-import' };
  }

  const records = [];
  const rejected = [];
  payload.forEach((row, index) => {
    const result = importRowSchema.safeParse(row);
    if (!result.success) {
      rejected.push({
        row: index + 1,
        reason: result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '),
      });
      return;
    }
    records.push(result.data);
  });

  if (records.length === 0) {
    throw new ImportValidationError('Import file does not contain any valid tender records');
  }

  return {
    records,
    rejected,
    format: /\.csv$/i.test(fileName) ? 'csv-import' : 'json-import',
  };
}
