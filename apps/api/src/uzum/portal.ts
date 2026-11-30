import { cabinetInvoiceNumber } from './live.js';

const PORTAL_BASE = 'https://api-seller.uzum.uz/api';
const TIMEOUT_MS = 20_000;
const DAY_MS = 86_400_000;
const CLIENT_AUTH = `Basic ${Buffer.from('b2b-front:clientSecret').toString('base64')}`;

export interface PortalTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
}

export interface PortalSupplyItem {
  uzumSkuId: string;
  quantity: number;
  purchasePrice: number;
}

export interface PortalSlot {
  timeFrom: number;
  stockId: number;
}

export class PortalAuthError extends Error {
  readonly uncertain = false;

  constructor(
    message = 'Uzum seller seansini tasdiqlamadi. Kabinetga qayta ulaning',
    readonly code: 'portal_session_rejected' | 'portal_credentials_rejected' = 'portal_session_rejected',
  ) {
    super(message);
    this.name = 'PortalAuthError';
  }
}

const CONNECTION_ERRORS = {
  portal_browser_verification: 'Uzum SavdoIQ serveridan kirish uchun brauzer tasdig‘ini talab qildi.',
  portal_access_denied: 'Uzum SavdoIQ serveridan yuborilgan so‘rovga ruxsat bermadi.',
  portal_rate_limited: 'Uzum kirish urinishlarini vaqtincha chekladi. Keyinroq qayta urining.',
};

export function portalAccessIssue(lastError: string | null) {
  if (lastError === CONNECTION_ERRORS.portal_browser_verification) return 'portal_browser_verification' as const;
  if (lastError === CONNECTION_ERRORS.portal_access_denied) return 'portal_access_denied' as const;
  return null;
}

export class PortalConnectionError extends Error {
  constructor(readonly code: keyof typeof CONNECTION_ERRORS) {
    super(CONNECTION_ERRORS[code]);
    this.name = 'PortalConnectionError';
  }
}

export class PortalWriteError extends Error {
  constructor(message: string, readonly uncertain: boolean) {
    super(message);
    this.name = 'PortalWriteError';
  }
}

function record(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  throw new Error('Uzum javobi kutilgan shaklda kelmadi');
}

function positiveInteger(value: unknown): number {
  const number = typeof value === 'string' && /^[0-9]+$/.test(value) ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isSafeInteger(number) || number <= 0)
    throw new Error('Uzum identifikatori yoki miqdori noto‘g‘ri');
  return number;
}

function skuList(items: readonly PortalSupplyItem[]) {
  if (!items.length) throw new Error('Ta’minlash uchun tovar tanlang');
  const ids = new Set<number>();
  return items.map((item) => {
    const skuId = positiveInteger(item.uzumSkuId);
    const quantityToStock = positiveInteger(item.quantity);
    if (ids.has(skuId)) throw new Error('Ta’minlashda bir SKU takrorlangan');
    ids.add(skuId);
    if (!Number.isFinite(item.purchasePrice) || item.purchasePrice < 0 || item.purchasePrice > Number.MAX_SAFE_INTEGER)
      throw new Error('Ta’minlash tannarxi noto‘g‘ri');
    return { skuId, quantityToStock, purchasePrice: item.purchasePrice };
  });
}

/** Uzumning sotuvchi kabinetida ishlatiladigan yo'llar. So'rovlar qayta yuborilmaydi. */
async function portalRequest(
  path: string,
  options: { tokens?: PortalTokens; body?: unknown; form?: URLSearchParams; write?: boolean } = {},
): Promise<unknown> {
  const { tokens, body, form, write = false } = options;
  if (tokens && (!tokens.accessToken.trim() || /[\r\n]/.test(tokens.accessToken))) throw new PortalAuthError();
  let response: Response;
  try {
    response = await fetch(`${PORTAL_BASE}${path}`, {
      method: body !== undefined || form ? 'POST' : 'GET',
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'uz',
        'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json',
        Authorization: tokens ? `Bearer ${tokens.accessToken}` : CLIENT_AUTH,
      },
      body: form ? form.toString() : body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'error',
    });
  } catch {
    if (write) throw new PortalWriteError('Uzum ta’minlashni yaratganini tasdiqlab bo‘lmadi. Kabinetdan tekshiring', true);
    throw new Error('Uzum kabinetiga ulanib bo‘lmadi. Keyinroq qayta tekshiriladi');
  }
  // Cloudflare tekshiruv sahifasi OAuth javobidan oldin keladi.
  if (response.headers.get('cf-mitigated') === 'challenge') throw new PortalConnectionError('portal_browser_verification');
  if (response.status === 403) throw new PortalConnectionError('portal_access_denied');
  if (form && response.status === 429) throw new PortalConnectionError('portal_rate_limited');
  if (form && (response.status === 400 || response.status === 401)) {
    const data: unknown = await response.json().catch(() => null);
    if (data && typeof data === 'object' && 'error' in data && data.error === 'invalid_grant') {
      if (form.get('grant_type') === 'password')
        throw new PortalAuthError('Uzum login yoki parolni qabul qilmadi.', 'portal_credentials_rejected');
      throw new PortalAuthError();
    }
    throw new Error('Uzum seans ochish so‘rovini bajarmadi');
  }
  if (response.status === 401) throw new PortalAuthError();
  if (!response.ok) {
    if (write) throw new PortalWriteError('Uzum ta’minlash yaratish so‘rovini bajarolmadi', response.status >= 500);
    throw new Error('Uzum kabineti so‘rovni bajarolmadi. Keyinroq qayta tekshiriladi');
  }
  try {
    return await response.json();
  } catch {
    if (write) throw new PortalWriteError('Uzum ta’minlashni yaratganini tasdiqlab bo‘lmadi. Kabinetdan tekshiring', true);
    throw new Error('Uzum javobi kutilgan shaklda kelmadi');
  }
}

function parseTokens(value: unknown, previousRefresh?: string): PortalTokens {
  const data = record(value);
  const accessToken = data.access_token;
  const refreshToken = data.refresh_token ?? previousRefresh;
  const seconds = Number(data.expires_in);
  const expires = Date.now() + seconds * 1000;
  if (
    typeof accessToken !== 'string' || !accessToken.trim() || /[\r\n]/.test(accessToken) ||
    typeof refreshToken !== 'string' || !refreshToken.trim() ||
    !Number.isFinite(seconds) || seconds <= 0 || !Number.isFinite(new Date(expires).getTime())
  ) throw new Error('Uzum seans ma’lumotlarini to‘liq qaytarmadi');
  return { accessToken, refreshToken, expiresAt: new Date(expires).toISOString() };
}

export async function loginPortal(login: string, password: string): Promise<PortalTokens> {
  const username = login.includes('@') ? login.trim() : login.replace(/\D/g, '');
  if (!username || !password) throw new PortalAuthError('Uzum kabineti uchun email yoki telefon va parolni kiriting.', 'portal_credentials_rejected');
  const form = new URLSearchParams({ grant_type: 'password', username, password, referer: '' });
  return parseTokens(await portalRequest('/oauth/token', { form }));
}

export async function refreshPortal(tokens: PortalTokens): Promise<PortalTokens> {
  if (!tokens.refreshToken.trim()) throw new PortalAuthError();
  const form = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.refreshToken });
  return parseTokens(await portalRequest('/oauth/token', { form }), tokens.refreshToken);
}

export async function getPortalShopIds(tokens: PortalTokens): Promise<string[]> {
  const data = await portalRequest('/seller/shop/', { tokens });
  if (!Array.isArray(data)) throw new Error('Uzum do‘konlar ro‘yxati kutilgan shaklda kelmadi');
  return [...new Set(data.map((shop) => String(positiveInteger(record(shop).id))))];
}

/** Sana Toshkent bo'yicha. Qisqa oy va kabisa sanalari ham tekshiriladi. */
function dateStart(day: string): number {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day)) throw new Error('Ta’minlash sanasi noto‘g‘ri');
  const at = Date.parse(`${day}T00:00:00+05:00`);
  if (!Number.isFinite(at) || new Date(at + 5 * 3_600_000).toISOString().slice(0, 10) !== day)
    throw new Error('Ta’minlash sanasi noto‘g‘ri');
  return at;
}

export async function findPortalSlot(
  tokens: PortalTokens,
  shopId: string,
  items: readonly PortalSupplyItem[],
  from: string,
  to: string,
): Promise<PortalSlot | null> {
  const shop = positiveInteger(shopId);
  const selected = skuList(items);
  const start = dateStart(from);
  const end = dateStart(to) + DAY_MS;
  if (start >= end) throw new Error('Ta’minlash sanalari oralig‘i noto‘g‘ri');
  const now = Date.now();
  if (end <= now) return null;
  const stocksData = record(await portalRequest(`/seller/shop/${shop}/v2/invoice/sku/stocks`, {
    tokens, body: { skuList: selected.map(({ skuId }) => ({ skuId })) },
  }));
  const stocks = record(stocksData.payload).stocks;
  if (!Array.isArray(stocks)) throw new Error('Uzum omborlar ro‘yxati kutilgan shaklda kelmadi');
  const fulfilment = stocks.map(record).filter((stock) => stock.poolSource === 'FULLFILMENT');
  if (fulfilment.length !== 1) throw new Error('Tanlangan tovarlar uchun Uzum qabul omborini aniq tanlash kerak');
  const stockId = positiveInteger(fulfilment[0].id);
  const slotData = record(await portalRequest(`/seller/shop/${shop}/v2/invoice/time-slot`, {
    tokens,
    body: { skuList: selected, poolSource: 'FULLFILMENT', timeFrom: Math.max(now, start), timeTo: end - 1 },
  }));
  const slots = record(slotData.payload).timeSlots;
  if (!Array.isArray(slots)) throw new Error('Uzum taymslotlari kutilgan shaklda kelmadi');
  const starts = slots.map((slot) => record(slot).timeFrom).filter((at): at is number =>
    typeof at === 'number' && Number.isSafeInteger(at) && at > now && at >= start && at < end,
  );
  if (!starts.length) return null;
  return { timeFrom: Math.min(...starts), stockId };
}

export async function createPortalSupply(
  tokens: PortalTokens,
  shopId: string,
  items: readonly PortalSupplyItem[],
  slot: PortalSlot,
): Promise<{ invoiceId: string; invoiceCode: string }> {
  let body: { skuList: ReturnType<typeof skuList>; timeFrom: number; stockId: number };
  let shop: number;
  try {
    shop = positiveInteger(shopId);
    body = { skuList: skuList(items), timeFrom: positiveInteger(slot.timeFrom), stockId: positiveInteger(slot.stockId) };
    if (body.timeFrom <= Date.now()) throw new Error('Tanlangan taymslot vaqti o‘tgan');
  } catch {
    throw new PortalWriteError('Ta’minlash tovarlari yoki taymslot ma’lumoti noto‘g‘ri', false);
  }
  const response = await portalRequest(`/seller/shop/${shop}/v2/invoice/create`, { tokens, body, write: true });
  try {
    const data = record(response);
    const invoiceId = String(positiveInteger(data.id));
    const invoiceNumber = data.invoiceNumber;
    const code = invoiceNumber == null ? invoiceId : String(positiveInteger(invoiceNumber));
    return { invoiceId, invoiceCode: cabinetInvoiceNumber(code) };
  } catch {
    throw new PortalWriteError('Uzum ta’minlashni yaratganini tasdiqlab bo‘lmadi. Kabinetdan tekshiring', true);
  }
}
