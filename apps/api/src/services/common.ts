/**
 * Umumiy ma'lumot yig'ish yordamchilari.
 * BU FAYLNI O'ZGARTIRMANG — barcha route modullari shunga tayanadi.
 */
import { prisma } from '@savdoiq/db';
import type { Prisma } from '@savdoiq/db';
import { realSales } from './self-purchase.js';
import {
  STOCK_THRESHOLDS,
  addDays,
  businessDayStart,
  matchesSkuQuery,
  parseSkuQuery,
  productKey,
  skuPlanSettings,
  toBusinessDate,
  type ExpenseCategory,
  type SkuPlanSettings,
  type Period,
  type ProductSearchFields,
  type SkuQuery,
  type SkuSearchFields,
} from '@savdoiq/shared';

export interface SkuInfo {
  id: string;
  sku: string;
  title: string;
  imageUrl: string | null;
  price: number;
  purchasePrice: number;
  extraCost: number;
  volumeL: number;
  weightGr: number;
  productId: string;
  productTitle: string;
  category: string | null;
  storeId: string;
  storeTitle: string;
  archived: boolean;
  /** Katalogga qo'shilgan sana — yangi tovarni "nolikvid" deb belgilamaslik uchun */
  createdAt: Date;
  /** Uzum katalogidagi komissiya foizi (0 — Uzum bermagan) */
  commissionPct: number;
  /** Uzum hisoblagan bir dona uchun oylik saqlash to'lovi (0 — bermagan) */
  storagePerItem: number;
  /**
   * Qidiruv kalitlari (skuInfoMatches): shtrix-kod, Uzum SKU va mahsulot
   * ID'si. Katalog ular bilan birga yuklanadi — har qidiruvli marshrut
   * ularni alohida so'ramasin (2026-10-24).
   */
  barcode: string | null;
  uzumSkuId: string | null;
  uzumProductId: string | null;
  /** Sotuvchi belgilagan reja rejimi (shared sku-plan.ts): pauza, endi olinmaydi, mavsumiy */
  plan: SkuPlanSettings;
}

export interface StockInfo {
  fbo: number;
  fbs: number;
  own: number;
  reserved: number;
  inTransit: number;
  total: number;
  date: Date | null;
}

export interface SalesAgg {
  skuId: string;
  units: number;
  revenue: number;
  payout: number;
  cogs: number;
  commission: number;
  logistics: number;
  otherCost: number;
  netProfit: number;
  orders: number;
  returns: number;
  lastSaleAt: Date | null;
  /** Davrdagi birinchi sotuv — yangi tovarlarda o'rtachani to'g'ri hisoblash uchun */
  firstSaleAt: Date | null;
}

/** Kompaniyaning do'kon id'lari (storeId filtri bilan) */
export async function getStoreIds(companyId: string, storeId?: string): Promise<string[]> {
  const stores = await prisma.store.findMany({
    where: { companyId, ...(storeId ? { id: storeId } : {}) },
    select: { id: true },
  });
  return stores.map((s) => s.id);
}

export async function getStoreTitles(companyId: string): Promise<Map<string, string>> {
  const stores = await prisma.store.findMany({ where: { companyId }, select: { id: true, title: true } });
  return new Map(stores.map((s) => [s.id, s.title]));
}

/**
 * SKU katalogi (mahsulot va do'kon ma'lumotlari bilan).
 *
 * Sotuvchi SavdoIQ'da "o'chirgan" arxiv tovar (Product.hidden) `includeArchived`
 * bilan ham qaytmaydi: u reytinglar, qoldiq, marja, reja va eksport
 * ro'yxatlariga aralashmaydi. Buyurtma va to'lovlar esa haqiqiy pul harakati —
 * ular katalogdan emas, o'z yozuvidan nom oladi va jami summalarda qoladi.
 */
const SKU_INFO_INCLUDE = {
  product: { select: { id: true, title: true, category: true, imageUrl: true, uzumProductId: true } },
  store: { select: { id: true, title: true } },
} as const;

export async function getSkuCatalog(storeIds: string[], includeArchived = false): Promise<Map<string, SkuInfo>> {
  if (storeIds.length === 0) return new Map();
  const skus = await prisma.sku.findMany({
    where: {
      storeId: { in: storeIds },
      NOT: { archived: true, product: { hidden: true } },
      ...(includeArchived ? {} : { archived: false }),
    },
    include: SKU_INFO_INCLUDE,
  });
  return new Map(skus.map((s) => [s.id, toSkuInfo(s)]));
}

/**
 * Davrda SOTILGAN, lekin katalogda yo'q (yashirilgan/arxivdagi) SKU'larni
 * qo'shadi. Sotuv — haqiqiy pul: "Sotuv va qoldiq", Unit-iqtisod kabi sotuv
 * jamlamalari Boshqaruv paneli va Moliyadagi tushum bilan teng chiqishi kerak
 * (20.10.2026: yashirilgan tovarning 28 000 so'mlik sotuvi tushib qolardi).
 */
export async function withSoldSkus(
  catalog: Map<string, SkuInfo>,
  soldSkuIds: Iterable<string>,
  storeIds: string[],
): Promise<Map<string, SkuInfo>> {
  const missing = [...new Set(soldSkuIds)].filter((id) => !catalog.has(id));
  if (missing.length === 0) return catalog;
  const extra = await prisma.sku.findMany({
    where: { id: { in: missing }, storeId: { in: storeIds } },
    include: SKU_INFO_INCLUDE,
  });
  for (const s of extra) catalog.set(s.id, toSkuInfo(s));
  return catalog;
}

function toSkuInfo(s: Prisma.SkuGetPayload<{ include: typeof SKU_INFO_INCLUDE }>): SkuInfo {
  return {
    id: s.id,
    sku: s.sku,
    title: s.title || s.product.title,
    imageUrl: s.imageUrl ?? s.product.imageUrl ?? null,
    price: s.price,
    purchasePrice: s.purchasePrice,
    extraCost: s.extraCost,
    volumeL: s.volumeL,
    weightGr: s.weightGr,
    productId: s.productId,
    productTitle: s.product.title,
    category: s.product.category,
    storeId: s.storeId,
    storeTitle: s.store.title,
    archived: s.archived,
    createdAt: s.createdAt,
    commissionPct: s.commissionPct,
    storagePerItem: s.storagePerItem,
    barcode: s.barcode,
    uzumSkuId: s.uzumSkuId,
    uzumProductId: s.product.uzumProductId,
    plan: skuPlanSettings(s),
  };
}

// ─────────────────────────── Qidiruv ───────────────────────────

/**
 * SKU qidiruv so'roviga mos keladimi — butun ilovada BITTA qoida (shared
 * search.ts): nom, SKU kodi, shtrix-kod, Uzum SKU / mahsulot ID'si va
 * uzum.uz havolasi. Ilgari har marshrut o'zicha `title`/`sku` ni
 * solishtirardi: kartochkadagi "ID: 701009" hech qayerda topilmasdi,
 * "SKU holati" esa bazadagi `contains` bilan PostgreSQL'da registrga sezgir
 * edi (2026-10-24).
 *
 * `query` — xom matn yoki bir marta tahlil qilingan so'rov (parseSkuQuery);
 * bo'sh bo'lsa — hammasi mos (filtr yo'q).
 */
export function skuMatches(
  sku: SkuSearchFields | null,
  product: ProductSearchFields | null,
  query: SkuQuery | string | null | undefined,
): boolean {
  const q = typeof query === 'string' || query === null || query === undefined ? parseSkuQuery(query) : query;
  return q === null || matchesSkuQuery(q, sku, product);
}

/** Katalog yozuvi (SkuInfo) uchun: SKU va uning mahsuloti maydonlari bilan */
export function skuInfoMatches(info: SkuInfo, query: SkuQuery | string | null | undefined): boolean {
  return skuMatches(
    { id: info.id, sku: info.sku, title: info.title, barcode: info.barcode, uzumSkuId: info.uzumSkuId },
    { id: info.productId, title: info.productTitle, uzumProductId: info.uzumProductId },
    query,
  );
}

/** Har bir SKU uchun eng so'nggi qoldiq */
export async function getLatestStocks(storeIds: string[]): Promise<Map<string, StockInfo>> {
  const out = new Map<string, StockInfo>();
  if (storeIds.length === 0) return out;

  // So'nggi 3 kunlik snapshot'lardan eng yangisini olamiz
  const since = addDays(new Date(), -7);
  const rows = await prisma.stockSnapshot.findMany({
    where: { storeId: { in: storeIds }, date: { gte: since } },
    orderBy: { date: 'desc' },
  });

  for (const r of rows) {
    if (out.has(r.skuId)) continue;
    out.set(r.skuId, {
      fbo: r.fbo,
      fbs: r.fbs,
      own: r.own,
      reserved: r.reserved,
      inTransit: r.inTransit,
      total: r.fbo + r.fbs + r.own,
      date: r.date,
    });
  }

  // Snapshot topilmagan SKU'lar uchun eng oxirgi mavjud yozuv
  const known = new Set(out.keys());
  const missing = await prisma.sku.findMany({
    where: { storeId: { in: storeIds }, id: { notIn: [...known] } },
    select: { id: true },
  });
  if (missing.length) {
    const older = await prisma.stockSnapshot.findMany({
      where: { skuId: { in: missing.map((m) => m.id) } },
      orderBy: { date: 'desc' },
      take: 5000,
    });
    for (const r of older) {
      if (out.has(r.skuId)) continue;
      out.set(r.skuId, {
        fbo: r.fbo,
        fbs: r.fbs,
        own: r.own,
        reserved: r.reserved,
        inTransit: r.inTransit,
        total: r.fbo + r.fbs + r.own,
        date: r.date,
      });
    }
    for (const m of missing) {
      if (!out.has(m.id))
        out.set(m.id, { fbo: 0, fbs: 0, own: 0, reserved: 0, inTransit: 0, total: 0, date: null });
    }
  }

  return out;
}

/** Davr bo'yicha SKU kesimidagi sotuvlar */
export async function aggregateSales(
  storeIds: string[],
  from: Date,
  toExclusive: Date,
): Promise<Map<string, SalesAgg>> {
  const out = new Map<string, SalesAgg>();
  if (storeIds.length === 0) return out;

  const items = await prisma.orderItem.findMany({
    // O'z xaridlari (services/self-purchase.ts) SKU sotuviga ham, sur'atga ham kirmaydi
    where: realSales({
      orderedAt: { gte: from, lt: toExclusive },
      order: { storeId: { in: storeIds } },
    }),
    select: {
      skuId: true,
      qty: true,
      revenue: true,
      payout: true,
      purchasePrice: true,
      commission: true,
      logistics: true,
      otherCost: true,
      netProfit: true,
      status: true,
      orderId: true,
      orderedAt: true,
      returnedAt: true,
      returnedQty: true,
    },
  });

  const ordersBySku = new Map<string, Set<string>>();

  for (const it of items) {
    if (!it.skuId) continue;
    const cur =
      out.get(it.skuId) ??
      ({
        skuId: it.skuId,
        units: 0,
        revenue: 0,
        payout: 0,
        cogs: 0,
        commission: 0,
        logistics: 0,
        otherCost: 0,
        netProfit: 0,
        orders: 0,
        returns: 0,
        lastSaleAt: null,
        firstSaleAt: null,
      } satisfies SalesAgg);

    /**
     * Qaytarilgan dona Uzumda `amountReturns` da keladi va o'sha satrning
     * `amount` i 0 bo'lib qoladi — shuning uchun `qty` emas, `returnedQty`
     * sanaladi. Ilgari qaytarishlar hamma joyda 0 chiqardi.
     */
    if (it.returnedQty > 0) cur.returns += it.returnedQty;

    const returned = it.status === 'returned' || Boolean(it.returnedAt);
    if (returned) {
      if (it.returnedQty <= 0) cur.returns += it.qty;
    } else if (it.status !== 'canceled') {
      cur.units += it.qty;
      cur.revenue += it.revenue;
      cur.payout += it.payout;
      cur.cogs += it.purchasePrice * it.qty;
      cur.commission += it.commission;
      cur.logistics += it.logistics;
      cur.otherCost += it.otherCost;
      cur.netProfit += it.netProfit;
      if (!cur.lastSaleAt || it.orderedAt > cur.lastSaleAt) cur.lastSaleAt = it.orderedAt;
      if (!cur.firstSaleAt || it.orderedAt < cur.firstSaleAt) cur.firstSaleAt = it.orderedAt;
    }

    const set = ordersBySku.get(it.skuId) ?? new Set<string>();
    set.add(it.orderId);
    ordersBySku.set(it.skuId, set);

    out.set(it.skuId, cur);
  }

  for (const [skuId, set] of ordersBySku) {
    const agg = out.get(skuId);
    if (agg) agg.orders = set.size;
  }

  return out;
}

/** Yangi tovarda o'rtachani haddan tashqari oshirib yubormaslik uchun eng kichik oyna (kun) */
const MIN_AVG_WINDOW = 7;

/**
 * O'rtacha kunlik sotuv (dona) — oxirgi `days` kun bo'yicha.
 *
 * Bo'luvchi — tovar HAQIQATDA sotuvda bo'lgan kunlar soni: agar tovar 11 kun
 * oldin birinchi marta sotilgan bo'lsa, 30 ga emas, 11 ga bo'linadi. Aks holda
 * yangi tovarlarning tezligi bir necha barobar past ko'rinadi va "qoldiq 160
 * kunga yetadi" kabi noto'g'ri prognoz chiqadi. Juda yangi tovarlarda (1–2 kun)
 * teskari xato bo'lmasligi uchun eng kichik oyna — 7 kun.
 */
export async function getAvgDaily(storeIds: string[], days = 30): Promise<Map<string, number>> {
  const to = new Date();
  const from = addDays(to, -days);
  const sales = await aggregateSales(storeIds, from, to);
  const out = new Map<string, number>();
  /**
   * Oyna qisqartmasi FAQAT haqiqatan yangi tovarga tegishli: agar SKU oynadan
   * oldin ham sotilgan bo'lsa, bo'luvchi to'liq `days` bo'lishi shart.
   *
   * Aks holda siyrak sotiladigan tovarda (30 kunda 1 dona, sotuv 3 kun oldin)
   * bo'luvchi 7 kunga tushib, sur'at 4 barobar oshib ko'rinardi — "Yetadi"
   * kunlari shuncha kamayib, tovar noo'rin "Kritik" bo'lib qolardi va
   * rejalashtiruvchi ortiqcha buyurtmani tavsiya qilardi.
   */
  const skuIds = [...sales.keys()];
  const earliest = new Map<string, Date>();
  if (skuIds.length > 0) {
    const rows = await prisma.orderItem.groupBy({
      by: ['skuId'],
      _min: { orderedAt: true },
      where: { skuId: { in: skuIds }, orderedAt: { lt: from }, status: { not: 'canceled' } },
    });
    for (const r of rows) {
      if (r.skuId && r._min.orderedAt) earliest.set(r.skuId, r._min.orderedAt);
    }
  }

  for (const [skuId, agg] of sales) {
    if (agg.units <= 0) {
      out.set(skuId, 0);
      continue;
    }
    // Oynadan oldin ham sotuv bo'lgan bo'lsa — tovar yangi emas, to'liq oyna
    if (earliest.has(skuId)) {
      out.set(skuId, agg.units / days);
      continue;
    }
    const since = agg.firstSaleAt && agg.firstSaleAt > from ? agg.firstSaleAt : from;
    const onSaleDays = Math.floor((to.getTime() - since.getTime()) / 86_400_000) + 1;
    const window = Math.min(days, Math.max(MIN_AVG_WINDOW, onSaleDays));
    out.set(skuId, agg.units / window);
  }
  return out;
}

/** Oxirgi sotuv sanalari (harakatsiz tovarlarni aniqlash uchun) */
export async function getLastSaleDates(storeIds: string[]): Promise<Map<string, Date>> {
  const out = new Map<string, Date>();
  if (storeIds.length === 0) return out;
  const rows = await prisma.orderItem.findMany({
    where: { order: { storeId: { in: storeIds } }, status: { not: 'canceled' } },
    select: { skuId: true, orderedAt: true },
    orderBy: { orderedAt: 'desc' },
    take: 20_000,
  });
  for (const r of rows) {
    if (!r.skuId || out.has(r.skuId)) continue;
    out.set(r.skuId, r.orderedAt);
  }
  return out;
}

/** Davr xarajatlari (kategoriyalar bo'yicha) */
export async function getExpenses(
  companyId: string,
  from: Date,
  toExclusive: Date,
  storeId?: string,
): Promise<Record<ExpenseCategory, number>> {
  const rows = await prisma.expense.findMany({
    where: {
      companyId,
      date: { gte: from, lt: toExclusive },
      // `uzum-payout` — buyurtma satrlarida allaqachon ayrilgan to'lovlar
      source: { not: 'uzum-payout' },
      ...(storeId ? { storeId } : {}),
    },
    select: { category: true, amount: true },
  });
  const out: Record<ExpenseCategory, number> = {
    commission: 0,
    logistics: 0,
    marketing: 0,
    storage: 0,
    payout_fee: 0,
    tax: 0,
    salary: 0,
    other: 0,
  };
  for (const r of rows) {
    const key = (r.category as ExpenseCategory) ?? 'other';
    out[key] = (out[key] ?? 0) + r.amount;
  }
  return out;
}

/** Kunlik seriya (tushum/foyda/buyurtma) */
/**
 * Grafik kunlari — savdo mintaqasi (Toshkent) bo'yicha: chegaralar ham,
 * kunlarga ajratish ham. Seriya bugundan nariga o'tmaydi: "shu oy"
 * tanlanganda oy oxirigacha nol kunlar chizilsa, grafik har doim nolga
 * qulagandek ko'rinardi.
 *
 * Eksport: qabul sanasi bo'yicha seriya (services/sale-basis.ts) ham AYNAN shu
 * kunlar bilan chiziladi — ikki rejimda grafik o'qi bir xil (2026-10-27).
 */
export function seriesWindow(period: Period): { from: Date; to: Date; keys: string[] } {
  const from = businessDayStart(period.from);
  const tomorrow = addDays(businessDayStart(toBusinessDate(new Date())), 1);
  const periodEnd = addDays(businessDayStart(period.to), 1);
  const to = periodEnd < tomorrow ? periodEnd : tomorrow;
  const keys: string[] = [];
  for (let cur = new Date(from); cur < to; cur = addDays(cur, 1)) keys.push(toBusinessDate(cur));
  return { from, to, keys };
}

/** Bitta do'konning kunlik qiymatlari — `keys` tartibida */
export interface StoreDaily {
  revenue: number[];
  orders: number[];
  units: number[];
}

/**
 * Kunlik tushum, buyurtma va dona DO'KONLAR kesimida — Boshqaruv panelidagi
 * dinamika grafigining "Do'konlar" rejimi. Qoida `getDailySeries` bilan bir
 * xil (bekor qilingan va qaytarilgan pozitsiyalar kirmaydi; buyurtma — tirik
 * pozitsiyasi bo'lsa), shuning uchun har kunning do'konlar yig'indisi jami
 * seriyaga teng: buyurtma bitta do'konga tegishli.
 */
export async function getStoreDailySeries(
  storeIds: string[],
  period: Period,
): Promise<{ keys: string[]; byStore: Map<string, StoreDaily> }> {
  const { from, to, keys } = seriesWindow(period);
  const byStore = new Map<string, StoreDaily>();
  if (storeIds.length === 0) return { keys, byStore };
  const index = new Map(keys.map((k, i) => [k, i]));

  const items = await prisma.orderItem.findMany({
    where: { orderedAt: { gte: from, lt: to }, order: { storeId: { in: storeIds } } },
    select: {
      orderedAt: true,
      revenue: true,
      qty: true,
      status: true,
      orderId: true,
      id: true,
      skuCode: true,
      sku: { select: { productId: true } },
      returnedAt: true,
      order: { select: { storeId: true, selfPurchase: true } },
    },
  });

  const ordersPerDay = new Map<string, Set<string>>();
  for (const it of items) {
    if (it.status === 'canceled' || it.status === 'returned' || it.returnedAt) continue;
    const i = index.get(toBusinessDate(it.orderedAt));
    if (i === undefined) continue;
    const storeId = it.order.storeId;
    let s = byStore.get(storeId);
    if (!s) {
      s = { revenue: keys.map(() => 0), orders: keys.map(() => 0), units: keys.map(() => 0) };
      byStore.set(storeId, s);
    }
    // O'z xaridi: buyurtma sanaladi, tushum va dona — yo'q
    if (!it.order.selfPurchase) {
      s.revenue[i] += it.revenue;
      s.units[i] += it.qty;
    }
    const slot = `${storeId}|${i}`;
    const set = ordersPerDay.get(slot) ?? new Set<string>();
    set.add(`${it.orderId}|${productKey(it)}`); // Uzum usuli: xarid × mahsulot (shared order-count.ts)
    ordersPerDay.set(slot, set);
  }
  for (const [slot, set] of ordersPerDay) {
    const [storeId, i] = slot.split('|') as [string, string];
    const s = byStore.get(storeId);
    if (s) s.orders[Number(i)] = set.size;
  }
  return { keys, byStore };
}

export async function getDailySeries(
  storeIds: string[],
  period: Period,
): Promise<{ date: string; revenue: number; profit: number; orders: number; units: number; payout: number; returns: number }[]> {
  const { from, to, keys } = seriesWindow(period);

  const map = new Map<
    string,
    { date: string; revenue: number; profit: number; orders: number; units: number; payout: number; returns: number }
  >();
  for (const key of keys) map.set(key, { date: key, revenue: 0, profit: 0, orders: 0, units: 0, payout: 0, returns: 0 });

  if (storeIds.length === 0) return [...map.values()];

  const items = await prisma.orderItem.findMany({
    where: { orderedAt: { gte: from, lt: to }, order: { storeId: { in: storeIds } } },
    select: {
      orderedAt: true,
      revenue: true,
      netProfit: true,
      payout: true,
      qty: true,
      status: true,
      orderId: true,
      id: true,
      skuCode: true,
      sku: { select: { productId: true } },
      returnedAt: true,
      order: { select: { selfPurchase: true } },
    },
  });

  const ordersPerDay = new Map<string, Set<string>>();

  for (const it of items) {
    const key = toBusinessDate(it.orderedAt);
    const row = map.get(key);
    if (!row) continue;
    const returned = it.status === 'returned' || Boolean(it.returnedAt);
    if (returned) {
      row.returns += it.qty;
    } else if (it.status !== 'canceled') {
      // O'z xaridi (services/self-purchase.ts): buyurtmalar soniga kiradi, pul va donaga — yo'q
      if (!it.order.selfPurchase) {
        row.revenue += it.revenue;
        row.profit += it.netProfit;
        row.payout += it.payout;
        row.units += it.qty;
      }
      // Buyurtma — tirik pozitsiyasi bo'lsagina sanaladi (bekor va qaytarilgani kirmaydi)
      const set = ordersPerDay.get(key) ?? new Set<string>();
      set.add(`${it.orderId}|${productKey(it)}`); // Uzum usuli: xarid × mahsulot (shared order-count.ts)
      ordersPerDay.set(key, set);
    }
  }

  for (const [key, set] of ordersPerDay) {
    const row = map.get(key);
    if (row) row.orders = set.size;
  }

  return [...map.values()];
}

/**
 * Qoldiq holati: kritik / tugayapti / yetarli / ortiqcha / harakatsiz.
 *
 * `daysOnCatalog` berilsa, katalogga yaqinda qo'shilgan va hali sotilmagan tovar
 * "harakatsiz" deb belgilanmaydi: 3 kun oldin qo'shilgan tovar haqida
 * "45 kundan beri sotilmayapti" deyish noto'g'ri bo'lardi.
 */
export function stockState(
  total: number,
  avgDaily: number,
  daysWithoutSale: number,
  daysOnCatalog = Number.POSITIVE_INFINITY,
): { status: 'critical' | 'low' | 'ok' | 'excess' | 'dead'; daysLeft: number | null } {
  const daysLeft = avgDaily > 0 ? Math.round(total / avgDaily) : null;
  const longEnough = daysOnCatalog >= STOCK_THRESHOLDS.deadDays;
  if (daysWithoutSale >= STOCK_THRESHOLDS.deadDays && total > 0) {
    if (longEnough) return { status: 'dead', daysLeft };
    return { status: 'ok', daysLeft };
  }
  /*
   * Qoldiq yo'q: sotilayotgan bo'lsa — kritik; sotuvi ham yo'q bo'lsa —
   * harakatsiz. Ilgari ikkalasi "Kritik · 0 kun" edi: arxivdagi, endi
   * sotilmaydigan SKU'lar ham Qoldiqlarda kritik bo'lib, "Kritik" soni
   * Rejalashtiruvchidagidan ko'p chiqardi (2026-11-15).
   */
  if (total <= 0) return avgDaily > 0 ? { status: 'critical', daysLeft: 0 } : { status: 'dead', daysLeft: null };
  if (daysLeft === null) return { status: longEnough ? 'dead' : 'ok', daysLeft: null };
  if (daysLeft <= STOCK_THRESHOLDS.critical) return { status: 'critical', daysLeft };
  if (daysLeft <= STOCK_THRESHOLDS.low) return { status: 'low', daysLeft };
  if (daysLeft >= STOCK_THRESHOLDS.excess) return { status: 'excess', daysLeft };
  return { status: 'ok', daysLeft };
}

export function daysSince(date: Date | null | undefined): number {
  if (!date) return 9999;
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / 86_400_000));
}

/**
 * "Sotuv va qoldiq" ro'yxatiga SKU kiradimi: davrda sotuvi (dona yoki tushum),
 * qoldig'i yoki so'nggi 30 kunlik sur'ati bo'lsa. Sahifa (stocks.ts) va Excel
 * (export.ts) AYNAN shu qoidani ishlatadi. Ilgari ikkalasida alohida yozilgan
 * edi va ajralib ketdi: "Bugun" davrida qoldig'i tugagan, lekin tez sotiladigan
 * SKU sahifada "Kritik" bo'lib turardi, Excel faylida esa yo'q edi (2026-10-24).
 */
export function isSalesStockVisible(units: number, revenue: number, stockTotal: number, avgDaily: number): boolean {
  return units !== 0 || revenue !== 0 || stockTotal !== 0 || avgDaily !== 0;
}

/** Kompaniyaning soliq stavkasi */
export async function getTaxRate(companyId: string): Promise<number> {
  const c = await prisma.company.findUnique({ where: { id: companyId }, select: { taxRate: true } });
  return c?.taxRate ?? 0;
}
