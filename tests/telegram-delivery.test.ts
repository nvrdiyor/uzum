import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
test('sale and completed sync each reach Telegram once across overlapping watcher ticks', async (suite) => {
  const root = resolve(import.meta.dirname, '..');
  const directory = mkdtempSync(join(tmpdir(), 'savdoiq-telegram-'));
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
  const { notifyUser } = await import('../apps/api/src/services/notify.js');
  const { runWatcherOnce } = await import('../apps/bot/src/jobs/watcher.js');
  suite.after(async () => {
    await prisma.$disconnect();
    rmSync(directory, { recursive: true });
  });
  suite.mock.method(globalThis, 'fetch', () => assert.fail('unexpected outbound request'));
  const user = await prisma.user.create({ data: { telegramId: '12345', referralCode: 'owner' } });
  const company = await prisma.company.create({ data: { name: 'Test' } });
  await prisma.membership.create({ data: { companyId: company.id, userId: user.id, role: 'owner' } });
  const finishedAt = new Date();
  await prisma.syncJob.create({ data: { companyId: company.id, type: 'full', status: 'done', finishedAt } });
  await notifyUser(user.id, { title: 'Ma’lumotlar tayyor', telegram: false });
  const sale = { title: 'Sotildi: Test', body: '№123', type: 'success', link: '/orders', buttonText: 'Buyurtmani ko‘rish' };
  await notifyUser(user.id, sale);
  const calls: { text: string; button: string }[] = [];
  const bot = { api: { async sendMessage(chat: string, text: string, options: {reply_markup: { inline_keyboard: {text: string}[][] }}) {
    assert.equal(chat, user.telegramId);
    calls.push({ text, button: options.reply_markup.inline_keyboard[0][0].text });
    await new Promise(resolve => setTimeout(resolve, 20));
  } } } as unknown as Parameters<typeof runWatcherOnce>[0];
  await Promise.all([runWatcherOnce(bot), runWatcherOnce(bot)]);
  await runWatcherOnce(bot);
  assert.equal(calls.length, 2);
  assert.equal(calls.filter(c => c.text.includes('tayyor')).length, 1);
  assert.deepEqual(calls.filter(c => c.text.includes('№123')).map(c => c.button), ['Buyurtmani ko‘rish']);
  const sent = await prisma.notification.findFirstOrThrow({ where: { title: sale.title } });
  assert.ok(sent.sentAt);
  await notifyUser(user.id, { ...sale, body: '№124' });
  await runWatcherOnce(bot);
  assert.equal(calls.filter(c => c.text.includes('№124')).length, 1);
});
