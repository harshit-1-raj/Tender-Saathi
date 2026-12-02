import { createSourceAdapter } from './sourceAdapter.js';

export const gemAdapter = createSourceAdapter({
  id: 'gem',
  sourceName: 'Government e Marketplace (GeM)',
  sourceKeyPrefix: 'gem',
  listingUrl: 'https://bidplus.gem.gov.in/all-bids',
  officialHosts: ['bidplus.gem.gov.in', 'gem.gov.in', 'www.gem.gov.in'],
  liveSync: {
    enabled: false,
    permissionVerified: false,
    reason: 'The public listing response did not expose tender records and automated collection permission is unverified.',
  },
});
