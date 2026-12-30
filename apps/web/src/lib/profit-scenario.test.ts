import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectProfit, scenarioCount } from './profit-scenario';

const sku = 'LOOTBOX-ARCANEZEROFX-КРАСН';
const question = sku + ' — 25 dona olb kelsam qancha foyda qilaman';
const red = { sku, skuId: 'red', units: 3, netProfit: 61000, cogs: 120000, flags: [] };
const blue = { ...red, sku: 'LOOTBOX-ARCANEZEROFX-СИН', skuId: 'blue', netProfit: -15000 };
const row = { productId: 'mat', title: 'Mouse mat', variants: [red, blue] };
const prior = { count: 25, skuId: 'red', sku };

test('The pasted SKU and quantity take priority over both the parent and previous variant', () => {
  assert.equal(scenarioCount(question), 25);
  assert.deepEqual(projectProfit([row], question, 25, { count: 8, skuId: 'blue' }), {
    productId: 'mat', scenario: prior, sold: 3, perUnit: 20333, cost: 1000000, profit: 508333,
  });
  assert.equal(projectProfit([row], blue.sku + ' 4ta', 4, prior).profit, -20000);
  assert.equal(projectProfit([row], '10 ta-chi?', 10, prior).profit, 203333);
  assert.equal(projectProfit([row], '10 ta olsam?', 10, undefined, row.productId, sku + ' foyda').profit, 203333);
  assert.equal(projectProfit([row], '50 bo‘lsa-chi?', 50, prior).profit, 1016667);
  assert.equal(projectProfit([row], 'NEW-ITEM 50ta', 50, prior).problem, 'missing');
  assert.equal(projectProfit([row], 'Mouse mat', 8).problem, 'choose');
  assert.equal(projectProfit([row, row], question, 25).problem, 'choose');
  assert.equal(projectProfit([], '10 ta-chi?', 10, prior).problem, 'missing');
});

test('Profit forecasts need an observed sale and a known cost', () => {
  for (const [v, issue] of [[{ units: 0 }, 'sales'], [{ cogs: 0 }, 'cost'], [{ flags: ['noCost'] as ['noCost'] }, 'cost']] as const) {
    assert.equal(projectProfit([{ ...row, variants: [{ ...red, ...v }] }], question, 25).problem, issue);
  }
});

test('A new quantity is not a budget, date, SKU suffix or historical sales question', () => {
  for (const q of ['25ta olib kelsam qancha foyda?', '25 dona sotsamchi', 'прибыль если продам 25 шт', 'profit if I sell 25 units']) {
    assert.equal(scenarioCount(q), 25, q);
  }
  for (const q of ['10 ta-chi?', '10tasi sotilsa', '10 bo‘lsa-chi?', '10chi']) assert.equal(scenarioCount(q, prior), 10, q);
  for (const q of ['ABC-30PCS foyda', '30 kunlik foyda', '5 mln budjet', '25 ta sotildi', '25 ta sotdim qancha foyda qildim', '2026-12-01']) {
    assert.equal(scenarioCount(q, prior), null, q);
  }
  assert.equal(scenarioCount('25 ta olsam 10 ta sotsam'), 'clarify');
  assert.equal(scenarioCount(sku, { count: 13 }), 13);
});
