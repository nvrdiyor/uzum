import { randomUUID } from 'node:crypto';
import { prisma, type SupplyPlan, type UzumAccount } from '@savdoiq/db';
import {
  SUPPLY_CHECK_MINUTES,
  SUPPLY_PLAN_STATUSES,
  featureAccess,
  resolvePlan,
  toBusinessDate,
  type SupplyPlanListResponse,
  type SupplyPlanRow,
  type SupplyPlanStatus,
} from '@savdoiq/shared';
import { z } from 'zod';
import { env } from '../env.js';
import { AppError } from '../lib/errors.js';
import { decryptSecret, encryptSecret } from '../lib/crypto.js';
import {
  PortalAuthError,
  PortalConnectionError,
  PortalWriteError,
  createPortalSupply,
  findPortalSlot,
  getPortalShopIds,
  loginPortal,
  portalAccessIssue,
  refreshPortal,
  type PortalTokens,
} from '../uzum/portal.js';
import { notifyCompanyOwners } from './notify.js';
import { enqueueSync } from './sync.js';

const INTERVAL_MS = SUPPLY_CHECK_MINUTES * 60_000;
const LEASE_MS = 5 * 60_000;
const RECONNECT = 'Seller kabinetiga qayta ulaning';
const UNCERTAIN = 'Uzumdagi natijani tekshirish kerak. Takroriy ta’minlash yaratish to‘xtatildi';

const storedItemSchema = z.object({
  skuId: z.string().min(1),
  uzumSkuId: z.string().min(1),
  sku: z.string(),
  title: z.string(),
  imageUrl: z.string().nullable(),
  quantity: z.number().int().min(1),
  purchasePrice: z.number().finite().min(0),
});
const storedItemsSchema = z.array(storedItemSchema).min(1).max(100);
export type StoredSupplyItem = z.infer<typeof storedItemSchema>;

export interface SupplyPlanProvider {
  login: typeof loginPortal;
  refresh: typeof refreshPortal;
  shopIds: typeof getPortalShopIds;
  slot: typeof findPortalSlot;
  create: typeof createPortalSupply;
}

const liveProvider: SupplyPlanProvider = {
  login: loginPortal,
  refresh: refreshPortal,
  shopIds: getPortalShopIds,
  slot: findPortalSlot,
  create: createPortalSupply,
};

export function storedSupplyItems(raw: string): StoredSupplyItem[] {
  return storedItemsSchema.parse(JSON.parse(raw) as unknown);
}

export function supplyPlanRow(plan: SupplyPlan & { store: { title: string } }): SupplyPlanRow {
  return {
    id: plan.id,
    storeId: plan.storeId,
    storeTitle: plan.store.title,
    from: plan.from,
    to: plan.to,
    status: SUPPLY_PLAN_STATUSES.includes(plan.status as SupplyPlanStatus) ? plan.status as SupplyPlanStatus : 'failed',
    items: storedSupplyItems(plan.items).map(({ uzumSkuId: _privateId, ...item }) => item),
    lastCheckedAt: plan.lastCheckedAt?.toISOString() ?? null,
    nextCheckAt: plan.nextCheckAt?.toISOString() ?? null,
    lastError: plan.lastError,
    invoiceId: plan.invoiceId,
    invoiceCode: plan.invoiceCode,
    slotAt: plan.slotAt?.toISOString() ?? null,
    updatedAt: plan.updatedAt.toISOString(),
  };
}

export async function listSupplyPlans(companyId: string, role: string): Promise<SupplyPlanListResponse> {
  const [plans, accounts] = await Promise.all([
    prisma.supplyPlan.findMany({ where: { companyId }, include: { store: { select: { title: true } } }, orderBy: { createdAt: 'desc' } }),
    prisma.uzumAccount.findMany({
      where: { companyId, status: 'active' },
      select: { id: true, label: true, portalTokensEnc: true, portalLastError: true, stores: { select: { id: true } } },
    }),
  ]);
  return {
    plans: plans.map(supplyPlanRow),
    connections: accounts.map(account => ({
      accountId: account.id,
      label: account.label,
      connected: Boolean(account.portalTokensEnc) && !account.portalLastError,
      lastError: account.portalLastError,
      accessIssue: portalAccessIssue(account.portalLastError),
      storeIds: account.stores.map(store => store.id),
    })),
    canEdit: role === 'owner' || role === 'manager',
    isOwner: role === 'owner',
    intervalMinutes: SUPPLY_CHECK_MINUTES,
  };
}

async function claimAccount(accountId: string, lease: string, now: Date): Promise<boolean> {
  const claimed = await prisma.uzumAccount.updateMany({
    where: { id: accountId, status: 'active', OR: [{ portalLeaseUntil: null }, { portalLeaseUntil: { lte: now } }] },
    data: { portalLeaseId: lease, portalLeaseUntil: new Date(now.getTime() + LEASE_MS) },
  });
  return claimed.count === 1;
}

async function releaseAccount(accountId: string, lease: string): Promise<void> {
  await prisma.uzumAccount.updateMany({
    where: { id: accountId, portalLeaseId: lease },
    data: { portalLeaseId: null, portalLeaseUntil: null },
  });
}

export async function connectSupplyPortal(
  companyId: string,
  accountId: string,
  login: string,
  password: string,
): Promise<void> {
  if (env.uzum.mode !== 'live') throw AppError.badRequest('Seller kabinetiga ulanish jonli Uzum rejimida ishlaydi');
  const account = await prisma.uzumAccount.findFirst({
    where: { id: accountId, companyId, status: 'active' },
    include: { stores: { select: { uzumShopId: true } } },
  });
  if (!account) throw AppError.notFound('Uzum kabineti topilmadi');
  const lease = randomUUID();
  if (!await claimAccount(account.id, lease, new Date()))
    throw AppError.conflict('Kabinetda tekshiruv ketmoqda. Birozdan so‘ng qayta urining');
  try {
    const tokens = await liveProvider.login(login, password);
    const shops = new Set(await liveProvider.shopIds(tokens));
    const ownShops = account.stores.flatMap(store => store.uzumShopId ? [store.uzumShopId] : []);
    if (ownShops.length === 0 || ownShops.some(id => !shops.has(id)))
      throw AppError.badRequest('Bu seller hisobi tanlangan Uzum kabinetining do‘konlariga kira olmaydi');
    const saved = await prisma.uzumAccount.updateMany({
      where: { id: account.id, companyId, portalLeaseId: lease, portalLeaseUntil: { gt: new Date() } },
      data: { portalTokensEnc: encryptSecret(JSON.stringify(tokens)), portalExpiresAt: new Date(tokens.expiresAt), portalLastError: null },
    });
    if (saved.count !== 1) throw AppError.conflict('Ulanish vaqti tugadi. Qayta urining');
    await prisma.supplyPlan.updateMany({
      where: { uzumAccountId: account.id, companyId, status: 'auth_required', to: { gte: toBusinessDate(new Date()) } },
      data: { status: 'waiting', lastError: null, nextCheckAt: new Date(), failureStreak: 0 },
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof PortalConnectionError) {
      console.warn('[supply] seller connection:', error.code);
      if (error.code === 'portal_rate_limited') throw new AppError(429, error.code, error.message);
      await prisma.uzumAccount.updateMany({
        where: { id: account.id, companyId, portalLeaseId: lease, portalTokensEnc: null },
        data: { portalLastError: error.message },
      });
      throw new AppError(503, error.code, error.message);
    }
    if (error instanceof PortalAuthError) throw new AppError(400, error.code, error.message);
    throw new AppError(502, 'portal_unavailable', 'Seller kabineti bilan bog‘lanib bo‘lmadi. Keyinroq qayta urining');
  } finally {
    await releaseAccount(account.id, lease);
  }
}

const tokenSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.string().datetime(),
});

async function currentTokens(account: UzumAccount, lease: string, provider: SupplyPlanProvider): Promise<PortalTokens> {
  if (!account.portalTokensEnc) throw new PortalAuthError(RECONNECT);
  let tokens: PortalTokens;
  try { tokens = tokenSchema.parse(JSON.parse(decryptSecret(account.portalTokensEnc)) as unknown); }
  catch { throw new PortalAuthError(RECONNECT); }
  if (Date.parse(tokens.expiresAt) > Date.now() + 60_000) return tokens;
  const refreshed = await provider.refresh(tokens);
  const saved = await prisma.uzumAccount.updateMany({
    where: { id: account.id, portalLeaseId: lease, portalLeaseUntil: { gt: new Date() } },
    data: { portalTokensEnc: encryptSecret(JSON.stringify(refreshed)), portalExpiresAt: new Date(refreshed.expiresAt), portalLastError: null },
  });
  if (saved.count !== 1) throw AppError.conflict('Tekshiruv boshqa jarayonga o‘tdi');
  return refreshed;
}

async function notifyPlan(plan: SupplyPlan, title: string, body: string, warning = false): Promise<void> {
  await notifyCompanyOwners(plan.companyId, {
    type: warning ? 'warning' : 'success', title, body,
    link: '/shipments/auto', buttonText: 'Ta’minlash rejasini ko‘rish', requireFlag: 'notifyStock',
  });
}

/** Uzilgan o'qish qayta bajariladi. Uzilgan yozuv tekshirilmaguncha qayta yaratilmaydi. */
async function recoverSupplyClaims(now: Date): Promise<void> {
  await prisma.supplyPlan.updateMany({
    where: { status: 'checking', leaseUntil: { lte: now } },
    data: { status: 'waiting', leaseId: null, leaseUntil: null, nextCheckAt: now },
  });
  const uncertain = await prisma.supplyPlan.findMany({ where: { status: 'creating', leaseUntil: { lte: now } }, take: 30 });
  for (const plan of uncertain) {
    const changed = await prisma.supplyPlan.updateMany({
      where: { id: plan.id, status: 'creating', leaseId: plan.leaseId, leaseUntil: { lte: now } },
      data: { status: 'uncertain', nextCheckAt: null, lastError: UNCERTAIN },
    });
    if (changed.count === 1) await notifyPlan(plan, 'Ta’minlash natijasini tekshirish kerak', UNCERTAIN, true);
  }
}

async function processSupplyPlan(id: string, provider: SupplyPlanProvider, now: Date): Promise<boolean> {
  const candidate = await prisma.supplyPlan.findUnique({ where: { id } });
  if (!candidate) return false;
  const lease = randomUUID();
  const claimedAt = new Date();
  if (!await claimAccount(candidate.uzumAccountId, lease, claimedAt)) return false;
  let creating = false;
  let plan: SupplyPlan | null = null;
  try {
    const claimed = await prisma.supplyPlan.updateMany({
      where: { id, status: 'waiting', nextCheckAt: { lte: now } },
      data: { status: 'checking', lastCheckedAt: claimedAt, leaseId: lease, leaseUntil: new Date(claimedAt.getTime() + LEASE_MS) },
    });
    if (claimed.count !== 1) return false;
    const loaded = await prisma.supplyPlan.findUnique({
      where: { id },
      include: { store: true, uzumAccount: true, company: { include: { subscription: true } } },
    });
    if (!loaded) return false;
    plan = loaded;
    const fence = { id, leaseId: lease, status: 'checking' };
    const today = toBusinessDate(now);
    if (loaded.to < today) {
      await prisma.supplyPlan.updateMany({ where: fence, data: { status: 'expired', nextCheckAt: null, lastError: null, leaseId: null, leaseUntil: null } });
      return true;
    }
    if (featureAccess(resolvePlan(loaded.company.subscription), 'shipments') !== 'full') {
      await prisma.supplyPlan.updateMany({ where: fence, data: { status: 'paused', nextCheckAt: null, lastError: 'Ta’minlash uchun faol tarif kerak', leaseId: null, leaseUntil: null } });
      return true;
    }
    if (loaded.store.status !== 'active' || loaded.store.companyId !== loaded.companyId || loaded.store.uzumAccountId !== loaded.uzumAccountId || !loaded.store.uzumShopId)
      throw AppError.badRequest('Do‘konning Uzum kabineti o‘zgargan. Yangi reja yarating');
    const items = storedSupplyItems(loaded.items);
    const skus = await prisma.sku.findMany({
      where: { id: { in: items.map(item => item.skuId) }, storeId: loaded.storeId, archived: false },
      select: { id: true, uzumSkuId: true },
    });
    if (skus.length !== items.length || items.some(item => !skus.some(sku => sku.id === item.skuId && sku.uzumSkuId === item.uzumSkuId)))
      throw AppError.badRequest('Rejadagi ayrim SKU endi mavjud emas. Yangi reja yarating');
    const tokens = await currentTokens(loaded.uzumAccount, lease, provider);
    if (!(await provider.shopIds(tokens)).includes(loaded.store.uzumShopId)) throw new PortalAuthError(RECONNECT);
    const from = loaded.from > today ? loaded.from : today;
    const requestItems = items.map(item => ({ uzumSkuId: item.uzumSkuId, quantity: item.quantity, purchasePrice: item.purchasePrice }));
    const slot = await provider.slot(tokens, loaded.store.uzumShopId, requestItems, from, loaded.to);
    if (!slot) {
      await prisma.supplyPlan.updateMany({
        where: fence,
        data: { status: 'waiting', lastError: null, failureStreak: 0, nextCheckAt: new Date(Date.now() + INTERVAL_MS), leaseId: null, leaseUntil: null },
      });
      return true;
    }
    const slotAt = new Date(slot.timeFrom);
    const slotDay = toBusinessDate(slotAt);
    if (!Number.isFinite(slotAt.getTime()) || slotDay < from || slotDay > loaded.to || slotAt.getTime() <= Date.now())
      throw AppError.badRequest('Uzum tanlangan oraliqdan tashqaridagi vaqtni qaytardi');
    // Ijara yo'qolgan yoki foydalanuvchi pauza qilgan bo'lsa tashqi yozuv boshlanmaydi.
    const accountRenewed = await prisma.uzumAccount.updateMany({
      where: { id: loaded.uzumAccountId, portalLeaseId: lease, portalLeaseUntil: { gt: new Date() } },
      data: { portalLeaseUntil: new Date(Date.now() + LEASE_MS) },
    });
    if (accountRenewed.count !== 1) return true;
    const writing = await prisma.supplyPlan.updateMany({
      where: { ...fence, leaseUntil: { gt: new Date() } },
      data: { status: 'creating', slotAt, nextCheckAt: null, leaseUntil: new Date(Date.now() + LEASE_MS) },
    });
    if (writing.count !== 1) return true;
    creating = true;
    const result = await provider.create(tokens, loaded.store.uzumShopId, requestItems, slot);
    const saved = await prisma.supplyPlan.updateMany({
      where: { id, leaseId: lease, status: { in: ['creating', 'uncertain'] }, invoiceId: null },
      data: { status: 'booked', invoiceId: result.invoiceId, invoiceCode: result.invoiceCode, lastError: null, failureStreak: 0, nextCheckAt: null, leaseId: null, leaseUntil: null },
    });
    if (saved.count === 1) {
      await notifyPlan(loaded, `Ta’minlash yaratildi: №${result.invoiceCode}`, `${loaded.store.title} · ${toBusinessDate(slotAt)} · ${items.reduce((sum, item) => sum + item.quantity, 0)} dona tovar`);
      try { await enqueueSync(loaded.companyId, loaded.uzumAccountId, 'incremental'); }
      catch { console.warn('[supply] yaratilgan ta’minlash uchun sinxron navbatga qo‘yilmadi'); }
    }
    return true;
  } catch (error) {
    if (!plan) throw error;
    const fence = { id, leaseId: lease, status: { in: ['checking', 'creating'] } };
    if (error instanceof PortalConnectionError && error.code !== 'portal_rate_limited') {
      const changed = await prisma.supplyPlan.updateMany({
        where: fence,
        data: { status: 'paused', lastError: error.message, nextCheckAt: null, slotAt: null, leaseId: null, leaseUntil: null },
      });
      if (changed.count === 1) await notifyPlan(plan, 'Avtomatik band qilish to‘xtatildi', error.message, true);
    } else if (error instanceof PortalAuthError) {
      await prisma.uzumAccount.updateMany({
        where: { id: plan.uzumAccountId, portalLeaseId: lease },
        data: { portalLastError: RECONNECT },
      });
      const changed = await prisma.supplyPlan.updateMany({
        where: fence,
        data: { status: 'auth_required', lastError: RECONNECT, nextCheckAt: null, leaseId: null, leaseUntil: null },
      });
      if (changed.count === 1) await notifyPlan(plan, 'Seller kabinetiga qayta ulanish kerak', RECONNECT, true);
    } else if (creating) {
      const uncertain = !(error instanceof PortalWriteError) || error.uncertain;
      const message = uncertain ? UNCERTAIN : 'Uzum slotni band qilmadi. Tekshiruv 30 daqiqadan so‘ng takrorlanadi';
      const changed = await prisma.supplyPlan.updateMany({
        where: fence,
        data: {
          status: uncertain ? 'uncertain' : 'waiting', lastError: message,
          nextCheckAt: uncertain ? null : new Date(Date.now() + INTERVAL_MS),
          failureStreak: { increment: 1 }, leaseId: null, leaseUntil: null,
        },
      });
      if (changed.count === 1 && (uncertain || plan.failureStreak === 2))
        await notifyPlan(plan, 'Ta’minlash yaratishda xatolik', message, true);
    } else {
      const permanent = error instanceof AppError;
      const message = permanent ? error.message : 'Uzum bilan bog‘lanib bo‘lmadi. Tekshiruv 30 daqiqadan so‘ng takrorlanadi';
      const changed = await prisma.supplyPlan.updateMany({
        where: fence,
        data: {
          status: permanent ? 'failed' : 'waiting', lastError: message,
          nextCheckAt: permanent ? null : new Date(Date.now() + INTERVAL_MS),
          failureStreak: { increment: 1 }, leaseId: null, leaseUntil: null,
        },
      });
      if (changed.count === 1 && (permanent || plan.failureStreak === 2))
        await notifyPlan(plan, 'Ta’minlash rejasini tekshiring', message, true);
    }
    return true;
  } finally {
    await releaseAccount(candidate.uzumAccountId, lease);
  }
}

/** Maxsus provayder faqat testda: demo rejim jonli ta'minlash yaratmaydi. */
export async function runDueSupplyPlans(options: { now?: Date; provider?: SupplyPlanProvider } = {}): Promise<number> {
  if (options.provider && env.nodeEnv !== 'test') throw new Error('Sinov provayderi faqat test muhitida ishlaydi');
  if (env.uzum.mode !== 'live' && !options.provider) return 0;
  const now = options.now ?? new Date();
  await recoverSupplyClaims(now);
  const due = await prisma.supplyPlan.findMany({
    where: { status: 'waiting', nextCheckAt: { lte: now } },
    orderBy: { nextCheckAt: 'asc' }, take: 10, select: { id: true },
  });
  let count = 0;
  for (const plan of due) {
    try {
      if (await processSupplyPlan(plan.id, options.provider ?? liveProvider, now)) count += 1;
    } catch {
      // Sessiya yoki API javobi logga yozilmaydi. Baza tiklangach ijara orqali davom etadi.
      console.warn('[supply] ta’minlash rejasini tekshirib bo‘lmadi');
    }
  }
  return count;
}
