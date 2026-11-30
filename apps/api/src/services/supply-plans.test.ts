import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, unlinkSync, rmdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { SupplyPlanListResponse, SupplyPlanRow } from '@savdoiq/shared';

test('automatic supply uses the normal authenticated API and survives retries', async (suite) => {
  const root = resolve(import.meta.dirname, '../../../..');
  const directory = mkdtempSync(join(root, 'node_modules/.cache/supply-integration-'));
  const databasePath = join(directory, 'test.db');
  process.env.DATABASE_URL = `file:${databasePath.replaceAll('\\', '/')}`;
  process.env.NODE_ENV = 'test';
  process.env.UZUM_MODE = 'live';
  process.env.TELEGRAM_BOT_TOKEN = '';
  process.env.SYNC_IN_PROCESS = 'false';

  const originalFetch = globalThis.fetch;
  let mode: 'success' | 'timeout' | 'no_slot' | 'rejected' | 'auth_expired' | 'login_challenge' | 'shop_forbidden' | 'create_challenge' = 'success';
  let creates = 0;
  const slotTime = Date.now() + 86_400_000;
  const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
  const challenge = () => new Response('<title>Just a moment...</title>', {
    status: 403, headers: { 'cf-mitigated': 'challenge', 'content-type': 'text/html' },
  });
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (!url.startsWith('https://api-seller.uzum.uz/api/')) return originalFetch(input, init);
    if (url.endsWith('/oauth/token')) {
      if (mode === 'login_challenge') return challenge();
      return response({ access_token: 'test-access', refresh_token: 'test-refresh', expires_in: 3600 });
    }
    if (url.endsWith('/seller/shop/')) return mode === 'shop_forbidden' ? response({}, 403) : response([{ id: 130436 }]);
    if (url.endsWith('/invoice/sku/stocks')) return response({ payload: { stocks: [{ id: 34, poolSource: 'FULLFILMENT' }] } });
    if (url.endsWith('/invoice/time-slot')) return response({ payload: { timeSlots: mode === 'no_slot' ? [] : [{ timeFrom: slotTime }] } });
    if (url.endsWith('/invoice/create')) {
      creates += 1;
      if (mode === 'create_challenge') return challenge();
      if (mode === 'timeout') throw new TypeError('simulated network interruption');
      if (mode === 'rejected') return response({ error: 'slot taken' }, 409);
      if (mode === 'auth_expired') return response({ error: 'authentication expired' }, 401);
      return response({ id: 123456, invoiceNumber: 1100001234567 });
    }
    throw new Error('Unexpected external request in supply test');
  };

  const sql = spawnSync(process.execPath, [
    join(root, 'node_modules/prisma/build/index.js'), 'migrate', 'diff',
    '--from-empty', '--to-schema-datamodel', join(root, 'packages/db/prisma/schema.prisma'), '--script',
  ], { encoding: 'utf8', cwd: root, env: process.env });
  assert.equal(sql.status, 0, sql.stderr);
  const database = new DatabaseSync(databasePath);
  database.exec(sql.stdout);
  database.close();

  const { prisma } = await import('@savdoiq/db');
  const { toBusinessDate, viewAllowsPage, viewAllowsApi } = await import('@savdoiq/shared');
  const { createApp } = await import('../app.js');
  const { createSession } = await import('../lib/auth.js');
  const { encryptSecret } = await import('../lib/crypto.js');
  const { runDueSupplyPlans } = await import('./supply-plans.js');
  const user = await prisma.user.create({ data: { telegramId: 'test-supply-owner', referralCode: 'test-supply-owner' } });
  const company = await prisma.company.create({ data: { name: 'Supply integration test' } });
  const membership = await prisma.membership.create({ data: { userId: user.id, companyId: company.id, role: 'owner' } });
  await prisma.subscription.create({ data: { companyId: company.id, plan: 'vip', expiresAt: new Date(Date.now() + 86_400_000) } });
  const account = await prisma.uzumAccount.create({ data: { companyId: company.id, status: 'active', apiKeyEnc: encryptSecret('test-api-key') } });
  const store = await prisma.store.create({ data: { companyId: company.id, uzumAccountId: account.id, uzumShopId: '130436', title: 'Test store' } });
  const product = await prisma.product.create({ data: { storeId: store.id, title: 'Test product' } });
  const sku = await prisma.sku.create({ data: { storeId: store.id, productId: product.id, uzumSkuId: '123', sku: 'TEST-SKU', title: 'Test SKU' } });
  const session = await createSession(user.id);
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(done => server.once('listening', done));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/api/v1/warehouse/shipments/automation`;
  const headers = { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' };
  const from = toBusinessDate(new Date());
  const to = toBusinessDate(new Date(slotTime + 86_400_000));
  const draft = () => ({ clientRequestId: randomUUID(), storeId: store.id, from, to, items: [{ skuId: sku.id, quantity: 10, purchasePrice: 12000 }] });
  const request = async <T = SupplyPlanRow>(path: string, method = 'GET', body?: unknown, expected = 200): Promise<T> => {
    const result = await originalFetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const payload = await result.json();
    assert.equal(result.status, expected, JSON.stringify(payload));
    return payload as T;
  };

  try {
    await suite.test('authentication, role and money permissions protect the endpoint', async () => {
      assert.equal((await originalFetch(base)).status, 401);
      assert.equal(viewAllowsPage('warehouse', '/shipments/auto'), false);
      assert.equal(viewAllowsApi('warehouse', 'GET', '/warehouse/shipments/automation'), false);
      await prisma.membership.update({ where: { id: membership.id }, data: { role: 'manager' } });
      await request('/connect', 'POST', { accountId: account.id, login: 'seller@example.test', password: 'test-password' }, 403);
      await prisma.membership.update({ where: { id: membership.id }, data: { role: 'owner' } });
    });
    await suite.test('a blocked sign-in reports the upstream restriction without storing credentials', async () => {
      mode = 'login_challenge';
      const result = await request<{ error: { code: string; message: string } }>('/connect', 'POST', {
        accountId: account.id, login: 'seller@example.test', password: 'test-password',
      }, 503);
      assert.equal(result.error.code, 'portal_browser_verification');
      assert.doesNotMatch(result.error.message, /parol|test-password|<title>/i);
      const stored = await prisma.uzumAccount.findUniqueOrThrow({ where: { id: account.id } });
      assert.equal(stored.portalTokensEnc, null);
      assert.equal(stored.portalLastError, result.error.message);
      mode = 'success';
    });
    await suite.test('connection persists encrypted tokens and exposes no credentials', async () => {
      await request('/connect', 'POST', { accountId: account.id, login: 'seller@example.test', password: 'test-password' });
      const stored = await prisma.uzumAccount.findUniqueOrThrow({ where: { id: account.id } });
      assert.ok(stored.portalTokensEnc?.startsWith('v1.'));
      assert.equal(stored.portalTokensEnc?.includes('test-access'), false);
      const listed = await request<SupplyPlanListResponse>('');
      assert.equal(listed.connections[0].connected, true);
      assert.equal(JSON.stringify(listed).includes('test-password'), false);
      assert.equal(JSON.stringify(listed).includes('test-refresh'), false);
    });
    await suite.test('a forbidden shop lookup during reconnect preserves the existing connection', async () => {
      const before = await prisma.uzumAccount.findUniqueOrThrow({ where: { id: account.id } });
      mode = 'shop_forbidden';
      const result = await request<{ error: { code: string } }>('/connect', 'POST', {
        accountId: account.id, login: 'seller@example.test', password: 'test-password',
      }, 503);
      assert.equal(result.error.code, 'portal_access_denied');
      const after = await prisma.uzumAccount.findUniqueOrThrow({ where: { id: account.id } });
      assert.equal(after.portalTokensEnc, before.portalTokensEnc);
      assert.equal(after.portalLastError, null);
      mode = 'success';
    });
    await suite.test('repeated API submissions return one plan', async () => {
      const body = draft();
      const first = await request('', 'POST', body, 201);
      const second = await request('', 'POST', body);
      assert.equal(first.id, second.id);
      await request('', 'POST', { ...body, items: [{ ...body.items[0], quantity: 11 }] }, 409);
      await Promise.all([runDueSupplyPlans(), runDueSupplyPlans()]);
      assert.equal(creates, 1);
      const saved = await prisma.supplyPlan.findUniqueOrThrow({ where: { id: first.id } });
      assert.equal(saved.status, 'booked');
      assert.equal(saved.invoiceId, '123456');
      assert.equal(saved.nextCheckAt, null);
      await runDueSupplyPlans();
      assert.equal(creates, 1);
    });
    await suite.test('unknown write outcome is never recreated automatically', async () => {
      mode = 'timeout';
      const plan = await request('', 'POST', draft(), 201);
      await runDueSupplyPlans();
      const saved = await prisma.supplyPlan.findUniqueOrThrow({ where: { id: plan.id } });
      assert.equal(saved.status, 'uncertain');
      const attempts = creates;
      await runDueSupplyPlans();
      assert.equal(creates, attempts);
      await request(`/${plan.id}`, 'PATCH', { status: 'waiting', expectedUpdatedAt: saved.updatedAt.toISOString() }, 409);
    });
    await suite.test('closed slots wait thirty minutes', async () => {
      mode = 'no_slot';
      const plan = await request('', 'POST', draft(), 201);
      const attempts = creates;
      await runDueSupplyPlans();
      const saved = await prisma.supplyPlan.findUniqueOrThrow({ where: { id: plan.id } });
      assert.equal(saved.status, 'waiting');
      assert.ok(saved.nextCheckAt && saved.nextCheckAt.getTime() > Date.now() + 29 * 60_000);
      assert.equal(creates, attempts);
      await request(`/${plan.id}`, 'PATCH', { status: 'paused', expectedUpdatedAt: saved.updatedAt.toISOString() });
    });
    await suite.test('a rejected reservation can be retried safely', async () => {
      mode = 'rejected';
      const plan = await request('', 'POST', draft(), 201);
      await runDueSupplyPlans();
      const saved = await prisma.supplyPlan.findUniqueOrThrow({ where: { id: plan.id } });
      assert.equal(saved.status, 'waiting');
      assert.ok(saved.nextCheckAt && saved.nextCheckAt.getTime() > Date.now() + 29 * 60_000);
    });
    await suite.test('expired and interrupted plans do not send another write', async () => {
      const plan = await request('', 'POST', draft(), 201);
      await prisma.supplyPlan.update({ where: { id: plan.id }, data: { to: '2020-01-01' } });
      const attempts = creates;
      await runDueSupplyPlans();
      assert.equal((await prisma.supplyPlan.findUniqueOrThrow({ where: { id: plan.id } })).status, 'expired');
      const interrupted = await request('', 'POST', draft(), 201);
      await prisma.supplyPlan.update({ where: { id: interrupted.id }, data: { status: 'creating', leaseId: 'old', leaseUntil: new Date(0) } });
      await runDueSupplyPlans();
      assert.equal((await prisma.supplyPlan.findUniqueOrThrow({ where: { id: interrupted.id } })).status, 'uncertain');
      assert.equal(creates, attempts);
    });
    await suite.test('a store disabled after planning cannot create a supply', async () => {
      const plan = await request('', 'POST', draft(), 201);
      await prisma.store.update({ where: { id: store.id }, data: { status: 'inactive' } });
      const attempts = creates;
      await runDueSupplyPlans();
      assert.equal((await prisma.supplyPlan.findUniqueOrThrow({ where: { id: plan.id } })).status, 'failed');
      assert.equal(creates, attempts);
      await prisma.store.update({ where: { id: store.id }, data: { status: 'active' } });
    });
    await suite.test('browser verification pauses booking without revoking the connection or repeating the write', async () => {
      mode = 'create_challenge';
      const attempts = creates;
      const plan = await request('', 'POST', draft(), 201);
      await runDueSupplyPlans();
      const saved = await prisma.supplyPlan.findUniqueOrThrow({ where: { id: plan.id } });
      assert.equal(saved.status, 'paused');
      assert.equal(saved.nextCheckAt, null);
      assert.equal(saved.slotAt, null);
      assert.equal(saved.invoiceId, null);
      assert.match(saved.lastError ?? '', /brauzer/);
      assert.equal((await request<SupplyPlanListResponse>('')).connections[0].connected, true);
      await runDueSupplyPlans();
      assert.equal(creates, attempts + 1);
    });
    await suite.test('authentication rejection while creating requires reconnection', async () => {
      mode = 'auth_expired';
      const plan = await request('', 'POST', draft(), 201);
      await runDueSupplyPlans();
      assert.equal((await prisma.supplyPlan.findUniqueOrThrow({ where: { id: plan.id } })).status, 'auth_required');
      assert.ok((await prisma.uzumAccount.findUniqueOrThrow({ where: { id: account.id } })).portalLastError);
    });
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()));
    await prisma.$disconnect();
    for (const file of readdirSync(directory)) unlinkSync(join(directory, file));
    rmdirSync(directory);
  }
});
