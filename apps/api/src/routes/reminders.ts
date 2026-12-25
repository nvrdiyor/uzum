import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@savdoiq/db';
import type { Paginated, ReminderRow } from '@savdoiq/shared';
import { ctx, requireAuth } from '../lib/auth.js';
import { ah, AppError } from '../lib/errors.js';
import { isDemoAccount } from './auth.js';

const router = Router();
const pageSize = 25;
const fields = { id: true, body: true, dueAt: true, notifiedAt: true } as const;
const inputSchema = z.object({
  body: z.string().trim().min(1).max(500),
  dueAt: z.string().datetime({ offset: true }).transform((value) => new Date(value)),
});

function parseReminder(value: unknown) {
  const input = inputSchema.parse(value);
  if (!Number.isFinite(input.dueAt.getTime()) || input.dueAt.getTime() <= Date.now()) {
    throw new AppError(400, 'past_reminder', 'Eslatma uchun kelajakdagi vaqtni belgilang');
  }
  return { ...input, nextAttemptAt: input.dueAt };
}

function toRow(row: { id: string; body: string; dueAt: Date; notifiedAt: Date | null }): ReminderRow {
  return { ...row, dueAt: row.dueAt.toISOString(), notifiedAt: row.notifiedAt?.toISOString() ?? null };
}

router.use(requireAuth, (req, _res, next) => {
  if (isDemoAccount(ctx(req).user.telegramId)) {
    return next(new AppError(403, 'demo_reminders', 'Eslatmalar uchun shaxsiy hisobingizga kiring'));
  }
  next();
});

router.get('/', ah(async (req, res) => {
  const where = { userId: ctx(req).user.id };
  const total = await prisma.reminder.count({ where });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(req.query.page) || 1)));
  const rows = await prisma.reminder.findMany({
    where,
    select: fields,
    orderBy: [{ notifiedAt: { sort: 'desc', nulls: 'first' } }, { dueAt: 'asc' }, { id: 'asc' }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  res.json({ items: rows.map(toRow), total, page, pageSize, pages } satisfies Paginated<ReminderRow>);
}));

router.post('/', ah(async (req, res) => {
  const data = { ...parseReminder(req.body), userId: ctx(req).user.id };
  const row = await prisma.reminder.create({ data, select: fields });
  res.status(201).json(toRow(row));
}));

router.patch('/:id', ah(async (req, res) => {
  const data = parseReminder(req.body);
  const where = { id: String(req.params.id), userId: ctx(req).user.id };
  const updated = await prisma.reminder.updateMany({ where: { ...where, notifiedAt: null }, data });
  if (updated.count === 0) {
    if (!(await prisma.reminder.findFirst({ where, select: { id: true } }))) {
      throw AppError.notFound('Eslatma topilmadi');
    }
    throw AppError.conflict('Eslatma vaqti kelgan');
  }
  res.status(204).end();
}));

router.delete('/:id', ah(async (req, res) => {
  const removed = await prisma.reminder.deleteMany({ where: { id: String(req.params.id), userId: ctx(req).user.id } });
  if (removed.count === 0) throw AppError.notFound('Eslatma topilmadi');
  res.status(204).end();
}));

export default router;
