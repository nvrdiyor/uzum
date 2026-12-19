/**
 * Web Push — telefon (va kompyuter brauzeri) ekranining tepasidan ovoz bilan
 * chiqadigan bildirishnoma (2026-12-20, egasi: "telegram botga sms boradi
 * sotilsa ... ilovada ham keladigan qil").
 *
 * Ilova (Android TWA) savdoiq.uz saytini ochadi, shuning uchun push sayt
 * darajasida: sahifa `public/sw.js` service worker'ini o'rnatadi, brauzer
 * push obunasini beradi, u `PushSubscription` jadvaliga yoziladi. Xabar
 * `notifyUser` (services/notify.ts) Telegramga yuborgan payt shu yerdan
 * foydalanuvchining hamma qurilmalariga ketadi.
 *
 * Kalitlar: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (.env). Bo'lmasa push
 * o'chiq turadi va hech narsa yuborilmaydi — Telegram xabarlari ishlayveradi.
 */
import webpush from 'web-push';
import { prisma } from '@savdoiq/db';
import { env } from '../env.js';

/**
 * Brauzerlarning push xizmatlari. Obuna manzili faqat shulardan biri bo'lishi
 * mumkin: server shu manzilga so'rov yuboradi va ixtiyoriy manzil qabul
 * qilinsa, istalgan foydalanuvchi serverni ichki tarmoqqa so'rov yuboradigan
 * vositaga aylantira olardi (SSRF).
 */
const PUSH_HOSTS = [
  'fcm.googleapis.com', // Chrome, Android ilova, Edge (Android), Samsung, Opera, Yandex
  'android.googleapis.com',
  'push.services.mozilla.com', // Firefox
  'push.apple.com', // Safari / iPhone (bosh ekranga qo'shilgan sayt)
  'notify.windows.com', // Edge (Windows)
];

/** Telefon o'chiq yoki internetsiz bo'lsa push xizmati xabarni shuncha saqlaydi */
const TTL_SECONDS = 6 * 60 * 60;
/** Ketma-ket shuncha xatodan keyin obuna o'chiriladi (qurilma yo'qolgan) */
const MAX_FAILS = 5;
const SEND_TIMEOUT_MS = 10_000;

export function isAllowedEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

export function pushConfigured(): boolean {
  return Boolean(env.push.publicKey && env.push.privateKey);
}

let vapidState: 'unset' | 'ready' | 'broken' = 'unset';

/** VAPID kalitlarini bir marta o'rnatadi; noto'g'ri bo'lsa push o'chiq qoladi (jarayon yiqilmaydi) */
function vapidReady(): boolean {
  if (!pushConfigured() || vapidState === 'broken') return false;
  if (vapidState === 'ready') return true;
  const subject = env.push.subject || (env.webUrl.startsWith('https://') ? env.webUrl : 'https://savdoiq.uz');
  try {
    webpush.setVapidDetails(subject, env.push.publicKey, env.push.privateKey);
    vapidState = 'ready';
    return true;
  } catch (err) {
    vapidState = 'broken';
    // eslint-disable-next-line no-console
    console.warn('[push] VAPID kalitlari noto‘g‘ri — push o‘chiq:', err instanceof Error ? err.message : err);
    return false;
  }
}

export interface PushMessage {
  title: string;
  body?: string;
  /** Bosilganda ochiladigan sahifa: ichki yo'l ('/sales?order=…') yoki to'liq URL */
  url?: string;
  /** Bir xil `tag`li xabar oldingisining o'rnini oladi; har sotuvga o'z tegi — ustma-ust turadi */
  tag?: string;
  type?: 'info' | 'success' | 'warning' | 'danger';
}

interface SubRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  failCount: number;
}

async function sendOne(sub: SubRow, payload: string): Promise<boolean> {
  if (!isAllowedEndpoint(sub.endpoint)) {
    await prisma.pushSubscription.deleteMany({ where: { id: sub.id } }).catch(() => undefined);
    return false;
  }
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
      TTL: TTL_SECONDS,
      // Telefon uxlab yotgan bo'lsa ham darhol yetkazilsin
      urgency: 'high',
      timeout: SEND_TIMEOUT_MS,
    });
    await prisma.pushSubscription
      .updateMany({ where: { id: sub.id }, data: { lastOkAt: new Date(), failCount: 0 } })
      .catch(() => undefined);
    return true;
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    // 404/410 — obuna yo'q: ilova o'chirilgan yoki ruxsat olib qo'yilgan. Boshqa urinilmaydi
    const gone = status === 404 || status === 410 || sub.failCount + 1 >= MAX_FAILS;
    await (gone
      ? prisma.pushSubscription.deleteMany({ where: { id: sub.id } })
      : prisma.pushSubscription.updateMany({ where: { id: sub.id }, data: { failCount: { increment: 1 } } })
    ).catch(() => undefined);
    // eslint-disable-next-line no-console
    console.warn(
      `[push] yuborilmadi${status ? ` (${status})` : ''}${gone ? ', obuna o‘chirildi' : ''}:`,
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

/**
 * Foydalanuvchining hamma qurilmalariga push. Qaytaradi — nechtasiga yetdi.
 * Hech qachon xato otmaydi: push Telegram xabarini to'xtatmasligi kerak.
 */
export async function sendPushToUser(userId: string, msg: PushMessage): Promise<number> {
  if (!vapidReady()) return 0;
  try {
    const subs = await prisma.pushSubscription.findMany({
      where: { userId },
      select: { id: true, endpoint: true, p256dh: true, auth: true, failCount: true },
    });
    if (subs.length === 0) return 0;
    // Push xizmatlari ~4 KB gacha qabul qiladi — matn qisqartiriladi
    const payload = JSON.stringify({
      title: msg.title.slice(0, 120),
      body: (msg.body ?? '').slice(0, 600),
      url: msg.url ?? '/dashboard',
      tag: msg.tag,
      type: msg.type ?? 'info',
      ts: Date.now(),
    });
    const results = await Promise.all(subs.map((s) => sendOne(s, payload)));
    return results.filter(Boolean).length;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[push] sendPushToUser xatosi:', err instanceof Error ? err.message : err);
    return 0;
  }
}
