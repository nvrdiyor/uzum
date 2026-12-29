import { prisma } from '@savdoiq/db';
import { calcUnitEconomics, DEFAULTS, logisticsFee, pct, round, safeDiv, type UnitEconomicsRow } from '@savdoiq/shared';
import type { ResolvedRange } from '../lib/period.js';
import { getSkuCatalog, skuInfoMatches, withSoldSkus, type SalesAgg, type SkuInfo } from './common.js';
import { aggregateSalesNet, getAdFeesBySku } from './pnl.js';

interface StorageAgg {
  /** Davrdagi jami saqlash to'lovi */
  amount: number;
  /** Kunlik qoldiqlar yig'indisi (dona × kun) */
  qtyDays: number;
  /** To'lov qayd etilgan kunlar soni */
  days: number;
}

/** Davr bo'yicha SKU kesimida pullik saqlash to'lovlari */
export async function storageBySku(
  storeIds: string[],
  from: Date,
  toExclusive: Date,
): Promise<Map<string, StorageAgg>> {
  const out = new Map<string, StorageAgg>();
  if (storeIds.length === 0) return out;

  const rows = await prisma.storageFee.findMany({
    where: { storeId: { in: storeIds }, date: { gte: from, lt: toExclusive } },
    select: { skuId: true, amount: true, qty: true },
  });

  for (const r of rows) {
    if (!r.skuId) continue;
    const cur = out.get(r.skuId) ?? { amount: 0, qtyDays: 0, days: 0 };
    cur.amount += r.amount;
    cur.qtyDays += r.qty;
    cur.days += 1;
    out.set(r.skuId, cur);
  }
  return out;
}

/** Davr jami alohida hisoblanadi. Bu yerda faqat SKU bo‘yicha bog‘langan xarajatlar ayriladi. */
export async function netForDashboard<T extends { revenue: number; netProfit: number }>(
  companyId: string, storeIds: string[], range: ResolvedRange, sales: Map<string, T>,
) {
  const [ads, storage] = await Promise.all([
    getAdFeesBySku(companyId, storeIds, range.from, range.toExclusive,
      new Map([...sales].map(([id, row]) => [id, row.revenue])), range.storeId),
    storageBySku(storeIds, range.from, range.toExclusive),
  ]);
  return new Map([...sales].map(([id, row]) => {
    const adFee = ads.get(id) ?? 0;
    const storageFee = storage.get(id)?.amount ?? 0;
    return [id, { ...row, adFee, storageFee, netProfit: row.netProfit - adFee - storageFee }] as const;
  }));
}

export async function productSalesNet(
  companyId: string, storeIds: string[], from: Date, toExclusive: Date, storeId?: string,
) {
  const [sales, storage] = await Promise.all([
    aggregateSalesNet(companyId, storeIds, from, toExclusive, storeId),
    storageBySku(storeIds, from, toExclusive),
  ]);
  return new Map([...sales].map(([id, row]) => {
    const storageFee = storage.get(id)?.amount ?? 0;
    return [id, { ...row, storageFee, netProfit: row.netProfit - storageFee }] as const;
  }));
}

/** Foizni xavfsiz oraliqqa keltiradi (calc.ts kirishlari uchun) */
export const clampPct = (value: number, max = 100): number => Math.min(max, Math.max(0, value));

/**
 * Bitta SKU uchun bir dona tovarning iqtisodi.
 * Sotuv bo'lgan bo'lsa — haqiqiy komissiya/logistika, aks holda kompaniya o'rtachasi.
 */
function buildRow(
  info: SkuInfo,
  agg: (SalesAgg & { adFee?: number }) | undefined,
  storage: StorageAgg | undefined,
  fallback: { commissionPct: number; logistics: number },
  taxRate: number,
): { row: UnitEconomicsRow; revenue: number; investment: number } {
  const units = agg?.units ?? 0;
  const hasSales = Boolean(agg) && units > 0;

  // Haqiqiy o'rtacha sotuv narxi (chegirmalar hisobga olinadi)
  const price = hasSales && agg ? safeDiv(agg.revenue, units) : info.price;
  const commissionPct =
    hasSales && agg && agg.revenue > 0 ? (agg.commission / agg.revenue) * 100 : fallback.commissionPct;
  /*
   * Sotuvsiz SKU'da — Uzum tarifi bo'yicha, hajmidan (tariffs.ts). Ilgari
   * kompaniya o'rtachasi olinardi: 28 litrlik gilam ham, 0,2 litrlik kabel
   * ham bir xil logistika "to'lardi" (2026-10-24). Hajm noma'lum bo'lsa —
   * o'sha o'rtacha.
   */
  const logistics =
    hasSales && agg ? safeDiv(agg.logistics, units) : (logisticsFee(info.volumeL) ?? fallback.logistics);
  /**
   * Qo'shimcha xarajat bitta manbadan olinadi: sotuv bo'lsa — buyurtma
   * satrlaridagi qiymat, aks holda katalogdagi qiymat. Ilgari ikkalasi
   * qo'shilib, bir dona uchun xarajat oshib ketardi.
   */
  const extraCost = hasSales && agg ? safeDiv(agg.otherCost, units) : info.extraCost;
  /**
   * Shu mahsulotning reklama to'lovi, bir donaga. Tovarga sarflangan pul emas
   * (ROI maxrajiga kirmaydi), lekin foydadan ayriladi — aks holda reklama bilan
   * sotilayotgan tovarning marjasi haqiqiydan baland ko'rinardi.
   */
  const adPerUnit = hasSales && agg ? safeDiv(agg.adFee ?? 0, units) : 0;
  const purchasePrice = hasSales && agg ? safeDiv(agg.cogs, units) : info.purchasePrice;

  // Saqlash: davr to'lovi sotilgan donalarga taqsimlanadi, sotuv bo'lmasa — dona-kun bo'yicha
  const storagePerUnit = storage
    ? units > 0
      ? safeDiv(storage.amount, units)
      : safeDiv(storage.amount, storage.qtyDays)
    : 0;

  const calc = calcUnitEconomics({
    price,
    purchasePrice,
    commissionPct: clampPct(commissionPct),
    logistics,
    storagePerDay: storagePerUnit,
    storageDays: 1,
    // Qadoq va bir donaga qo'shimcha xarajat — tovarga sarflangan pul (ROI maxrajida)
    packaging: extraCost,
    otherCost: adPerUnit,
    taxPct: clampPct(taxRate, 50),
    // Qaytarishlar allaqachon yig'indidan chiqarilgan — shuning uchun 100%
    buyoutPct: 100,
    returnLogistics: 0,
    qty: 1,
  });

  // Sotilgan SKU uchun haqiqiy hisob-kitob ustun. Bitta donani yaxlitlab
  // ko‘paytirmaymiz. Sotuvsiz kunlardagi to‘lovlar ham jamiga kiradi.
  const totalProfit = round((agg?.netProfit ?? 0) - (storage?.amount ?? 0));
  const investment = (purchasePrice + extraCost) * units;
  const row: UnitEconomicsRow = {
    skuId: info.id,
    sku: info.sku,
    title: info.title,
    imageUrl: info.imageUrl,
    price: round(price),
    purchasePrice: round(purchasePrice),
    commissionPct: round(clampPct(commissionPct), 2),
    commission: calc.commission,
    logistics: calc.logisticsTotal,
    storage: calc.storageTotal,
    otherCost: round(extraCost + adPerUnit),
    tax: calc.tax,
    netProfit: hasSales ? round(totalProfit / units) : calc.netProfit,
    margin: hasSales && agg ? pct(totalProfit, agg.revenue) : calc.margin,
    roi: hasSales ? pct(totalProfit, investment) : calc.roi,
    breakEvenPrice: calc.breakEvenPrice,
    unitsSold: units,
    totalProfit,
  };

  return {
    row,
    revenue: agg?.revenue ?? 0,
    investment,
  };
}

/** Jadval saralash kalitlari */
const SORTERS: Record<string, (r: UnitEconomicsRow) => number> = {
  profit: (r) => r.totalProfit,
  margin: (r) => r.margin,
  roi: (r) => r.roi,
  units: (r) => r.unitsSold,
};

// Bitta hisob va bir xil filtrlar jadval hamda Excel uchun.
export async function unitReport(company: { id: string; taxRate: number }, storeIds: string[], range: ResolvedRange) {
  const [catalog, sales, storage] = await Promise.all([
    getSkuCatalog(storeIds, false),
    aggregateSalesNet(company.id, storeIds, range.from, range.toExclusive, range.storeId),
    storageBySku(storeIds, range.from, range.toExclusive),
  ]);
  // Arxivdagi/yashirilgan, lekin davrda sotilgan SKU ham jamlamaga kiradi
  await withSoldSkus(catalog, sales.keys(), storeIds);

  // Sotuvsiz SKU'lar uchun kompaniya o'rtachasi (bo'lmasa — platforma taxminlari)
  let allRevenue = 0;
  let allCommission = 0;
  let allLogistics = 0;
  let allUnits = 0;
  for (const agg of sales.values()) {
    allRevenue += agg.revenue;
    allCommission += agg.commission;
    allLogistics += agg.logistics;
    allUnits += agg.units;
  }
  const fallback = {
    commissionPct: allRevenue > 0 ? (allCommission / allRevenue) * 100 : DEFAULTS.commissionPct,
    logistics: allUnits > 0 ? allLogistics / allUnits : DEFAULTS.logisticsPerUnit,
  };

  // Qidiruv — umumiy qoida (services/common.ts skuInfoMatches): nom, SKU kodi, shtrix-kod, Uzum ID yoki havola
  const search = range.search;
  const rows: UnitEconomicsRow[] = [];
  let totalRevenue = 0;
  let totalProfit = 0;
  let totalInvestment = 0;

  for (const info of catalog.values()) {
    if (search && !skuInfoMatches(info, search)) continue;
    const built = buildRow(info, sales.get(info.id), storage.get(info.id), fallback, company.taxRate);
    rows.push(built.row);
    totalRevenue += built.revenue;
    totalProfit += built.row.totalProfit;
    totalInvestment += built.investment;
  }

  const sorter = SORTERS[range.sort ?? 'profit'] ?? SORTERS.profit;
  const dir = range.order === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    const diff = (sorter(a) - sorter(b)) * dir;
    return diff !== 0 ? diff : b.totalProfit - a.totalProfit;
  });

  return { rows, totalRevenue, totalProfit, totalInvestment };
}
