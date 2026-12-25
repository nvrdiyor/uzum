import { prisma } from '@savdoiq/db';
import { env } from '../env.js';
import { absoluteLink, escapeHtml, sendTelegramMessage } from './notify.js';
import { pushConfigured, sendPushToUser } from './web-push.js';

const LINK = '/reminders';
const RETRY_MS = 60_000;
const MAX_ATTEMPTS = 3;
const titles = { uz: 'SavdoIQ eslatmasi', ru: 'Напоминание SavdoIQ', en: 'SavdoIQ reminder' };

export async function runDueReminders(): Promise<void> {
  const now = new Date();
  const retryAt = new Date(now.getTime() + RETRY_MS);
  const rows = await prisma.reminder.findMany({
    where: { nextAttemptAt: { lte: now }, user: { status: 'active' } },
    orderBy: { nextAttemptAt: 'asc' },
    take: 10,
    include: { user: { select: {
      telegramId: true, botChatId: true, languageCode: true,
      _count: { select: { pushSubscriptions: true } },
    } } },
  });

  const deliveries: Promise<unknown>[] = [];
  for (const row of rows) {
    const { languageCode, botChatId, telegramId, _count } = row.user;
    const title = languageCode === 'ru' ? titles.ru : languageCode === 'en' ? titles.en : titles.uz;
    const tag = `reminder-${row.id}`;
    // Eslatmani egallash va qo‘ng‘iroqchaga yozish bitta tranzaksiyada bajariladi.
    const claimed = await prisma.$transaction(async (tx) => {
      const updated = await tx.reminder.updateMany({
        where: { id: row.id, nextAttemptAt: { equals: row.nextAttemptAt, lte: now } },
        data: { notifiedAt: row.notifiedAt ?? now, nextAttemptAt: retryAt, attempts: { increment: 1 } },
      });
      if (!updated.count) return null;
      const { body } = await tx.reminder.findUniqueOrThrow({ where: { id: row.id }, select: { body: true } });
      if (!row.notifiedAt) {
        await tx.notification.create({ data: {
          id: tag, userId: row.userId, channel: 'reminder', title, body, link: LINK,
        } });
      }
      return { body };
    });
    if (!claimed) continue;

    const sendTelegram = Boolean(env.telegram.botToken) && !row.telegramSent;
    const sendPush = pushConfigured() && _count.pushSubscriptions > 0 && !row.pushSent;
    const telegramText = `<b>${title}</b>\n\n${escapeHtml(claimed.body)}\n\n${escapeHtml(absoluteLink(LINK) ?? LINK)}`;
    deliveries.push(Promise.all([
      sendTelegram ? sendTelegramMessage(botChatId ?? telegramId, telegramText) : false,
      sendPush ? sendPushToUser(row.userId, { title, body: claimed.body, url: LINK, tag }) : 0,
    ]).then(([telegramOk, pushCount]) => {
      const pushOk = pushCount > 0;
      const retry = row.attempts + 1 < MAX_ATTEMPTS && ((sendTelegram && !telegramOk) || (sendPush && !pushOk));
      return prisma.reminder.updateMany({
        where: { id: row.id, nextAttemptAt: retryAt },
        data: {
          telegramSent: row.telegramSent || telegramOk,
          pushSent: row.pushSent || pushOk,
          nextAttemptAt: retry ? retryAt : null,
        },
      });
    }).catch(() => console.warn('[reminders] Xabar natijasini yozib bo‘lmadi')));
  }
  await Promise.all(deliveries);
}
