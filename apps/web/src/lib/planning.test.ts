import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advice, purchaseAdvice, salesLeaders } from './purchase-advice';
import { allocateBudget, cashForecast, replenishments } from './planning';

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

test('restock recommendations use planner quantities and prioritize low stock without inventing a budget', () => {
  const item = { skuId: 'A', sku: 'A', title: 'A', unitCost: 1000, unitProfit: 150, maxQty: 5, critical: false,
    daysLeft: 3, productId: 'item', storeTitle: 'Shop', sold30: 12, stock: 2, incoming: 4, orderBy: null };
  const rows = [item, { ...item, skuId: 'B', sku: 'B', critical: true, daysLeft: 0, maxQty: 6 },
    { ...item, skuId: 'C', maxQty: 0 }, { ...item, skuId: 'D', unitProfit: -10 }, { ...item, skuId: 'E', sold30: 0 }];
  assert.deepEqual(replenishments(rows).map(r => [r.sku, r.qty, r.cost]), [['B', 6, 6000], ['A', 5, 5000]]);
  const report = { rows: rows.slice(0, 2), skipped: 1, leadDays: 7, coverDays: 30 };
  const text = purchaseAdvice(report, null, advice.uz, String, true);
  assert.match(text, /B — 6 dona · 6000/);
  assert.match(text, /30 kunda sotildi 12 · Qoldiq 2 · Yo‘lda va partiyada 4/);
  assert.match(text, /Ko‘rsatilgan xaridlar · 11000/);
  assert.match(purchaseAdvice(report, 2500, advice.uz, String, true), /B — 2 dona · 2000/);
  assert.match(purchaseAdvice({ ...report, rows: [] }, null, advice.uz, String, true), /SKU topilmadi/);
  assert.equal(salesLeaders([{ units: 1, revenue: 9000 }, { units: 9, revenue: 900 }])[0]?.units, 9);
});
