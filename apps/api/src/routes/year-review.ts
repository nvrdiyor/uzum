/**
 * Yil yakunlari — /api/v1/dashboard/year (2026-12-20)
 *
 *  GET /?year=2026&storeId=... → YearReviewResponse
 *
 * Raqamlar Boshqaruv paneli bilan BIR XIL manbadan:
 *  • jami — `collectTotals` (analytics.ts): buyurtmalar Uzum usulida, o'z
 *    xaridi buyurtmaga kiradi, tushum va foydaga kirmaydi;
 *  • sof foyda — pozitsiya foydasidan davr xarajatlari ayiriladi
 *    (`getPeriodCosts`, panel va Moliya bilan bir xil);
 *  • oylar, eng yaxshi kun, ketma-ketlik — `getDailySeries` (panel grafigi)
 *    va shared `summarizeYearDays`;
 *  • soatlar va shaharlar — Sotuv tahlili qoidasi (sales.ts): har xariddagi
 *    TIRIK mahsulotlar soni.
 *
 * Tarif tarixi chegarasi (`historyDays`) yil boshini kesishi mumkin — shunda
 * `clamped: true`, sahifa "ma'lumot X sanadan" deb yozadi.
 */
import { Router } from 'express';
import { prisma } from '@savdoiq/db';
import {
  addDays,
  asMemberView,
  businessDayStart,
  countProductOrders,
  defaultReviewYear,
  getPlan,
  pct,
  productKey,
  round,
  safeDiv,
  summarizeYearDays,
  toBusinessDate,
  viewSeesMoney,
  BUSINESS_TZ_OFFSET_MS,
  type YearReviewCity,
  type YearReviewProduct,
  type YearReviewResponse,
} from '@savdoiq/shared';
import { ah } from '../lib/errors.js';
import { companyCtx, requireAuth, requireCompany, requireFeature } from '../lib/auth.js';
import { getDailySeries, getSkuCatalog, getStoreIds, getStoreTitles } from '../services/common.js';
import { getPeriodCosts } from '../services/pnl.js';
import { collectTotals } from './analytics.js';

const router = Router();
router.use(requireAuth, requireCompany);

const UNKNOWN_CITY = '—';

/** Sotuv tahlili (sales.ts isEffective) bilan bir xil: bekor qilinmagan va qaytarilmagan */
const isLive = (it: { status: string; returnedAt: Date | null }): boolean =>
  it.status !== 'canceled' && it.status !== 'returned' && !it.returnedAt;

/**
 * Yil hisobi og'ir (butun yilning buyurtmalari) va kun davomida deyarli
 * o'zgarmaydi — 10 daqiqa xotirada. Dekabrda panel banneri hammani bir
 * vaqtda shu sahifaga chaqiradi: har ochilishda yilni qayta o'qish bazani
 * bekorga band qilardi. Kalitda do'konlar, tarif chegarasi va pul ko'rinishi
 * bor — pulsiz shablon egasining javobini olmaydi. Nusxa (structuredClone)
 * qaytariladi: javobni keyin kimdir o'zgartirsa, kesh buzilmasin.
 */
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 300;
const cache = new Map<string, { at: number; body: YearReviewResponse }>();

function cacheGet(key: string): YearReviewResponse | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return structuredClone(hit.body);
}

function cacheSet(key: string, body: YearReviewResponse): void {
  if (cache.size >= CACHE_MAX) {
    const now = Date.now();
    for (const [k, v] of cache) if (now - v.at > CACHE_TTL_MS) cache.delete(k);
    // Hammasi yangi bo'lsa — eng eskisi (Map qo'shilish tartibini saqlaydi)
    if (cache.size >= CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
  }
  cache.set(key, { at: Date.now(), body: structuredClone(body) });
}

/** Shahar nomi: bo'sh joylar tekislanadi, katta-kichik harf farqi bitta shahar bo'lib sanaladi */
function cityKey(raw: string | null): string {
  const s = (raw ?? '').replace(/\s+/g, ' ').trim();
  return s || UNKNOWN_CITY;
}

/**
 * Soatlar va shaharlar — bitta o'tishda. Xariddagi tirik mahsulotlar soni
 * (Uzum usuli) soat va shahar bo'yicha qo'shiladi, butunlay bekor bo'lgan
 * yoki qaytgan xarid hech qayerda sanalmaydi.
 */
async function hoursAndCities(
  storeIds: string[],
  from: Date,
  toExclusive: Date,
): Promise<{ hours: number[]; cities: YearReviewCity[]; citiesCount: number }> {
  const hours = Array.from({ length: 24 }, () => 0);
  const byCity = new Map<string, { name: string; orders: number }>();
  if (storeIds.length > 0) {
    const orders = await prisma.order.findMany({
      where: { storeId: { in: storeIds }, orderedAt: { gte: from, lt: toExclusive } },
      select: {
        orderedAt: true,
        buyerCity: true,
        status: true,
        items: {
          select: {
            id: true,
            skuCode: true,
            sku: { select: { productId: true } },
            status: true,
            returnedAt: true,
          },
        },
      },
    });
    for (const o of orders) {
      const n = countProductOrders(
        o.items.map((it) => ({
          key: productKey(it),
          live: isLive(it),
          returned: it.status === 'returned' || Boolean(it.returnedAt),
        })),
        o.status,
      ).live;
      if (n === 0) continue;
      const hour = new Date(o.orderedAt.getTime() + BUSINESS_TZ_OFFSET_MS).getUTCHours();
      hours[hour] = (hours[hour] ?? 0) + n;
      const name = cityKey(o.buyerCity);
      const key = name.toLocaleLowerCase('uz');
      const c = byCity.get(key) ?? { name, orders: 0 };
      c.orders += n;
      byCity.set(key, c);
    }
  }
  const known = [...byCity.values()].filter((c) => c.name !== UNKNOWN_CITY);
  known.sort((a, b) => b.orders - a.orders || a.name.localeCompare(b.name));
  return { hours, cities: known.slice(0, 5), citiesCount: known.length };
}

router.get(
  '/',
  requireFeature('sales_analytics'),
  ah(async (req, res) => {
    const { company, plan, membership } = companyCtx(req);
    const q = req.query as Record<string, string | undefined>;
    const today = toBusinessDate(new Date());
    const currentYear = Number(today.slice(0, 4));
    const asked = Number(q.year);
    // Faqat o'tgan va joriy yil — kelajak yili bo'sh sahifa bo'lardi
    const year =
      Number.isInteger(asked) && asked >= 2000 && asked <= currentYear ? asked : defaultReviewYear(today);
    const storeId = q.storeId && q.storeId !== 'all' ? q.storeId : undefined;
    const storeIds = await getStoreIds(company.id, storeId);

    // Davr: yil boshi (tarif tarixi chegarasi bilan) → bugun yoki 31-dekabr
    let fromIso = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    const toIso = yearEnd < today ? yearEnd : today;
    const earliest = toBusinessDate(addDays(new Date(), -getPlan(plan).limits.historyDays));
    let clamped = false;
    if (fromIso < earliest) {
      fromIso = earliest;
      clamped = true;
    }
    if (fromIso > toIso) fromIso = toIso;
    const from = businessDayStart(fromIso);
    const toExclusive = addDays(businessDayStart(toIso), 1);

    const seesMoney = !membership || membership.role === 'owner' || viewSeesMoney(asMemberView(membership.view));

    const cacheKey = [company.id, [...storeIds].sort().join(','), year, today, fromIso, seesMoney ? 'm' : '-'].join('|');
    const cached = cacheGet(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const [totals, days, costs, catalog, titles, geo] = await Promise.all([
      collectTotals(storeIds, from, toExclusive),
      getDailySeries(storeIds, { from: fromIso, to: toIso }),
      seesMoney ? getPeriodCosts(company.id, storeIds, from, toExclusive, storeId) : Promise.resolve(null),
      getSkuCatalog(storeIds, true),
      getStoreTitles(company.id),
      hoursAndCities(storeIds, from, toExclusive),
    ]);

    const summary = summarizeYearDays(
      days.map((d) => ({ date: d.date, orders: d.orders, revenue: d.revenue })),
      year,
    );

    // Yil yulduzlari — mahsulot bo'yicha (variantlari birga), tushum bo'yicha
    const byProduct = new Map<string, { info: { title: string; imageUrl: string | null }; units: number; revenue: number; topSku: { code: string; revenue: number } | null }>();
    for (const [skuId, agg] of totals.bySku) {
      if (agg.revenue <= 0 && agg.units <= 0) continue;
      const info = catalog.get(skuId);
      if (!info) continue;
      const key = info.productId;
      const row =
        byProduct.get(key) ??
        { info: { title: info.productTitle || info.title, imageUrl: info.imageUrl }, units: 0, revenue: 0, topSku: null };
      row.units += agg.units;
      row.revenue += agg.revenue;
      if (!row.info.imageUrl && info.imageUrl) row.info.imageUrl = info.imageUrl;
      if (!row.topSku || agg.revenue > row.topSku.revenue) row.topSku = { code: info.sku, revenue: agg.revenue };
      byProduct.set(key, row);
    }
    const topProducts: YearReviewProduct[] = [...byProduct.entries()]
      .sort((a, b) => b[1].revenue - a[1].revenue || b[1].units - a[1].units)
      .slice(0, 5)
      .map(([productId, r]) => ({
        productId,
        title: r.info.title,
        imageUrl: r.info.imageUrl,
        sku: r.topSku?.code ?? null,
        units: r.units,
        revenue: round(r.revenue),
        share: pct(r.revenue, totals.revenue),
      }));

    const netProfit = costs ? round(totals.netProfit - costs.total) : null;
    const buyoutBase = totals.ordersDelivered + totals.ordersReturned + totals.ordersCanceled;

    const stores = storeIds.map((id) => titles.get(id)).filter((t): t is string => Boolean(t));

    const body: YearReviewResponse = {
      year,
      from: fromIso,
      to: toIso,
      clamped,
      dataFrom: summary.dataFrom,
      stores,
      totals: {
        orders: totals.ordersActive,
        checks: totals.checks,
        units: totals.units,
        revenue: round(totals.revenue),
        netProfit,
        margin: netProfit === null ? null : pct(netProfit, totals.revenue),
        avgCheck: round(safeDiv(totals.revenue, totals.checks)),
        returnsRate: pct(totals.returnsUnits, totals.handedUnits + totals.returnsUnits),
        buyoutRate: pct(totals.ordersDelivered, buyoutBase),
        canceled: totals.ordersCanceled,
        selfOrders: totals.ordersSelf,
      },
      months: summary.months.map((m) => ({ ...m, revenue: round(m.revenue) })),
      bestMonth: summary.bestMonth ? { ...summary.bestMonth, revenue: round(summary.bestMonth.revenue) } : null,
      bestDay: summary.bestDay ? { ...summary.bestDay, revenue: round(summary.bestDay.revenue) } : null,
      weekdays: summary.weekdays,
      hours: geo.hours,
      cities: geo.cities,
      citiesCount: geo.citiesCount,
      topProducts,
      activeDays: summary.activeDays,
      longestStreak: summary.longestStreak,
      growth: summary.growth,
    };
    cacheSet(cacheKey, body);
    res.json(body);
  }),
);

export default router;
