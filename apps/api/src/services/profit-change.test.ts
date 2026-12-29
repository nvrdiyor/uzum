import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profitDecline } from './profit-change.js';

const sales = { revenue: 100000, netProfit: 29000, cogs: 50000, commission: 15000, logistics: 5000, otherCost: 0 };
const costs = { logistics: 0, marketing: 0, storage: 0, payoutFee: 0, salary: 0, other: 0, commission: 0, tax: 0, total: 0 };

test('profit decline ranks additional ad spend, accounts for offsetting changes, and ignores increases', () => {
  const result = profitDecline({ ...sales, netProfit: 30000, cogs: 49000 },
    { ...costs, marketing: 7000, storage: 500, total: 7500 }, sales, costs);
  assert.deepEqual(result, { decline: 6500, drivers: [
    { key: 'marketing', amount: 7000 }, { key: 'storage', amount: 500 },
  ] });
  assert.equal(profitDecline(sales, costs, sales, { ...costs, marketing: 500, total: 500 }), null);
});
