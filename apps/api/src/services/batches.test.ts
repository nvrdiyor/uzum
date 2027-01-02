import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { addDays, type BatchListResponse, type BatchDetail } from '@savdoiq/shared';

test('MY batches have independent totals, order, profit settings and shipment status', async (suite) => {
  const root = resolve(import.meta.dirname, '../../../..');
  const directory = mkdtempSync(join(tmpdir(), 'savdoiq-batches-'));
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
  const owner = await prisma.user.create({ data: { telegramId: 'owner-test', botChatId: '', referralCode: 'owner' } });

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
  async function save<T = unknown>(path: string, body: object, status = 200): Promise<T> {
    const response = await fetch(base + '/batches' + path, {
      method: path ? 'PUT' : 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, status, path + ' ' + response.status);
    return await response.json() as T;
  }
  const list = async (tab = '') => (await get('/batches' + tab)).json() as Promise<BatchListResponse>;

  // A seller may have opted out of profit tracking on a regular batch.
  const trip = { cargoName: 'FAST', delivery: 'avto', trip: '232' };
  const item = { name: 'Demo', ...trip, qty: 4, priceCny: 20, cargoCost: 5000 };
  const legacy = await prisma.purchaseBatch.create({
    data: { companyId, name: '6-Partiya', rate: 1800, forUzum: false, position: 7, items: { create: item } },
  });
  const existing = await prisma.purchaseBatch.create({
    data: { companyId, name: 'FOR MY', rate: 1800, personal: true, forUzum: false, items: { create: item } },
  });
  const first = await save<BatchDetail>('', { name: '1-partiya', personal: true, rate: 1800 }, 201);
  assert.equal(first.personal, true);
  assert.equal(first.forUzum, false);
  const updated = await save<BatchDetail>('/' + first.id, {
    name: first.name, rate: first.rate, expectedUpdatedAt: first.updatedAt, items: [{ ...item, qty: 3 }],
  });
  assert.equal(updated.personal, true);
  const my = await list('?tab=my');
  assert.deepEqual(my.items.map(b => b.id), [first.id, existing.id]);
  assert.equal(my.grand.qty, 7);
  assert.equal(my.grand.cargoUzs, 10000);
  const uzum = await list();
  assert.deepEqual(uzum.items.map(b => b.id), [legacy.id]);
  assert.equal(uzum.grand.qty, 4);
  assert.equal(uzum.grand.cargoUzs, 5000);

  await save('/order', { personal: true, ids: [legacy.id, first.id] }, 400);
  await save('/order', { personal: true, ids: [existing.id, first.id] });
  assert.deepEqual((await list('?tab=my')).items.map(b => b.id), [existing.id, first.id]);
  assert.equal((await prisma.purchaseBatch.findUniqueOrThrow({ where: { id: legacy.id } })).position, 7);
  await save('/' + first.id + '/uzum', { forUzum: true }, 400);

  // A shared cargo trip only updates shipments within the same tab.
  await save('/' + first.id + '/shipment', { ...trip, status: 'arrived' });
  assert.deepEqual((await list('?tab=my')).items.map(b => b.status), ['arrived', 'arrived']);
  assert.deepEqual(await list('?tab=uzum'), uzum);
  const regular = await save<BatchDetail>('', { name: '7-Partiya', rate: 1800 }, 201);
  assert.equal(regular.personal, false);
  assert.equal(regular.forUzum, true);
  assert.equal((await list('?tab=my')).total, 2);

  await suite.test('platforms persist per item and company across both tabs, without altering costs', async () => {
    const detail = async (id: string) => (await get('/batches/' + id)).json() as Promise<BatchDetail>;
    const write = (batch: BatchDetail, items: (typeof item & { platform?: string })[], status = 200) =>
      save<BatchDetail>('/' + batch.id, { name: batch.name, rate: batch.rate, expectedUpdatedAt: batch.updatedAt, items }, status);
    const original = await detail(existing.id);
    assert.equal(original.items[0].platform, '');
    const tagged = await write(original, [{ ...item, platform: ' pdd ' }]);
    assert.equal(tagged.items[0].platform, 'PDD');
    assert.deepEqual(tagged.totals, original.totals);
    const oldClient = await write(tagged, [item]);
    assert.equal(oldClient.items[0].platform, 'PDD');
    const withCustom = await write(oldClient, ['1688', 'taobao', ' Ali   Express ', 'ALI EXPRESS'].map(platform => ({ ...item, platform })));
    assert.deepEqual(withCustom.items.map(i => i.platform), ['1688', 'Taobao', 'Ali Express', 'Ali Express']);
    assert.deepEqual(withCustom.platformNames, ['Ali Express']);
    await write(withCustom, [{ ...item, platform: 'X'.repeat(61) }], 400);
    await write(withCustom, [{ ...item, platform: 'invalid\u0000platform' }], 400);
    const carried = await write(withCustom, [item, item, item, item]);
    assert.deepEqual(carried.items.map(i => i.platform), withCustom.items.map(i => i.platform));
    const cleared = await write(carried, [{ ...item, platform: '' }]);
    assert.equal(cleared.items[0].platform, '');
    assert.deepEqual(cleared.platformNames, ['Ali Express']);
    const other = await prisma.company.create({ data: { name: 'Other' } });
    await prisma.purchasePlatform.create({ data: { companyId: other.id, nameKey: 'other', name: 'Other' } });
    const standard = await detail(legacy.id);
    assert.deepEqual(standard.platformNames, ['Ali Express']);
    await write(standard, [{ ...item, platform: 'ali express' }]);
    assert.equal((await detail(legacy.id)).items[0].platform, 'Ali Express');
    assert.deepEqual((await detail(legacy.id)).totals, standard.totals);
  });
});
