import { PDFParse } from 'pdf-parse';
import { sourceAdapters } from '../adapters/sourceRegistry.js';

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const OFFICIAL_HOSTS = new Set(sourceAdapters.flatMap((adapter) => adapter.officialHosts));

function validateOfficialUrl(value) {
  const parsedUrl = new URL(value);
  if (
    parsedUrl.protocol !== 'https:'
    || !OFFICIAL_HOSTS.has(parsedUrl.hostname.toLowerCase())
    || (parsedUrl.port && parsedUrl.port !== '443')
    || parsedUrl.username
    || parsedUrl.password
  ) {
    throw new Error('PDF downloads are restricted to the official Bihar e-Procurement host, CPPP host, or GeM host');
  }
  return parsedUrl;
}

async function readPdfBody(response) {
  if (!response.body) throw new Error('Official PDF response did not contain a document body');
  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_PDF_BYTES) {
        await reader.cancel();
        throw new Error('Official PDF exceeds the 15 MB processing limit');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, totalBytes);
}

export async function extractPdfText(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_PDF_BYTES) {
    throw new Error('PDF is empty or exceeds the 15 MB processing limit');
  }
  if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new Error('Uploaded document is not a PDF');
  }

  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return result.text;
  } finally {
    await parser.destroy();
  }
}

export async function extractOfficialPdfText(url) {
  let targetUrl = validateOfficialUrl(url);
  let response;
  const signal = AbortSignal.timeout(20000);

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    response = await fetch(targetUrl, {
      headers: { Accept: 'application/pdf' },
      redirect: 'manual',
      signal,
    });

    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    if (redirectCount === MAX_REDIRECTS) {
      throw new Error('Official PDF request exceeded the redirect limit');
    }
    const location = response.headers.get('location');
    if (!location) throw new Error('Official PDF redirect did not include a destination');
    const nextUrl = new URL(location, targetUrl);
    validateOfficialUrl(nextUrl);
    await response.body?.cancel();
    targetUrl = nextUrl;
  }

  if (!response.ok) throw new Error(`Official PDF request returned HTTP ${response.status}`);

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('pdf')) {
    throw new Error('Official document endpoint did not return a PDF');
  }

  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_PDF_BYTES) {
    throw new Error('Official PDF exceeds the 15 MB processing limit');
  }
  const bytes = await readPdfBody(response);
  return extractPdfText(bytes);
}
