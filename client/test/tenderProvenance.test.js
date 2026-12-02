import assert from 'node:assert/strict'
import test from 'node:test'
import { getTenderProvenance } from '../src/lib/tenderProvenance.js'

test('marks demo records as demo even if source fields claim verification', () => {
  assert.deepEqual(getTenderProvenance({
    isDemo: true,
    sourceName: 'Bihar e-Procurement',
    sourceVerification: 'verified',
  }), {
    label: 'DEMO',
    className: 'demo-badge',
    sourceName: 'Bihar e-Procurement',
    sourceReference: null,
  })
})

test('shows source name and reference without overclaiming provenance', () => {
  assert.deepEqual(getTenderProvenance({
    isDemo: false,
    sourceName: 'Bihar e-Procurement',
    sourceVerification: 'verified',
    sourceReference: 'RE NIT 08/2026-27',
  }), {
    label: 'Verified government source',
    className: 'verified-source',
    sourceName: 'Bihar e-Procurement',
    sourceReference: 'RE NIT 08/2026-27',
  })
  assert.deepEqual(getTenderProvenance({
    isDemo: false,
    sourceName: 'Bihar e-Procurement',
    sourceVerification: 'unverified',
  }), {
    label: 'Source not verified',
    className: 'unverified-source',
    sourceName: 'Bihar e-Procurement',
    sourceReference: null,
  })
  assert.deepEqual(getTenderProvenance({
    isDemo: false,
  }), {
    label: 'Source not verified',
    className: 'unverified-source',
    sourceName: null,
    sourceReference: null,
  })
})
