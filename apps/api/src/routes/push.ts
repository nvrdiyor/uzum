/**
 * Telefon/brauzer push obunasi (services/web-push.ts).
 *
 *  GET  /push/key          — VAPID ochiq kaliti (sozlanmagan bo'lsa null)
 *  POST /push/subscribe    — shu qurilmani obuna qilish
 *  POST /push/unsubscribe  — shu qurilmani o'chirish
 *  POST /push/test         — o'zimga sinov xabari
 */
import { Router } from 'express';
import { prisma } from '@savdoiq/db';
import { pushSubscribeSchema, pushUnsubscribeSchema } from '@savdoiq/shared';
import { ah, AppError } from '../lib/errors.js';
import { ctx, requireAuth } from '../lib/auth.js';
import { env } from '../env.js';
import { isAllowedEndpoint, pushConfigured, sendPushToUser } from '../services/web-push.js';

const router = Router();
router.use(requireAuth);

/** Bitta foydalanuvchida shuncha qurilma — eskilari o'chiriladi */
const MAX_DEVICES = 10;
/** Sinov xabari tugmasi ketma-ket bosilsa */
const TEST_COOLDOWN_MS = 5_000;
const lastTest = new Map<string, number>();

router.get(
  '/key',
  ah(async (_req, res) => {
    res.json({ publicKey: pushConfigured() ? env.push.publicKey : null });
  }),
);

router.post(
  '/subscribe',
  ah(async (req, res) => {
    const { user } = ctx(req);
    if (!pushConfigured()) throw AppError.badRequest('Push bildirishnomalar serverda hali sozlanmagan');
    const body = pushSubscribeSchema.parse(req.body ?? {});
    if (!isAllowedEndpoint(body.endpoint)) throw AppError.badRequest('Push xizmati manzili qabul qilinmadi');
    const userAgent = String(req.headers['user-agent'] ?? '').slice(0, 300) || null;
    const data = { userId: user.id, p256dh: body.keys.p256dh, auth: body.keys.auth, userAgent, failCount: 0 };
    // Qurilma boshqa akkauntga o'tgan bo'lsa ham — endi shu foydalanuvchiniki
    await prisma.pushSubscription.upsert({
      where: { endpoint: body.endpoint },
      create: { endpoint: body.endpoint, ...data },
      update: data,
    });
    const extra = await prisma.pushSubscription.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      skip: MAX_DEVICES,
      select: { id: true },
    });
    if (extra.length > 0) {
      await prisma.pushSubscription.deleteMany({ where: { id: { in: extra.map((s) => s.id) } } });
    }
    res.json({ ok: true });
  }),
);

router.post(
  '/unsubscribe',
  ah(async (req, res) => {
    const { user } = ctx(req);
    const { endpoint } = pushUnsubscribeSchema.parse(req.body ?? {});
    const result = await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: user.id } });
    res.json({ ok: true, count: result.count });
  }),
);

router.post(
  '/test',
  ah(async (req, res) => {
    const { user } = ctx(req);
    if (!pushConfigured()) throw AppError.badRequest('Push bildirishnomalar serverda hali sozlanmagan');
    const now = Date.now();
    if (now - (lastTest.get(user.id) ?? 0) < TEST_COOLDOWN_MS) throw AppError.tooMany('Biroz kuting');
    lastTest.set(user.id, now);
    const sent = await sendPushToUser(user.id, {
      title: '🔔 SavdoIQ',
      body: 'Sinov xabari: sotuv bo‘lganda telefoningizga shunday xabar keladi.',
      url: '/settings#notifications',
      tag: 'savdoiq-test',
      type: 'success',
    });
    res.json({ ok: sent > 0, sent });
  }),
);

export default router;
