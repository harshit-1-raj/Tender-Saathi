import assert from 'node:assert/strict';
import test from 'node:test';
import Tender from '../src/models/Tender.js';

test('does not infer Bihar when a tender state is missing', () => {
  const tender = new Tender({
    title: 'Pan India location test tender',
    tenderNumber: 'PAN-INDIA-LOCATION-TEST',
    location: { district: 'Unknown district' },
  });

  assert.equal(tender.location.state, undefined);
});
