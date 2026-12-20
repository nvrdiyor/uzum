/**
 * "Jonli sotuv" (2026-12-20) — Boshqaruv panelidagi karta: bugungi sotuv shu
 * daqiqagacha, kechaning va o'tgan haftaning AYNAN shu vaqtigacha bo'lgan
 * sotuvi bilan solishtirib, oxirgi xaridlar tasmasi va rekord kun.
 *
 * Buyurtmalar Uzum usulida (order-count.ts): xariddagi har bir mahsulot
 * alohida, faqat tirik (bekor qilinmagan, qaytarilmagan). O'z xaridi
 * buyurtmaga kiradi, tushumga kirmaydi — panelning qolgan qismi bilan bir xil.
 * Ma'lumot sinxron bilan keladi: karta "jonli" — oxirgi sinxron qadar.
 */

export interface LiveSalesWindow {
  /** Tirik buyurtmalar (Uzum usulida) */
  orders: number;
  /** Tushum (o'z xaridlarisiz) */
  revenue: number;
}

export type LiveSaleStatus = 'live' | 'canceled' | 'returned';

export interface LiveSaleRow {
  /** Ichki buyurtma id */
  id: string;
  uzumOrderId: string | null;
  /** ISO vaqt */
  orderedAt: string;
  status: LiveSaleStatus;
  selfPurchase: boolean;
  /** Xariddagi tirik pozitsiyalar tushumi; bekor/qaytgan bo'lsa — asl summasi */
  amount: number;
  /** Dona */
  units: number;
  storeTitle: string;
  /** Xariddagi birinchi mahsulot */
  title: string;
  sku: string | null;
  imageUrl: string | null;
  /** Xariddagi boshqa mahsulotlar soni */
  more: number;
}

export interface LiveSalesRecord {
  /** Eng ko'p buyurtma bo'lgan kun (bugundan oldingi, tarif tarixi ichida) */
  date: string;
  orders: number;
}

/** GET /dashboard/live */
export interface LiveSalesResponse {
  /** Bugun (Toshkent savdo kuni) — shu paytgacha */
  today: LiveSalesWindow & { units: number };
  /** Kecha — 00:00 dan aynan shu soat:daqiqagacha */
  yesterdaySameTime: LiveSalesWindow;
  /** O'tgan haftaning shu kuni — shu soat:daqiqagacha */
  lastWeekSameTime: LiveSalesWindow;
  /** Kecha butun kun */
  yesterdayTotal: LiveSalesWindow;
  /** Bugungi buyurtmalar soatlar bo'yicha (24 ta, Toshkent vaqti) */
  hourly: number[];
  /** Kechagi buyurtmalar soatlar bo'yicha */
  hourlyYesterday: number[];
  /** Rekord kun; tarixda sotuv bo'lmasa null */
  record: LiveSalesRecord | null;
  /** Oxirgi xaridlar (eng yangisi birinchi) */
  recent: LiveSaleRow[];
  /** Server vaqti (ISO) */
  now: string;
  /** Oxirgi muvaffaqiyatli sinxron (ISO); bo'lmagan bo'lsa null */
  syncedAt: string | null;
}

/** Bugun rekord darajasidami: rekord bor va bugun undan oshdi yoki tenglashdi */
export function isRecordDay(todayOrders: number, record: LiveSalesRecord | null): boolean {
  return todayOrders > 0 && (record === null || todayOrders >= record.orders);
}

/**
 * "Kechaga nisbatan" foizi: kecha shu paytgacha sotuv bo'lmagan bo'lsa null
 * (0 dan o'sishni foizda aytib bo'lmaydi), aks holda butun foiz.
 */
export function liveDeltaPct(current: number, base: number): number | null {
  if (base <= 0) return null;
  return Math.round(((current - base) / base) * 100);
}
