import { prisma } from '@savdoiq/db';
import type { ClaimApplication } from '@savdoiq/shared';
import { AppError } from '../lib/errors.js';
import { eligibleLoss } from './disposals.js';

// This namespace is private to claim routes. Store the item snapshot, never
// another copy of the seller's bank and identity details.
const prefix = 'claim:application:';
export const applicationKey = (number: number) => prefix + number;

export async function applications(companyId: string) {
  const rows = await prisma.companySetting.findMany({
    where: { companyId, key: { startsWith: prefix } }, select: { value: true },
  });
  return rows.map(r => JSON.parse(r.value) as ClaimApplication).sort((a, b) => b.number - a.number);
}

export async function loadApplication(companyId: string, number: number) {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_key: { companyId, key: applicationKey(number) } },
  });
  if (!row) throw AppError.notFound('Ariza topilmadi');
  return { row, app: JSON.parse(row.value) as ClaimApplication };
}

const stale = () => AppError.badRequest('Ariza yoki yo‘qotishlar o‘zgardi. Ro‘yxatni yangilang.');

type Change = { revision: number; ticket: string; close: boolean; paid: { id: string; qty: number }[] };

export async function changeApplication(companyId: string, number: number, change: Change | 'send' | 'delete') {
  const { app, row } = await loadApplication(companyId, number);
  const guard = { id: row.id, companyId, value: row.value };
  if (change === 'delete') {
    if (app.status !== 'draft') throw AppError.badRequest('Faqat qoralamani o‘chirish mumkin');
    if (!(await prisma.companySetting.deleteMany({ where: guard })).count) throw stale();
    return app;
  }
  if (change === 'send') {
    if (app.status !== 'draft') throw stale();
    app.status = 'open';
  } else {
    if (app.revision !== change.revision || app.status === 'closed') throw stale();
    app.ticket = change.ticket;
    if (change.close && app.status !== 'open') throw stale();
    if (change.close) app.status = 'closed';
    const paid = new Map(change.paid.map(p => [p.id, p.qty]));
    if (paid.size !== change.paid.length || paid.size !== app.items.length) throw stale();
    for (const item of app.items) {
      const qty = paid.get(item.id);
      if (qty == null || qty > item.qty || (qty && app.status === 'draft')) {
        throw AppError.badRequest('To‘langan dona soni noto‘g‘ri');
      }
      item.paidQty = qty;
    }
  }
  app.revision++;
  await prisma.$transaction(async tx => {
    const updated = await tx.companySetting.updateMany({ where: guard, data: { value: JSON.stringify(app) } });
    if (!updated.count) throw stale();
    if (app.status === 'draft') return;
    // Match every loss by store, status, quantity and price before changing
    // anything. A second draft for the same loss cannot be submitted twice.
    const previous = JSON.parse(row.value) as ClaimApplication;
    const now = new Date();
    for (const [index, item] of app.items.entries()) {
      const prior = previous.items[index];
      if (change !== 'send' && prior.paidQty === item.paidQty && !change.close) continue;
      const settled = item.paidQty === item.qty || app.status === 'closed';
      const result = await tx.lossRecord.updateMany({
        where: { id: item.id, storeId: item.storeId, store: { companyId }, ...eligibleLoss,
          qty: item.qty, amount: item.unitPrice * item.qty, compensated: prior.paidQty * item.unitPrice,
          status: change === 'send' ? 'open' : prior.paidQty === item.qty ? 'compensated' : 'claimed' },
        data: { status: settled ? (item.paidQty ? 'compensated' : 'rejected') : 'claimed',
          compensated: item.paidQty * item.unitPrice, ...(change === 'send' ? { claimSentAt: now } : {}) },
      });
      if (result.count !== 1) throw stale();
    }
  }, { timeout: 15000 });
  return app;
}
