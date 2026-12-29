import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allocateBudget, cashForecast } from './planning';

test('purchase plan prioritizes critical profitable SKUs and never exceeds budget or demand', () => {
  const item = { skuId: 'A', sku: 'A', title: 'A', unitCost: 300, unitProfit: 150, maxQty: 2, critical: false, daysLeft: 2 };
  const plan = allocateBudget(850, [item, { ...item, skuId: 'B', unitCost: 250, unitProfit: 10, critical: true },
    { ...item, skuId: 'C', unitCost: 1, unitProfit: -10 }]);
  assert.deepEqual(plan.rows.map(x => [x.skuId, x.qty]), [['B', 2], ['A', 1]]);
  assert.equal(plan.left, 50);
  assert.equal(plan.profit, 170);
  assert.equal(allocateBudget(0, [item]).rows.length, 0);
  assert.equal(allocateBudget(10000, [item]).spent, 600);
});

test('cash forecasts use net payouts once and warn about a shortfall even if month-end is positive', () => {
  const result = cashForecast('2026-12-25', 500, [
    { date: '2027-01-02', net: 700 }, { date: '2027-01-24', net: 1111 },
  ], [{ date: '2026-12-01', amount: 200 }, { date: '2026-12-26', amount: 350 }],
  [{ date: '2026-12-26', amount: 100 }]);
  assert.equal(result.rows.length, 3);
  assert.equal(result.shortage?.date, '2026-12-26');
  assert.equal(result.low, -150);
  assert.equal(result.balance, 550);
});
