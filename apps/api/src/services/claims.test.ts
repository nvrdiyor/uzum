import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { addDays, type LossesResponse, type ClaimApplication } from '@savdoiq/shared';

test('disposal reconciliation, claim package and payment history', async (suite) => {
  const root = resolve(import.meta.dirname, '../../../..');
  const directory = mkdtempSync(join(tmpdir(), 'savdoiq-claims-'));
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
  const now = new Date();
  const store = await prisma.store.create({ data: { companyId, title: 'Demo Shop' } });
  const storeId = store.id;
  const product = await prisma.product.create({ data: { storeId, title: 'Magnit & <sinov> $&', uzumProductId: '12345' } });
  const sku = await prisma.sku.create({ data: {
    productId: product.id, storeId, title: 'Magnit', sku: 'DEMO-MAGNET', uzumSkuId: '12644690',
    barcode: '0012345678901', price: 100000, commissionPct: 15, qtyDefected: 1,
  } });
  const skuId = sku.id;
  await prisma.shipment.create({ data: { companyId, storeId, code: 'FBO-11', status: 'accepted',
    source: 'uzum', acceptedAt: addDays(now, -70), items: { create: [{ skuId, qty: 10, accepted: 10 }] } } });
  const { upsertReturns } = await import('./importer.js');
  const invoices = ['101', '102'].map(id => ({
    id, orderCode: id, skuId: '12644690', qty: 3, amount: 300000,
    returnedAt: addDays(now, -44).toISOString(), status: 'utilized' as const, kind: 'DEFECTED',
  }));
  await upsertReturns(storeId, invoices.map(i => ({ ...i, status: 'pending' as const })));
  await upsertReturns(storeId, invoices);
  await upsertReturns(storeId, invoices);
  const defect = await prisma.lossRecord.create({ data: { storeId, skuId, source: 'defect',
    happenedAt: now, qty: 1, amount: 85000, type: 'damaged' } });
  const loss = await prisma.lossRecord.create({ data: { storeId, skuId, source: 'balance',
    happenedAt: now, qty: 3, amount: 255000 } });
  const requisites = { signature: 'Test A.B', fio: 'Test Ali Bek', entity: 'TEST & SON', license: '00000111',
    contractDate: '15.05.2026', contractNo: '0001', address: 'Test 1', tin: '000000001',
    account: '00000000000000000001', bank: 'Bank Test', mfo: '00100' };
  const url = '/warehouse/losses';
  const send = (suffix: string, body: object = {}, method = 'POST') => fetch(base + url + suffix, {
    method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const { returnState } = await import('./disposals.js');
  const { loadBalances } = await import('./stock-balance.js');
  assert.equal(returnState({ status: 'UTILIZED', completedDate: '2026-12-01' }), 'utilized');
  assert.equal(returnState({ status: 'UTILIZED', canceledDate: '2026-12-01' }), 'canceled');
  assert.equal(returnState({ status: 'COMPLETED' }), 'completed');
  assert.equal(returnState({ status: 'PROCESSING' }), 'pending');
  const balance = (await loadBalances([storeId])).bySku.get(skuId)!;
  assert.equal(balance.returnedToSeller, 6);
  assert.equal(balance.unaccounted, 3);
  const report = await (await get(url)).json() as LossesResponse;
  const disposed = report.rows.items.filter(r => r.status === 'utilized');
  assert.equal(report.utilizedQty, 6);
  assert.equal(disposed.length, 2);
  assert.ok(disposed.every(i => i.amount === 0 && i.qty === 3 && i.sku === sku.sku));
  assert.equal(report.rows.items.find(r => r.id === defect.id)?.status, 'defective');
  assert.equal(report.totals.amount, 255000);
  assert.equal((await (await get(url + '?status=utilized')).json() as LossesResponse).rows.items.length, 2);
  assert.equal((await (await get(url + '?scheme=FBS')).json() as LossesResponse).rows.items.length, 0);
  const draft = await (await get(url + '/claim-draft')).json() as { ids: string[]; qty: number; amount: number };
  assert.deepEqual(draft.ids, [loss.id]);
  assert.equal(draft.amount, 255000);
  assert.equal(draft.qty, 3);
  assert.equal((await send('/' + defect.id + '/claim')).status, 400);
  assert.equal((await send('/' + defect.id, { status: 'claimed' }, 'PATCH')).status, 400);
  for (const id of [defect.id, disposed[0].id, 'unknown']) {
    assert.equal((await send('/claim-package', { ids: [loss.id, id] })).status, 400);
  }
  assert.equal((await send('/claim-package', { ids: draft.ids, expectedTotal: 300000 })).status, 400);
  const reportBook = new ExcelJS.Workbook();
  await reportBook.xlsx.load(await (await get('/export/losses')).arrayBuffer());
  const rows = reportBook.worksheets[0].getSheetValues().filter(r => Array.isArray(r) && r.includes('Utilizatsiya qilingan'));
  assert.equal(rows.length, 2);

  assert.equal((await send('/requisites', requisites, 'PUT')).status, 200);
  const make = () => send('/claim-package', { ids: draft.ids, date: '2026-12-30', expectedQty: 3, expectedTotal: 255000 });
  const result = await make();
  assert.equal(result.status, 200);
  assert.match(result.headers.get('content-disposition')!, /poteryanie_tovari_261230-001.zip/);
  const zip = await JSZip.loadAsync(await result.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files).sort(), ['Доп_соглашение.docx','Потери.xlsx','Претензия.docx']);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await zip.file('Потери.xlsx')!.async('arraybuffer'));
  const sheet = book.worksheets[0];
  assert.equal(sheet.rowCount, 3);
  assert.equal(sheet.getCell('A2').value, product.title);
  assert.equal(sheet.getCell('B2').value, sku.uzumSkuId);
  assert.equal(sheet.getCell('C2').value, sku.barcode);
  assert.equal(sheet.getCell('E2').value, 85000);
  assert.equal(sheet.getCell('F2').value, 3);
  assert.equal(sheet.getCell('G2').formula, 'E2*F2');
  assert.equal(sheet.getCell('G3').result, 255000);
  for (const file of ['Доп_соглашение.docx','Претензия.docx']) {
    const doc = await JSZip.loadAsync(await zip.file(file)!.async('arraybuffer'));
    const xml = await doc.file('word/document.xml')!.async('string');
    assert.ok(xml.includes('TEST &amp; SON') && !xml.includes('{{'));
    if (file === 'Претензия.docx') {
      assert.ok(xml.includes('255000') && xml.includes('Magnit &amp; &lt;sinov&gt; $&amp;'));
    } else assert.ok(xml.includes('Test A.B') && xml.includes('15.05.2026'));
  }
  const list = async () => await (await get(url + '/applications')).json() as ClaimApplication[];
  assert.equal((await list())[0].status, 'draft');
  assert.equal((await make()).status, 200);
  assert.equal((await send('/claim-bulk', { number: 1 })).status, 200);
  assert.equal((await send('/claim-bulk', { number: 2 })).status, 400);
  assert.equal((await send('/applications/2', {}, 'DELETE')).status, 200);
  assert.equal((await send('/applications/1', {}, 'DELETE')).status, 400);
  assert.equal((await send('/applications/1/download')).status, 200);
  assert.equal((await send('/' + loss.id, { status: 'compensated' }, 'PATCH')).status, 400);
  const save = (qty: number, revision = 1, close = false) => send('/applications/1', {
    paid: [{ id: loss.id, qty }], revision, ticket: 'T33', close,
  }, 'PATCH');
  assert.equal((await save(4)).status, 400);
  assert.equal((await save(1)).status, 200);
  assert.equal((await save(2)).status, 400);
  const partial = await (await get(url + '?comp=1')).json() as LossesResponse;
  assert.equal(partial.claims?.pendingAmount, 170000);
  assert.equal(partial.claims?.receivedAmount, 85000);
  assert.equal((await save(3, 2, true)).status, 200);
  assert.equal((await list())[0].status, 'closed');
  assert.equal((await list())[0].ticket, 'T33');
  assert.equal((await prisma.lossRecord.findUniqueOrThrow({ where: { id: loss.id } })).compensated, 255000);
});
