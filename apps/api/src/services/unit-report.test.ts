import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import ExcelJS from 'exceljs';
import { addDays, toBusinessDate, type DashboardResponse, type ProductProfitResponse, type PurchaseReport, type PromosResponse, type UnitEconomicsResponse } from '@savdoiq/shared';

test('Uzum ad costs agree across SKU, product, promotions and Excel', async (suite) => {
  const root = resolve(import.meta.dirname, '../../../..');
  const directory = mkdtempSync(join(tmpdir(), 'savdoiq-pnl-'));
  const dbPath = join(directory, 'test.db');
  process.env.DATABASE_URL = `file:${dbPath.replaceAll('\\', '/')}`;
  process.env.NODE_ENV = 'test';
  process.env.TELEGRAM_BOT_TOKEN = 'unit-test';
  const sql = spawnSync(process.execPath, [
    join(root, 'node_modules/prisma/build/index.js'), 'migrate', 'diff',
    '--from-empty', '--to-schema-datamodel', join(root, 'packages/db/prisma/schema.prisma'), '--script',
  ], { cwd: root, encoding: 'utf8' });
  assert.equal(sql.status, 0, sql.stderr);
  const database = new DatabaseSync(dbPath);
  database.exec(sql.stdout);
  database.close();

  process.env.SAVDOIQ_LOCAL_AI = 'pilot';
  const { prisma } = await import('@savdoiq/db');
  const { createApp } = await import('../app.js');
  const { createSession } = await import('../lib/auth.js');
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  suite.after(async () => {
    await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()));
    await prisma.$disconnect();
    rmSync(directory, { recursive: true });
  });

  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/api/v1`;
  const owner = await prisma.user.create({ data: { telegramId: 'owner-test', botChatId: 'owner-chat', referralCode: 'owner' } });

  const company = await prisma.company.create({ data: { name: 'Shop', onboarded: true } });
  const companyId = company.id;
  await prisma.membership.create({ data: { companyId, userId: owner.id } });
  await prisma.subscription.create({ data: { companyId, plan: 'vip', expiresAt: addDays(new Date(), 30) } });
  const token = (await createSession(owner.id)).token;
  async function get(path: string) {
    const res = await fetch(base + path, { headers: { Authorization: 'Bearer ' + token } });
    assert.equal(res.status, 200, path + ' ' + res.status);
    return res;
  }
  await suite.test('the local AI endpoint is limited to the admin owner and never accepts another company', async () => {
    const post = (body: object, company?: string, suffix = '') => fetch(base + '/analytics/assistant' + suffix, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token,
        ...(company ? { 'x-company-id': company } : {}) }, body: JSON.stringify(body),
    });
    const chat = { question: 'How?', language: 'en', facts: '', history: [] };
    assert.equal((await post(chat, undefined, '/chat')).status, 403);
    assert.equal((await post({ question: 'Budget' })).status, 403);
    await prisma.user.update({ where: { id: owner.id }, data: { role: 'admin' } });
    try {
      assert.equal((await post(chat, 'another-company', '/chat')).status, 403);
      assert.equal((await post({ ...chat, companyId }, undefined, '/chat')).status, 400);
      const blocked = await post({ ...chat, question: 'token abc' }, undefined, '/chat');
      assert.match(blocked.headers.get('content-type')!, /ndjson/);
      assert.deepEqual(await blocked.json(), { done: true, ok: false });
      assert.equal((await post({ question: 'Sales' }, 'another-company')).status, 403);
      assert.equal((await post({ question: 'a'.repeat(201) })).status, 400);
      assert.equal((await post({ question: 'Sales', companyId })).status, 400);
      const me = await (await get('/auth/me')).json() as { localAssistant: boolean };
      assert.equal(me.localAssistant, true);
    } finally {
      await prisma.user.update({ where: { id: owner.id }, data: { role: 'user' } });
    }
  });
  const now = new Date();
  const day = toBusinessDate(now);
  const period = '?from=' + day + '&to=' + day;
  const store = await prisma.store.create({ data: { companyId, title: 'Main' } });
  const storeId = store.id;
  async function merchandise(id: string, sku: string) {
    const product = await prisma.product.create({ data: { storeId: id, title: sku, uzumProductId: '123456' } });
    return prisma.sku.create({ data: { storeId: id, productId: product.id, sku, title: sku,
      price: 100000, purchasePrice: 50000, commissionPct: 15, extraCost: 1000,
      promoOffered: true, promoName: 'Sale', promoPrice: 90000 } });
  }
  const item = await merchandise(storeId, 'Mouse');
  const second = await prisma.store.create({ data: { companyId, title: 'Second' } });
  const twin = await merchandise(second.id, 'Twin');
  const sale = { qty: 2, revenue: 200000, sellPrice: 100000, purchasePrice: 50000, commission: 30000,
    logistics: 10000, payout: 160000, otherCost: 2000, netProfit: 56000, orderedAt: now };
  for (const row of [item, twin]) {
    await prisma.order.create({ data: { storeId: row.storeId, orderedAt: now, status: 'delivered',
      deliveredAt: now, items: { create: { ...sale, skuId: row.id } } } });
  }
  await prisma.expense.createMany({ data: [
    { source: 'uzum', amount: 14000 }, { source: 'uzum-payout', amount: 2000 },
  ].map(fee => ({ ...fee, companyId, storeId, date: now, category: 'marketing', note: 'tovar IDsi — 123456' })) });
  const result = await (await get('/unit' + period)).json() as UnitEconomicsResponse;
  const first = result.rows.items.find(row => row.skuId === item.id)!;
  assert.equal(first.netProfit, 21000);
  assert.equal(first.margin, 21);
  assert.equal(first.totalProfit, 42000);
  assert.equal(result.totals.profit, 98000);
  assert.equal(result.rows.items.find(row => row.skuId === twin.id)?.netProfit, 28000);
  const product = await (await get('/products/' + item.productId + period)).json() as {
    unit: { netProfit: number }; series: { profit: number }[];
  };
  assert.equal(product.unit.netProfit, first.netProfit);
  assert.equal(product.series.at(-1)?.profit, 42000);
  const promos = await (await get('/marketing/promos')).json() as PromosResponse;
  const promo = promos.promos[0]?.rows.find(row => row.skuId === item.id);
  assert.equal(promo?.profitNow, first.netProfit);
  assert.equal(promo?.profitPromo, 13300);
  const forecast = await (await get('/debts/forecast')).json() as { rows: unknown[] };
  assert.deepEqual(forecast.rows, []);
  const plan = await (await get('/planner/budget?storeId=' + storeId)).json() as PurchaseReport;
  assert.deepEqual(plan.rows.map(r => [r.skuId, r.unitProfit]), [[item.id, 21000]]);

  const suggestion = plan.rows[0]!;
  assert.equal(suggestion.productId, item.productId);
  assert.equal(suggestion.storeTitle, 'Main');
  assert.equal(suggestion.stock, 0);
  assert.equal(suggestion.incoming, 0);
  assert.equal(suggestion.sold30, 2);
  assert.ok(suggestion.maxQty > 0 && plan.coverDays > 0);
  // Shaxsiy qarzlar hatto kompaniyaning boshqa a’zosiga ham ko‘rinmasin.
  const lender = { companyId, lender: 'Example', startedOn: addDays(now, -3), trackedFrom: addDays(now, -3), dueOn: addDays(now, 2) };
  await prisma.debt.createMany({ data: [
    { ...lender, ownerOnly: true, amount: 100000 },
    { ...lender, ownerOnly: false, amount: 50000 },
    { ...lender, ownerOnly: false, amount: 70000, dueOn: addDays(now, 40) },
  ] });
  const manager = await prisma.user.create({ data: { telegramId: 'staff-test', referralCode: 'staff' } });
  const membership = await prisma.membership.create({ data: { companyId, userId: manager.id, role: 'manager' } });
  const staffToken = (await createSession(manager.id)).token;
  const staffGet = (path: string) => fetch(base + path, { headers: { Authorization: 'Bearer ' + staffToken } });
  const due = async (response: Response) => (await response.json() as { rows: { amount: number }[] }).rows.map(d => d.amount);
  assert.deepEqual(await due(await get('/debts/forecast')), [150000]);
  assert.deepEqual(await due(await staffGet('/debts/forecast')), [50000]);
  await prisma.membership.update({ where: { id: membership.id }, data: { view: 'warehouse' } });
  assert.equal((await staffGet('/planner/budget')).status, 403);
  assert.equal((await staffGet('/debts/forecast')).status, 403);
  await suite.test('Price snapshots merge by ID and date and stay private to each member', async () => {
    const row = { id: '12', date: day, product: 'Mouse', category: 'PC', keyword: '', sales: null, position: null, price: 90000 };
    const upload = (rows: unknown[], key = token) => fetch(base + '/competitors/history', {
      method: 'POST', headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json'}, body: JSON.stringify({ rows }),
    });
    assert.equal((await upload([row])).status, 200);
    const merge = await upload([row, { ...row, date: toBusinessDate(addDays(now, -1)) }]);
    assert.equal(((await merge.json()) as { rows: unknown[] }).rows.length, 2);
    assert.equal((await upload([{ ...row, price: 100 }])).status, 409);
    assert.equal((await upload([{ ...row, date: '2026-02-30' }])).status, 400);
    assert.equal((await upload([row], staffToken)).status, 403);
    const other = await staffGet('/competitors/history');
    if (other.status === 200) assert.deepEqual((await other.json() as { rows: unknown[] }).rows, []);
    else assert.equal(other.status, 403);
  });
  await suite.test('Planned cash expenses are private, validated and protected from stale writes', async () => {
    const put = (version: number, rows: unknown[]) => fetch(base + '/payout/planned', {
      method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ version, rows }),
    });
    const rows = [{ date: day, value: '320000' }];
    assert.equal((await put(0, [{ date: toBusinessDate(addDays(now, 30)), value: '1' }])).status, 400);
    assert.equal((await put(0, rows)).status, 200);
    assert.equal((await put(0, [])).status, 409);
    assert.deepEqual(await (await get('/payout/planned')).json(), { version: 1, rows });
    assert.equal((await staffGet('/payout/planned')).status, 403);
    assert.equal((await put(1, [])).status, 200);
    assert.deepEqual(await (await get('/payout/planned')).json(), { version: 2, rows: [] });
    assert.equal(((await (await get('/competitors/history')).json()) as { rows: unknown[] }).rows.length, 2);
  });
  const products = await (await get('/products/profit' + period)).json() as { totals: { netProfit: number } };
  assert.equal(products.totals.netProfit, 98000);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await (await get('/export/unit-economics' + period)).arrayBuffer());
  const sheet = book.worksheets[0]!;
  const line = sheet.getRows(1, sheet.rowCount)?.find(row => row.getCell(1).value === item.sku);
  assert.equal(line?.getCell(11).value, first.netProfit);
  assert.equal(line?.getCell(16).value, first.totalProfit);
  await prisma.storageFee.create({ data: { storeId, skuId: item.id, date: now, amount: 1001 } });
  const actual = await (await get('/unit' + period + '&storeId=' + storeId)).json() as UnitEconomicsResponse;
  assert.equal(actual.totals.profit, 40999);
  assert.equal(actual.rows.items[0]?.totalProfit, 40999);
  assert.equal(actual.rows.items[0]?.netProfit, 20500);

  await suite.test('Storage can turn a sold SKU into a loss without double charging store totals', async () => {
    await prisma.storageFee.createMany({ data: [
      { storeId, skuId: item.id, date: now, amount: 42999 },
      { storeId, skuId: null, date: now, amount: 3000 },
    ] });
    const { buildDigestData } = await import('./digest.js');
    const weekly = await buildDigestData('weekly', company, 'vip', {
      kind: 'weekly', day, period: { from: day, to: day }, periodKey: day,
    });
    assert.deepEqual(weekly.worstLoss, { name: 'Mouse', loss: 2000, ads: 14000 });
    assert.equal(weekly.netProfit.value, 51000);
    assert.equal(weekly.adRisk?.limit, 6);
    assert.equal(weekly.adRisk?.share, 7);
    const { runDigest, weeklyWarnings } = await import('./digest.js');
    const warnings = weeklyWarnings({ ...weekly, profitDecrease: 3000, margin: { value: 12, delta: -2 } }, 'uz');
    assert.equal(warnings.length, 4);
    assert.match(warnings.join(' '), /7,00%.*6,00%/);
    await prisma.uzumAccount.create({ data: { companyId, status: 'active', apiKeyEnc: 'fixture' } });
    const sent: string[] = [];
    const send = () => runDigest({ kind: 'weekly', day, period: { from: day, to: day }, periodKey: day }, {
      now, delayMs: 0, transport: {
        message: async (_chat, text) => { sent.push(text); return true; },
        document: async () => ({ ok: true }),
      },
    });
    await send();
    await send();
    assert.equal(sent.length, 1);
    assert.match(sent[0]!, /Mouse/);
    const inbox = await prisma.notification.findMany({ where: { userId: owner.id, type: 'warning' } });
    assert.equal(inbox.length, 1);
    assert.ok(inbox[0]?.sentAt);
    assert.equal(inbox[0]?.link, '/product-profit');
    const dashboard = await (await get('/analytics/dashboard' + period)).json() as {
      topProducts: { skuId: string; profit: number }[]; netProfit: { value: number };
    };
    assert.equal(dashboard.topProducts.find(p => p.skuId === item.id)?.profit, -2000);
    assert.equal(dashboard.netProfit.value, weekly.netProfit.value);
    const perProduct = await (await get('/products/profit' + period)).json() as {
      totals: { netProfit: number; storage: number }; unallocated: number;
    };
    assert.equal(perProduct.totals.storage, 44000);
    assert.equal(perProduct.totals.netProfit, 54000);
    assert.equal(perProduct.unallocated, 3000);
    const file = new ExcelJS.Workbook();
    await file.xlsx.load(await (await get('/export/product-profit' + period)).arrayBuffer());
    const table = file.worksheets[0]!;
    const row = table.getRows(1, table.rowCount)?.find(x => x.getCell(1).value === 'Mouse');
    assert.equal(row?.getCell(15).value, 44000);
    assert.equal(row?.getCell(16).value, -2000);
    const detail = await (await get('/products/' + item.productId + period)).json() as typeof product;
    assert.equal(detail.unit.netProfit, -1000);
    assert.equal(detail.series.at(-1)?.profit, -2000);
    const unit = await (await get('/unit' + period)).json() as UnitEconomicsResponse;
    assert.equal(unit.totals.profit, perProduct.totals.netProfit);
    assert.equal(unit.rows.items.find(s => s.skuId === item.id)?.netProfit, detail.unit.netProfit);
  });

  await suite.test('Returned orders and payout duplicates do not reduce sales twice, missing costs are flagged', async () => {
    // A separate day ensures no fees or sales from the storage test can affect these totals.
    const when = addDays(now, -1);
    const date = toBusinessDate(when);
    const query = '?from=' + date + '&to=' + date;
    await prisma.order.create({ data: { storeId, orderedAt: when, status: 'delivered', deliveredAt: when,
      items: { create: { ...sale, orderedAt: when, skuId: item.id } } } });
    await prisma.order.create({ data: { storeId, orderedAt: when, status: 'returned',
      items: { create: { ...sale, orderedAt: when, skuId: item.id, status: 'returned', returnedAt: when, returnedQty: 2 } } } });
    await prisma.sku.update({ where: { id: twin.id }, data: { purchasePrice: 0 } });
    await prisma.order.create({ data: { storeId: second.id, orderedAt: when, status: 'delivered', deliveredAt: when,
      items: { create: { ...sale, orderedAt: when, skuId: twin.id, purchasePrice: 0, netProfit: 156000 } } } });
    await prisma.expense.createMany({ data: [
      { storeId, category: 'payout_fee', source: 'uzum', amount: 5000, note: 'Erta yechib olish' },
      { storeId, category: 'payout_fee', source: 'uzum-payout', amount: 5000, note: 'Erta yechib olish' },
      { storeId, category: 'marketing', source: 'uzum', amount: 6000, note: 'tovar IDsi — 123456' },
      { storeId: null, category: 'other', source: 'manual', amount: 3000, note: 'Ofis' },
    ].map(fee => ({ ...fee, companyId, date: when })) });
    const dashboard = await (await get('/analytics/dashboard' + query)).json() as DashboardResponse;
    const products = await (await get('/products/profit' + query)).json() as ProductProfitResponse;
    const mouse = products.rows.find(r => r.productId === item.productId)!;
    assert.equal(mouse.returns, 2);
    assert.equal(mouse.units, 2);
    assert.equal(mouse.netProfit, 50000);
    assert.equal(mouse.ads, 6000);
    const missing = products.rows.find(r => r.productId === twin.productId)!;
    assert.ok(missing.flags.includes('noCost'));
    assert.equal(missing.ads, 0);
    assert.equal(dashboard.revenue.value, 400000);
    assert.equal(dashboard.expenses.marketing, 6000);
    assert.equal(dashboard.expenses.payout_fee, 5000);
    assert.equal(dashboard.expenses.periodOnly, 14000);
    assert.equal(products.unallocated, 8000);
    assert.equal(dashboard.netProfit.value, 198000);
    assert.equal(products.totals.netProfit - products.unallocated, dashboard.netProfit.value);
    const main = await (await get('/analytics/dashboard' + query + '&storeId=' + storeId)).json() as DashboardResponse;
    assert.equal(main.netProfit.value, 45000);
    const { buildDigestData } = await import('./digest.js');
    const digest = await buildDigestData('weekly', company, 'vip', {
      kind: 'weekly', day: date, period: { from: date, to: date }, periodKey: date,
    });
    assert.equal(digest.netProfit.value, dashboard.netProfit.value);
  });
});
