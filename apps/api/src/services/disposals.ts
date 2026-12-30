import { parseSkuQuery } from '@savdoiq/shared';
import { getSkuCatalog, skuInfoMatches } from './common.js';
import type { resolveRange } from '../lib/period.js';
import { prisma } from '@savdoiq/db';

// A warehouse defect counter is not proof of marketplace damage. Keep it in
// the reconciliation report but never submit it for reimbursement.
export const eligibleLoss = { source: { notIn: ['defect', 'utilized'] } };

export function returnState(row: Record<string, unknown>) {
  const status = String(row.status ?? '').toUpperCase();
  if (row.canceledDate || status.includes('CANCEL')) return 'canceled';
  if (status === 'UTILIZED') return 'utilized';
  return row.completedDate || status === 'COMPLETED' ? 'completed' : 'pending';
}

// The immutable invoice line already exists in ReturnRecord. Do not create
// a second stock movement or a claimable LossRecord during every sync.
export async function disposalRows(storeIds: string[]) {
  const records = await prisma.returnRecord.findMany({
    where: { storeId: { in: storeIds }, status: 'utilized', qty: { gt: 0 } },
    orderBy: { returnedAt: 'desc' },
  });
  return records.map(r => ({
    id: 'return:' + r.id, skuId: r.skuId, storeId: r.storeId, type: 'damaged', scheme: 'FBO',
    source: 'utilized', status: 'utilized', qty: r.qty, amount: 0, compensated: 0, happenedAt: r.returnedAt,
    note: r.orderCode ? '№ ' + r.orderCode : null, details: null,
  }));
}

/**
 * Yo'qotish yozuvlarini olish uchun umumiy filtr.
 *
 * Hal bo'lmagan yozuv (ochiq yoki da'vo yuborilgan) DAVRDAN QAT'I NAZAR
 * ko'rinadi: yo'qolgan tovar — hozirgi muammo, o'tgan oyning hisoboti emas.
 * Davr faqat yopilgan (qoplangan / rad etilgan) yozuvlarni saralaydi.
 */
export function lossWhere(
  storeIds: string[],
  from: Date,
  toExclusive: Date,
  q: Record<string, string | undefined>,
) {
  const scheme = q.scheme === 'FBO' || q.scheme === 'FBS' ? q.scheme : undefined;
  const status =
    q.status && q.status !== 'all' && ['open', 'claimed', 'compensated', 'rejected'].includes(q.status) ? q.status : undefined;
  return {
    storeId: { in: storeIds },
    OR: [{ happenedAt: { gte: from, lt: toExclusive } }, { status: { in: ['open', 'claimed'] } }],
    ...(scheme ? { scheme } : {}),
    ...(status ? { status } : {}),
  };
}


export async function loadLosses(storeIds: string[], range: ReturnType<typeof resolveRange>,
  q: Record<string, string | undefined>) {
  const [losses, disposed, catalog] = await Promise.all([
    prisma.lossRecord.findMany({ where: lossWhere(storeIds, range.from, range.toExclusive, q) }),
    q.scheme === 'FBS' || q.comp === '1' ? [] : disposalRows(storeIds),
    getSkuCatalog(storeIds, true),
  ]);
  const query = parseSkuQuery(range.search);
  const matches = (l: { skuId: string | null }) => {
    const info = l.skuId ? catalog.get(l.skuId) : undefined;
    return !query || (!!info && skuInfoMatches(info, query));
  };
  const utilized = disposed.filter(matches);
  const records = [...losses.filter(matches), ...utilized]
    .map(r => r.source === 'defect' && r.status === 'open' ? { ...r, amount: 0, status: 'defective' } : r)
    .filter(r => (!q.status || q.status === 'all' || q.status === r.status) && (q.comp !== '1' || r.status !== 'defective'))
    .sort((a,b) => (range.order === 'asc' ? 1 : -1) * (a.happenedAt.getTime() - b.happenedAt.getTime()));
  return { records, catalog, utilizedQty: utilized.reduce((sum, r) => sum + r.qty, 0) };
}
