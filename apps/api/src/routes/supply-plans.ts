import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { prisma, type SupplyPlan } from '@savdoiq/db';
import {
  supplyPlanControlSchema,
  supplyPlanCreateSchema,
  supplyPortalConnectSchema,
  toBusinessDate,
  type SupplyPlanCreateInput,
} from '@savdoiq/shared';
import { companyCtx, requireAuth, requireCompany, requireFeature, requireRole } from '../lib/auth.js';
import { AppError, ah } from '../lib/errors.js';
import { env } from '../env.js';
import { connectSupplyPortal, listSupplyPlans, storedSupplyItems, supplyPlanRow, type StoredSupplyItem } from '../services/supply-plans.js';
import { teamAudit } from '../services/team.js';

const router = Router();
router.use(requireAuth, requireCompany, requireFeature('shipments'));

const connectLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => `${req.ctx?.user.id ?? 'unknown'}:${typeof req.body?.accountId === 'string' ? req.body.accountId : ''}`,
  message: { error: { code: 'too_many_requests', message: 'Kirish urinishlari ko‘p. Birozdan so‘ng qayta urining' } },
});

router.get('/', ah(async (req, res) => {
  const { company, membership } = companyCtx(req);
  res.json(await listSupplyPlans(company.id, membership?.role ?? 'viewer'));
}));

router.post('/connect', requireRole('owner'), connectLimiter, ah(async (req, res) => {
  const { company, user } = companyCtx(req);
  const input = supplyPortalConnectSchema.parse(req.body ?? {});
  await connectSupplyPortal(company.id, input.accountId, input.login, input.password);
  await teamAudit(req, user.id, 'supply.portal.connected', 'uzumAccount', input.accountId, { companyId: company.id });
  const account = await prisma.uzumAccount.findFirstOrThrow({
    where: { id: input.accountId, companyId: company.id },
    select: { id: true, label: true, portalTokensEnc: true, portalLastError: true, stores: { select: { id: true } } },
  });
  res.json({
    accountId: account.id, label: account.label,
    connected: Boolean(account.portalTokensEnc) && !account.portalLastError,
    lastError: account.portalLastError, storeIds: account.stores.map(store => store.id),
  });
}));

function sameRequest(plan: SupplyPlan, input: SupplyPlanCreateInput): boolean {
  const canonical = (items: { skuId: string; quantity: number; purchasePrice: number }[]) => JSON.stringify(
    items.map(item => ({ skuId: item.skuId, quantity: item.quantity, purchasePrice: item.purchasePrice }))
      .sort((a, b) => a.skuId.localeCompare(b.skuId)),
  );
  return plan.storeId === input.storeId && plan.from === input.from && plan.to === input.to &&
    canonical(storedSupplyItems(plan.items)) === canonical(input.items);
}

router.post('/', requireRole('owner', 'manager'), ah(async (req, res) => {
  const { company, user } = companyCtx(req);
  const input = supplyPlanCreateSchema.parse(req.body ?? {});
  const lookup = { companyId_clientRequestId: { companyId: company.id, clientRequestId: input.clientRequestId } };
  const existing = await prisma.supplyPlan.findUnique({ where: lookup, include: { store: { select: { title: true } } } });
  if (existing) {
    if (!sameRequest(existing, input)) throw AppError.conflict('Bu so‘rov raqami boshqa ta’minlash rejasi uchun ishlatilgan');
    res.json(supplyPlanRow(existing));
    return;
  }
  if (env.uzum.mode !== 'live') throw AppError.badRequest('Avtomatik ta’minlash jonli Uzum rejimida ishlaydi');
  const today = toBusinessDate(new Date());
  if (input.to < today) throw AppError.badRequest('Tanlangan sana oralig‘i tugagan');
  const store = await prisma.store.findFirst({
    where: { id: input.storeId, companyId: company.id, status: 'active' },
    include: { uzumAccount: true },
  });
  if (!store?.uzumAccountId || !store.uzumAccount || !store.uzumShopId)
    throw AppError.badRequest('Do‘konning Uzum kabinetini ulang');
  if (store.uzumAccount.status !== 'active' || !store.uzumAccount.portalTokensEnc || store.uzumAccount.portalLastError)
    throw AppError.badRequest('Avval ushbu do‘kon uchun seller kabinetiga ulaning');
  const skus = await prisma.sku.findMany({
    where: { id: { in: input.items.map(item => item.skuId) }, storeId: store.id, archived: false },
    select: { id: true, uzumSkuId: true, sku: true, title: true, imageUrl: true, product: { select: { title: true, imageUrl: true } } },
  });
  if (skus.length !== input.items.length || skus.some(sku => !sku.uzumSkuId))
    throw AppError.badRequest('Barcha SKU tanlangan do‘konning faol Uzum tovarlari bo‘lsin');
  const items: StoredSupplyItem[] = input.items.map(item => {
    const sku = skus.find(candidate => candidate.id === item.skuId)!;
    return {
      ...item,
      uzumSkuId: sku.uzumSkuId!,
      sku: sku.sku,
      title: sku.title || sku.product.title,
      imageUrl: sku.imageUrl ?? sku.product.imageUrl,
    };
  });
  try {
    const plan = await prisma.supplyPlan.create({
      data: {
        companyId: company.id, storeId: store.id, uzumAccountId: store.uzumAccountId,
        createdById: user.id, clientRequestId: input.clientRequestId,
        from: input.from, to: input.to, items: JSON.stringify(items), status: 'waiting', nextCheckAt: new Date(),
      },
      include: { store: { select: { title: true } } },
    });
    await teamAudit(req, user.id, 'supply.plan.created', 'supplyPlan', plan.id, { companyId: company.id, storeId: store.id });
    res.status(201).json(supplyPlanRow(plan));
  } catch (error) {
    if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'P2002') throw error;
    const plan = await prisma.supplyPlan.findUnique({ where: lookup, include: { store: { select: { title: true } } } });
    if (!plan || !sameRequest(plan, input)) throw AppError.conflict('Bu so‘rov raqami boshqa ta’minlash rejasi uchun ishlatilgan');
    res.json(supplyPlanRow(plan));
  }
}));

router.patch('/:id', requireRole('owner', 'manager'), ah(async (req, res) => {
  const { company, user } = companyCtx(req);
  const input = supplyPlanControlSchema.parse(req.body ?? {});
  const id = String(req.params.id);
  const plan = await prisma.supplyPlan.findFirst({ where: { id, companyId: company.id }, include: { uzumAccount: true } });
  if (!plan) throw AppError.notFound('Ta’minlash rejasi topilmadi');
  if (plan.updatedAt.toISOString() !== input.expectedUpdatedAt)
    throw AppError.conflict('Reja boshqa oynada o‘zgargan. Sahifani yangilang');
  if (['creating', 'uncertain', 'booked', 'expired'].includes(plan.status))
    throw AppError.conflict(plan.status === 'uncertain' ? 'Avval Uzumdagi ta’minlash natijasini tekshirish kerak' : 'Bu holatdagi rejani o‘zgartirib bo‘lmaydi');
  if (input.status === 'waiting' && !['paused', 'auth_required', 'failed'].includes(plan.status))
    throw AppError.conflict('Reja allaqachon tekshiruvda');
  if (input.status === 'waiting' && (!plan.uzumAccount.portalTokensEnc || plan.uzumAccount.portalLastError || plan.uzumAccount.status !== 'active'))
    throw AppError.badRequest('Avval seller kabinetiga qayta ulaning');
  if (input.status === 'waiting' && plan.to < toBusinessDate(new Date()))
    throw AppError.badRequest('Sana oralig‘i tugagan. Yangi reja yarating');
  const changed = await prisma.supplyPlan.updateMany({
    where: { id, companyId: company.id, updatedAt: new Date(input.expectedUpdatedAt), status: plan.status },
    data: {
      status: input.status, nextCheckAt: input.status === 'waiting' ? new Date() : null,
      lastError: input.status === 'waiting' ? null : plan.lastError,
      failureStreak: 0, leaseId: null, leaseUntil: null,
    },
  });
  if (changed.count !== 1) throw AppError.conflict('Reja boshqa jarayonda o‘zgargan. Sahifani yangilang');
  await teamAudit(req, user.id, `supply.plan.${input.status}`, 'supplyPlan', id, { companyId: company.id });
  const updated = await prisma.supplyPlan.findUniqueOrThrow({ where: { id }, include: { store: { select: { title: true } } } });
  res.json(supplyPlanRow(updated));
}));

export default router;
