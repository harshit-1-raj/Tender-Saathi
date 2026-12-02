const PORTAL_ROOT = 'https://eproc2.bihar.gov.in/EPSV2Web';
const LISTING_PAGE_URL = `${PORTAL_ROOT}/openarea/tenderListingPage.action`;
const LISTING_URL = `${PORTAL_ROOT}/openarea/tenderListingPage.action#latestTenders`;
const TENDER_LIST_ENDPOINT = `${PORTAL_ROOT}/rest/openarea/getTenderList`;
const DEPARTMENT_ENDPOINT = `${PORTAL_ROOT}/rest/organization/loadAllDeptWithParent?orgId=538`;
const CATEGORY_ENDPOINT = `${PORTAL_ROOT}/rest/master/showRfqCategoryRfqTypeProcCatBidPartList`;
const MAX_RESPONSE_BYTES = 15 * 1024 * 1024;
const DEFAULT_LIST_FILTERS = {
  orgId: '538',
  deptId: '',
  dateParam: '',
  startDate: null,
  endDate: null,
  closeDateFrom: '',
  closeDateTo: '',
  procatId: '',
  typeId: '',
  textFilter: null,
};

async function readJsonResponse(response) {
  if (!response.body) {
    throw new Error('Bihar e-Procurement response did not contain a body');
  }

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error('Bihar e-Procurement response exceeded the configured size limit');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, totalBytes));
    return JSON.parse(text);
  } catch {
    throw new Error('Bihar e-Procurement returned an invalid JSON response');
  }
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Origin: 'https://eproc2.bihar.gov.in',
      Referer: LISTING_PAGE_URL,
      'User-Agent': 'TenderSaathi public tender indexer/1.0',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    throw new Error(`Bihar e-Procurement returned HTTP ${response.status}`);
  }

  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_RESPONSE_BYTES) {
    throw new Error('Bihar e-Procurement response exceeded the configured size limit');
  }

  return readJsonResponse(response);
}

export class BiharEprocAdapter {
  sourceName = 'Bihar e-Procurement';

  sourceUrl = LISTING_URL;

  async fetchListings() {
    const listingPromise = postJson(TENDER_LIST_ENDPOINT, DEFAULT_LIST_FILTERS);
    const [listingResult, departmentResult, categoryResult] = await Promise.allSettled([
      listingPromise,
      postJson(DEPARTMENT_ENDPOINT),
      postJson(CATEGORY_ENDPOINT),
    ]);

    if (listingResult.status === 'rejected') {
      throw listingResult.reason;
    }

    const warnings = [];
    let departments = [];
    if (departmentResult.status === 'fulfilled') {
      departments = departmentResult.value;
    } else {
      warnings.push('Department-name lookup was unavailable; unmapped department names will be omitted.');
    }

    let categoryResponse = {};
    if (categoryResult.status === 'fulfilled') {
      categoryResponse = categoryResult.value;
    } else {
      warnings.push('Category lookup was unavailable; source category codes will be retained without a mapped category.');
    }

    return {
      records: listingResult.value,
      departments: Array.isArray(departments) ? departments : [],
      categories: Array.isArray(categoryResponse.procCatList) ? categoryResponse.procCatList : [],
      warnings,
      sourceUrl: LISTING_URL,
    };
  }
}

export { LISTING_URL };
