import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateProfitability } from '../src/lib/profitability.js'

test('calculates costs, net profit and margin from user-entered estimates', () => {
  const result = calculateProfitability('1000000', {
    materials: '300000',
    labour: '250000',
    equipment: '100000',
    logistics: '50000',
    tenderFee: '10000',
    other: '40000',
  })

  assert.deepEqual(result, {
    totalCosts: 750000,
    netProfit: 250000,
    margin: 25,
  })
})

test('does not count refundable EMD as an expense', () => {
  const costs = { materials: '400000', labour: '200000', equipment: '0', logistics: '0', tenderFee: '0', other: '0' }
  const result = calculateProfitability('1000000', costs)
  assert.equal(result.totalCosts, 600000)
  assert.equal(result.netProfit, 400000)
})

test('handles break-even, loss and zero revenue', () => {
  assert.equal(calculateProfitability(100, { materials: 100 }).netProfit, 0)
  assert.equal(calculateProfitability(100, { materials: 120 }).netProfit, -20)
  assert.equal(calculateProfitability(0, {}).margin, null)
})

test('rejects negative and non-finite amounts', () => {
  assert.equal(calculateProfitability(-1, {}), null)
  assert.equal(calculateProfitability(100, { materials: -5 }), null)
  assert.equal(calculateProfitability('not a number', {}), null)
  assert.equal(calculateProfitability(100, { other: 'Infinity' }), null)
  assert.equal(calculateProfitability('1e16', {}), null)
})
