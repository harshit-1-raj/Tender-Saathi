import { createSourceAdapter } from './sourceAdapter.js';

export const cpppAdapter = createSourceAdapter({
  id: 'cppp',
  sourceName: 'CPPP eProcurement',
  sourceKeyPrefix: 'cppp-eproc',
  listingUrl: 'https://eprocure.gov.in/eprocure/app',
  officialHosts: ['eprocure.gov.in', 'www.eprocure.gov.in'],
  liveSync: {
    enabled: false,
    permissionVerified: false,
    reason: 'Automated reproduction permission is unverified and the complete active-tender list is CAPTCHA-gated.',
  },
});
