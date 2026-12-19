/**
 * Telefon/brauzer push bildirishnomalari: sotuv bo'lganda ekranning tepasidan
 * ovoz bilan chiqadigan xabar (api services/web-push.ts, public/sw.js).
 *
 * Android ilova saytni ochadi — push ham shu sayt orqali ishlaydi.
 * Har qurilma alohida yoqiladi (Sozlamalar → Bildirishnomalar).
 */
import { api } from './api';

export type PushState = 'unsupported' | 'unconfigured' | 'denied' | 'off' | 'on';

const SW_URL = '/sw.js';

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/** iPhone/iPad: push faqat "Bosh ekranga qo'shilgan" saytda ishlaydi (iOS 16.4+) */
export function isIos(): boolean {
  return typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

let keyPromise: Promise<string | null> | null = null;

/** Serverning VAPID ochiq kaliti; sozlanmagan bo'lsa null */
function serverKey(): Promise<string | null> {
  keyPromise ??= api
    .get<{ publicKey: string | null }>('/push/key')
    .then((r) => r.publicKey)
    .catch(() => {
      keyPromise = null;
      return null;
    });
  return keyPromise;
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (value.length % 4)) % 4);
  const raw = atob((value + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/** Obuna serverning hozirgi kaliti bilan qilinganmi (kalit almashsa eski obuna ishlamaydi) */
function sameKey(sub: PushSubscription, key: string): boolean {
  const own = sub.options?.applicationServerKey;
  if (!own) return true;
  const a = new Uint8Array(own);
  const b = base64UrlToBytes(key);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration('/');
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  const key = await serverKey();
  if (!key) return 'unconfigured';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'off';
  const sub = await currentSubscription();
  return sub ? 'on' : 'off';
}

/** Ruxsat so'raydi (tugma bosilganda chaqirilsin), obuna bo'ladi va serverga yozadi */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  const key = await serverKey();
  if (!key) return 'unconfigured';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  await navigator.serviceWorker.register(SW_URL, { scope: '/' });
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(key) });
  await api.post('/push/subscribe', sub.toJSON());
  return 'on';
}

/** Shu qurilmani o'chiradi: serverdan ham, brauzerdan ham */
export async function disablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  const sub = await currentSubscription();
  if (sub) {
    await api.post('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => undefined);
    await sub.unsubscribe().catch(() => false);
  }
  return 'off';
}

/**
 * Sahifa ochilganda: shu qurilmada push yoqilgan bo'lsa obunani server bilan
 * moslaydi — brauzer obunani yangilagan bo'lsa ham, qurilmaga boshqa akkaunt
 * bilan kirilgan bo'lsa ham xabar to'g'ri odamga borsin. Xato — jim.
 */
export async function syncPush(): Promise<void> {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return;
    const sub = await currentSubscription();
    if (!sub) return;
    const key = await serverKey();
    if (!key) return;
    if (!sameKey(sub, key)) {
      await sub.unsubscribe();
      await enablePush();
      return;
    }
    await api.post('/push/subscribe', sub.toJSON());
  } catch {
    // push — qo'shimcha; sahifa ishlashiga xalaqit bermaydi
  }
}

/** Akkauntdan chiqishda: bu qurilmaga endi shu akkaunt xabarlari kelmasin */
export async function forgetPushOnServer(): Promise<void> {
  try {
    if (!pushSupported()) return;
    const sub = await currentSubscription();
    if (sub) await api.post('/push/unsubscribe', { endpoint: sub.endpoint });
  } catch {
    // jim
  }
}

export async function sendTestPush(): Promise<number> {
  const res = await api.post<{ sent: number }>('/push/test');
  return res.sent;
}
