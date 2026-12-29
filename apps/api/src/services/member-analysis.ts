import { prisma } from '@savdoiq/db';
import { toBusinessDate, addDays, toISODate, parseISODate } from '@savdoiq/shared';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s =>
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s);
const text = z.string().trim().min(1).max(250);
const integer = z.number().int().min(0).max(999999999999);
const observation = z.object({
  date: iso.refine(s => s <= toBusinessDate(new Date())),
  id: text, product: text, category: text, price: integer.positive(), sales: integer.nullable(),
  keyword: z.string().trim().max(250), position: integer.positive().nullable(),
}).strict().refine(row => !!row.keyword === (row.position != null));
const history = z.array(observation).max(15000);
const marketInput = z.object({ rows: history.min(1) }).strict();
const cashRows = z.array(z.object({
  date: iso, value: z.string().regex(/^[1-9]\d{0,12}$/),
}).strict()).max(100);
const cashInput = z.object({ version: z.number().int().nonnegative(), rows: cashRows }).strict();

export async function memberMarket(membershipId: string) {
  const data = await prisma.memberAnalysis.findUnique({
    where: { membershipId }, select: { marketHistory: true, marketVersion: true },
  });
  return { rows: history.parse(JSON.parse(data?.marketHistory ?? '[]')), version: data?.marketVersion ?? 0 };
}

async function ensureMemberData(membershipId: string) {
  await prisma.memberAnalysis.upsert({
    where: { membershipId }, create: { membershipId }, update: {}, select: { membershipId: true },
  });
}

// Each upload only adds new observations. A duplicate can never inflate category sales.
export async function appendMarket(membershipId: string, input: unknown) {
  const { rows } = marketInput.parse(input);
  await ensureMemberData(membershipId);
  const current = await memberMarket(membershipId);
  const byKey = new Map(current.rows.map(row => [row.date + ':' + row.id, row]));
  for (const row of rows) {
    const key = row.date + ':' + row.id;
    const existing = byKey.get(key);
    if (existing && JSON.stringify(existing) !== JSON.stringify(row)) {
      throw AppError.conflict('Bir sana va tovar uchun boshqa qiymat saqlangan');
    }
    byKey.set(key, row);
  }
  const merged = [...byKey.values()];
  const json = JSON.stringify(merged);
  if (merged.length > 15000 || Buffer.byteLength(json) > 2000000) throw AppError.badRequest('Tarix hajmi oshib ketdi');
  const changed = await prisma.memberAnalysis.updateMany({
    where: { membershipId, marketVersion: current.version },
    data: { marketHistory: json, marketVersion: { increment: 1 } },
  });
  if (!changed.count) throw AppError.conflict();
  return { rows: merged, version: current.version + 1 };
}

export async function memberCash(membershipId: string) {
  const data = await prisma.memberAnalysis.findUnique({
    where: { membershipId }, select: { cashExtras: true, cashVersion: true },
  });
  const today = toBusinessDate(new Date());
  const rows = cashRows.parse(JSON.parse(data?.cashExtras ?? '[]')).filter(row => row.date >= today);
  return { rows, version: data?.cashVersion ?? 0 };
}

export async function saveMemberCash(membershipId: string, input: unknown) {
  const { rows, version } = cashInput.parse(input);
  const start = toBusinessDate(new Date());
  const end = toISODate(addDays(parseISODate(start), 29));
  if (rows.some(r => r.date < start || r.date > end)) throw AppError.badRequest();
  await ensureMemberData(membershipId);
  const changed = await prisma.memberAnalysis.updateMany({
    where: { membershipId, cashVersion: version },
    data: { cashExtras: JSON.stringify(rows), cashVersion: { increment: 1 } },
  });
  if (!changed.count) throw AppError.conflict();
  return { version: version + 1, rows };
}
