/**
 * Jonli sotuv — /api/v1/dashboard/live (2026-12-20)
 *
 *  GET /?storeId=... → LiveSalesResponse
 *
 * Bugun shu daqiqagacha bo'lgan sotuv kechaning va o'tgan haftaning AYNAN shu
 * vaqtigacha bo'lgan sotuvi bilan solishtiriladi (kun yarmida "kechagidan
 * kam" degan yolg'on solishtirish bo'lmasin), oxirgi xaridlar tasmasi va
 * rekord kun.
 *
 * Qoida panel bilan bir xil: buyurtmalar Uzum usulida (xarid × mahsulot,
 * faqat tirik), o'z xaridi buyurtmaga kiradi, tushumga kirmaydi; kunlar
 * Toshkent savdo kuni. Rekord — getDailySeries (panel grafigi) bo'yicha,
 * tarif tarixi ichida, 10 daqiqa xotirada saqlanadi: karta har daqiqada
 * so'raladi, yillik seriya esa har safar qayta yig'ilmasin.
 */
import { Router } from 'express';
import { prisma } from '@savdoiq/db';
import {
  addDays,
  businessDayStart,
  countProductOrders,
  getPlan,
  productKey,
  round,
  toBusinessDate,
  BUSINESS_TZ_OFFSET_MS,
  type LiveSaleRow,
  type LiveSalesRecord,
  type LiveSalesResponse,
  type LiveSalesWindow,
} from '@savdoiq/shared';
import { ah } from '../lib/errors.js';
import { companyCtx, requireAuth, requireCompany, requireFeature } from '../lib/auth.js';
import { getDailySeries, getSkuCatalog, getStoreIds, getStoreTitles } from '../services/common.js';

const router = Router();
router.use(requireAuth, requireCompany);

const RECENT_LIMIT = 8;
const RECORD_TTL_MS = 10 * 60_000;
/** Rekord qidiriladigan eng uzun tarix — tarif ruxsat bergan bo'lsa ham bir yildan ko'p emas */
const RECORD_MAX_DAYS = 365;

const recordCache = new Map<string, { at: number; value: LiveSalesRecord | null }>();

const isLive = (it: { status: string; returnedAt: Date | null }): boolean =>
  it.status !== 'canceled' && it.status !== 'returned' && !it.returnedAt;

interface LiveItem {
  id: string;
  skuId: string | null;
  skuCode: string | null;
  title: string | null;
  qty: number;
  revenue: number;
  status: string;
  returnedAt: Date | null;
  sku: { productId: string } | null;
}

interface LiveOrder {
  id: string;
  uzumOrderId: string | null;
  storeId: string;
  status: string;
  orderedAt: Date;
  selfPurchase: boolean;
  totalAmount: number;
  items: LiveItem[];
}

const orderSelect = {
  id: true,
  uzumOrderId: true,
  storeId: true,
  status: true,
  orderedAt: true,
  selfPurchase: true,
  totalAmount: true,
  items: {
    select: {
      id: true,
      skuId: true,
      skuCode: true,
      title: true,
      qty: true,
      revenue: true,
      status: true,
      returnedAt: true,
      sku: { select: { productId: true } },
    },
  },
} as const;

/** Xariddagi tirik mahsulotlar soni (Uzum usuli) */
function liveCount(o: LiveOrder): number {
  return countProductOrders(
    o.items.map((it) => ({
      key: productKey(it),
      live: isLive(it),
      returned: it.status === 'returned' || Boolean(it.returnedAt),
    })),
    o.status,
  ).live;
}

/** Xariddagi tirik pozitsiyalar tushumi; o'z xaridi tushumga kirmaydi */
function liveRevenue(o: LiveOrder): number {
  if (o.selfPurchase) return 0;
  let sum = 0;
  for (const it of o.items) if (isLive(it)) sum += it.revenue;
  return sum;
}

function windowOf(orders: LiveOrder[], from: number, to: number): LiveSalesWindow {
  let count = 0;
  let revenue = 0;
  for (const o of orders) {
    const t = o.orderedAt.getTime();
    if (t < from || t >= to) continue;
    count += liveCount(o);
    revenue += liveRevenue(o);
  }
  return { orders: count, revenue: round(revenue) };
}

function hourlyOf(orders: LiveOrder[], from: number, to: number): number[] {
  const out = Array.from({ length: 24 }, () => 0);
  for (const o of orders) {
    const t = o.orderedAt.getTime();
    if (t < from || t >= to) continue;
    const hour = new Date(t + BUSINESS_TZ_OFFSET_MS).getUTCHours();
    out[hour] = (out[hour] ?? 0) + liveCount(o);
  }
  return out;
}

async function bestDay(
  cacheKey: string,
  storeIds: string[],
  historyDays: number,
  yesterdayIso: string,
): Promise<LiveSalesRecord | null> {
  const hit = recordCache.get(cacheKey);
  if (hit && Date.now() - hit.at < RECORD_TTL_MS) return hit.value;

  const days = Math.min(historyDays, RECORD_MAX_DAYS);
  const fromIso = toBusinessDate(addDays(new Date(), -days));
  let value: LiveSalesRecord | null = null;
  if (storeIds.length > 0 && fromIso <= yesterdayIso) {
    const series = await getDailySeries(storeIds, { from: fromIso, to: yesterdayIso });
    for (const d of series) {
      if (d.orders > 0 && (!value || d.orders > value.orders)) value = { date: d.date, orders: d.orders };
    }
  }
  recordCache.set(cacheKey, { at: Date.now(), value });
  // Xotira cheksiz o'smasin: eskirgan yozuvlar tozalanadi
  if (recordCache.size > 500) {
    for (const [k, v] of recordCache) if (Date.now() - v.at >= RECORD_TTL_MS) recordCache.delete(k);
  }
  return value;
}

router.get(
  '/',
  // Bugungi vazifalar bilan bir xil: muddati tugagan obunada namuna (sayt PlanGate)
  requireFeature('dashboard_realtime'),
  ah(async (req, res) => {
    const { company, plan } = companyCtx(req);
    const q = req.query as Record<string, string | undefined>;
    const storeId = q.storeId && q.storeId !== 'all' ? q.storeId : undefined;
    const storeIds = await getStoreIds(company.id, storeId);

    const now = new Date();
    const todayIso = toBusinessDate(now);
    const todayStart = businessDayStart(todayIso).getTime();
    const elapsed = now.getTime() - todayStart;
    const DAY = 86_400_000;
    const yesterdayStart = todayStart - DAY;
    const weekAgoStart = todayStart - 7 * DAY;

    const [windowOrders, recentOrders, catalog, titles, record, lastSync] = await Promise.all([
      storeIds.length
        ? prisma.order.findMany({
            where: { storeId: { in: storeIds }, orderedAt: { gte: new Date(weekAgoStart), lte: now } },
            select: orderSelect,
          })
        : Promise.resolve([] as LiveOrder[]),
      storeIds.length
        ? prisma.order.findMany({
            where: { storeId: { in: storeIds }, orderedAt: { lte: now } },
            orderBy: { orderedAt: 'desc' },
            take: RECENT_LIMIT,
            select: orderSelect,
          })
        : Promise.resolve([] as LiveOrder[]),
      getSkuCatalog(storeIds, true),
      getStoreTitles(company.id),
      bestDay(
        `${company.id}|${storeId ?? 'all'}|${todayIso}`,
        storeIds,
        getPlan(plan).limits.historyDays,
        toBusinessDate(new Date(yesterdayStart)),
      ),
      prisma.syncJob.findFirst({
        where: { companyId: company.id, status: 'done' },
        orderBy: { finishedAt: 'desc' },
        select: { finishedAt: true },
      }),
    ]);

    const nowMs = now.getTime() + 1;
    const today = windowOf(windowOrders, todayStart, nowMs);
    let todayUnits = 0;
    for (const o of windowOrders) {
      if (o.orderedAt.getTime() < todayStart || o.selfPurchase) continue;
      for (const it of o.items) if (isLive(it)) todayUnits += it.qty;
    }

    const recent: LiveSaleRow[] = recentOrders.map((o) => {
      const live = o.items.filter(isLive);
      const status: LiveSaleRow['status'] =
        live.length > 0 || o.items.length === 0
          ? o.status === 'canceled'
            ? 'canceled'
            : 'live'
          : o.items.some((it) => it.status === 'returned' || it.returnedAt)
            ? 'returned'
            : 'canceled';
      const shown = live[0] ?? o.items[0];
      const info = shown?.skuId ? catalog.get(shown.skuId) : undefined;
      const products = new Set(o.items.map((it) => productKey(it)));
      const amountLive = live.reduce((s, it) => s + it.revenue, 0);
      const amountAll = o.items.reduce((s, it) => s + it.revenue, 0);
      const units = (live.length > 0 ? live : o.items).reduce((s, it) => s + it.qty, 0);
      return {
        id: o.id,
        uzumOrderId: o.uzumOrderId,
        orderedAt: o.orderedAt.toISOString(),
        status,
        selfPurchase: o.selfPurchase,
        amount: round(status === 'live' ? amountLive : amountAll || o.totalAmount),
        units,
        storeTitle: titles.get(o.storeId) ?? '',
        title: info?.title || shown?.title || shown?.skuCode || '—',
        sku: info?.sku ?? shown?.skuCode ?? null,
        imageUrl: info?.imageUrl ?? null,
        more: Math.max(0, products.size - 1),
      };
    });

    res.json({
      today: { ...today, units: todayUnits },
      yesterdaySameTime: windowOf(windowOrders, yesterdayStart, yesterdayStart + elapsed + 1),
      lastWeekSameTime: windowOf(windowOrders, weekAgoStart, weekAgoStart + elapsed + 1),
      yesterdayTotal: windowOf(windowOrders, yesterdayStart, todayStart),
      hourly: hourlyOf(windowOrders, todayStart, nowMs),
      hourlyYesterday: hourlyOf(windowOrders, yesterdayStart, todayStart),
      record,
      recent,
      now: now.toISOString(),
      syncedAt: lastSync?.finishedAt ? lastSync.finishedAt.toISOString() : null,
    } satisfies LiveSalesResponse);
  }),
);

export default router;
