import { LISTING_URL } from './biharEprocAdapter.js';
import { cpppAdapter } from './cpppAdapter.js';
import { createSourceAdapter } from './sourceAdapter.js';
import { gemAdapter } from './gemAdapter.js';

export const biharImportAdapter = createSourceAdapter({
  id: 'bihar',
  sourceName: 'Bihar e-Procurement',
  sourceKeyPrefix: 'bihar-eproc',
  listingUrl: LISTING_URL,
  officialHosts: ['eproc2.bihar.gov.in'],
  liveSync: {
    enabled: true,
    permissionVerified: false,
    reason: 'Existing manually triggered adapter; production-scale automation permission remains unverified.',
  },
});

export const sourceAdapters = Object.freeze([
  biharImportAdapter,
  cpppAdapter,
  gemAdapter,
]);

export function getSourceAdapter(id) {
  return sourceAdapters.find((adapter) => adapter.id === id);
}
