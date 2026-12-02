export function createSourceAdapter({
  id,
  sourceName,
  sourceKeyPrefix,
  listingUrl,
  officialHosts,
  liveSync,
}) {
  const allowedHosts = new Set(officialHosts);

  return Object.freeze({
    id,
    sourceName,
    sourceKeyPrefix,
    listingUrl,
    officialHosts: Object.freeze([...allowedHosts]),
    liveSync: Object.freeze({ ...liveSync }),
    importFormats: Object.freeze(['CSV', 'JSON']),
    validateUrl(value) {
      if (!value) return undefined;
      let parsed;
      try {
        parsed = new URL(value);
      } catch {
        throw new Error('Tender source URL is invalid');
      }
      if (
        parsed.protocol !== 'https:'
        || !allowedHosts.has(parsed.hostname.toLowerCase())
        || (parsed.port && parsed.port !== '443')
        || parsed.username
        || parsed.password
      ) {
        throw new Error(`Tender source URL must use an approved official ${sourceName} host`);
      }
      return parsed.href;
    },
  });
}
