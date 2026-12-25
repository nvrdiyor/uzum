import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import webpush from 'web-push';
import type { Paginated, ReminderRow } from '@savdoiq/shared';

test('personal reminders use the API and deliver once per channel across worker retries', async (suite) => {
  const root = resolve(import.meta.dirname, '../../../..');
  const directory = mkdtempSync(join(tmpdir(), 'savdoiq-reminders-'));
  const dbPath = join(directory, 'test.db');
  process.env.DATABASE_URL = `file:${dbPath.replaceAll('\\', '/')}`;
  process.env.NODE_ENV = 'test';
  process.env.TELEGRAM_BOT_TOKEN = 'unit-test';
  const keys = webpush.generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;

  const sql = spawnSync(process.execPath, [
    join(root, 'node_modules/prisma/build/index.js'), 'migrate', 'diff',
    '--from-empty', '--to-schema-datamodel', join(root, 'packages/db/prisma/schema.prisma'), '--script',
  ], { cwd: root, encoding: 'utf8' });
  assert.equal(sql.status, 0, sql.stderr);
  const database = new DatabaseSync(dbPath);
  database.exec(sql.stdout);
  database.close();

  const requests: { chat_id: string; text: string }[] = [];
  const pushes: { body: string; url: string; tag: string }[] = [];
  const fetchLocal = globalThis.fetch;
  suite.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    requests.push(JSON.parse(String(init?.body)));
    return requests.length === 1 ? Response.json({ ok: false }, { status: 503 }) : Response.json({ ok: true });
  });
  suite.mock.method(webpush, 'sendNotification', async (_sub: unknown, payload: string) => {
    pushes.push(JSON.parse(payload));
    return { statusCode: 201, body: '', headers: {} };
  });

  const { prisma } = await import('@savdoiq/db');
  const { createApp } = await import('../app.js');
  const { createSession } = await import('../lib/auth.js');
  const { runDueReminders } = await import('./reminders.js');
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
  const outsider = await prisma.user.create({ data: { telegramId: 'outsider-test', referralCode: 'outsider' } });
  const ownerToken = (await createSession(owner.id)).token;
  const outsiderToken = (await createSession(outsider.id)).token;
  await prisma.pushSubscription.create({ data: {
    userId: owner.id, endpoint: 'https://fcm.googleapis.com/reminder-test', p256dh: 'test-key', auth: 'test-auth',
  } });
  const request = async (method: string, path: string, body?: unknown, token = ownerToken) => fetchLocal(base + path, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const draft = { body: '  Tovarlarni tayyorlash <3  ', dueAt: new Date(Date.now() + 60_000).toISOString() };
  assert.equal((await fetchLocal(`${base}/reminders`)).status, 401);
  assert.equal((await request('POST', '/reminders', { ...draft, dueAt: new Date(0).toISOString() })).status, 400);
  const created = await request('POST', '/reminders', draft);
  assert.equal(created.status, 201);
  const row = await created.json() as ReminderRow;
  assert.equal(row.body, draft.body.trim());
  const path = `/reminders/${row.id}`;
  assert.equal((await request('PATCH', path, draft, outsiderToken)).status, 404);
  assert.equal((await request('DELETE', path, undefined, outsiderToken)).status, 404);
  const foreignList = await (await request('GET', '/reminders', undefined, outsiderToken)).json() as Paginated<ReminderRow>;
  assert.equal(foreignList.total, 0);

  const edit = { ...draft, body: 'SKU <123> uchun yuk tayyorlash' };
  assert.equal((await request('PATCH', path, edit)).status, 204);
  const cancelled = await (await request('POST', '/reminders', draft)).json() as ReminderRow;
  assert.equal((await request('DELETE', `/reminders/${cancelled.id}`)).status, 204);
  await runDueReminders();
  assert.equal(await prisma.notification.count(), 0);

  const where = { id: row.id };
  const dueAt = new Date(Date.now() - 60_000);
  await prisma.reminder.update({ where, data: { dueAt, nextAttemptAt: dueAt } });
  await Promise.all([runDueReminders(), runDueReminders()]);
  assert.equal(requests.length, 1);
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].body, edit.body);
  assert.equal(pushes[0].url, '/reminders');
  assert.equal(requests[0].chat_id, 'owner-chat');
  assert.match(requests[0].text, /SKU &lt;123&gt;/);
  const notification = await prisma.notification.findUniqueOrThrow({ where: { id: pushes[0].tag } });
  assert.equal(notification.body, edit.body);
  assert.equal(notification.userId, owner.id);
  assert.equal(notification.channel, 'reminder');
  assert.equal((await request('PATCH', path, edit)).status, 409);

  // Telegramdagi vaqtinchalik xato faqat shu kanalni qayta navbatga qo‘yadi.
  await prisma.reminder.update({ where, data: { nextAttemptAt: dueAt } });
  await runDueReminders();
  await runDueReminders();
  assert.equal(requests.length, 2);
  assert.equal(pushes.length, 1);
  assert.equal(await prisma.notification.count(), 1);
  const delivered = await prisma.reminder.findUniqueOrThrow({ where });
  assert.ok(delivered.notifiedAt);
  assert.equal(delivered.nextAttemptAt, null);
  assert.equal(delivered.telegramSent, true);
  assert.equal(delivered.pushSent, true);
});
