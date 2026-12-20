/**
 * "Yil yakunlari" (2026-12-20) — sotuvchining yili bir sahifada: buyurtmalar,
 * tushum, sof foyda, eng yaxshi oy va kun, yil yulduzi mahsulot, shaharlar,
 * ketma-ket sotuv kunlari.
 *
 * Raqamlar boshqa sahifalar bilan BIR XIL qoidada (server routes/year-review.ts):
 * buyurtmalar Uzum usulida (order-count.ts — xarid × mahsulot, faqat tirik),
 * o'z xaridlari buyurtmaga kiradi, tushum va foydaga kirmaydi, sof foyda —
 * davr xarajatlaridan keyin (Boshqaruv paneli kabi).
 *
 * Bu fayldagi hisoblar sof funksiyalar: kunlik qatorlardan oylar, hafta
 * kunlari, eng yaxshi kun, eng uzun ketma-ketlik va o'sish chiqariladi —
 * serverda ham, testda ham bir xil ishlaydi.
 */

/** Kunlik qator — server getDailySeries dan (savdo kuni, Toshkent) */
export interface YearReviewDayInput {
  /** YYYY-MM-DD */
  date: string;
  /** Uzum usulidagi tirik buyurtmalar */
  orders: number;
  revenue: number;
}

export interface YearReviewMonth {
  /** YYYY-MM */
  month: string;
  orders: number;
  revenue: number;
}

export interface YearReviewDay {
  date: string;
  orders: number;
  revenue: number;
}

export interface YearReviewStreak {
  days: number;
  from: string;
  to: string;
}

export interface YearReviewGrowth {
  /** Birinchi 30 kunda kuniga o'rtacha buyurtma */
  firstAvg: number;
  /** Oxirgi 30 kunda kuniga o'rtacha buyurtma */
  lastAvg: number;
  /** O'zgarish foizi; boshida sotuv bo'lmagan bo'lsa null */
  pct: number | null;
}

export interface YearReviewProduct {
  productId: string;
  title: string;
  imageUrl: string | null;
  /** Eng ko'p sotilgan varianti (SKU kodi) */
  sku: string | null;
  units: number;
  revenue: number;
  /** Yillik tushumdagi ulushi, % */
  share: number;
}

export interface YearReviewCity {
  name: string;
  orders: number;
}

export interface YearReviewTotals {
  /** Tirik buyurtmalar, Uzum usulida (Boshqaruv panelidagi "Buyurtmalar" bilan bir xil) */
  orders: number;
  /** Xaridlar (cheklar), o'z xaridlarisiz */
  checks: number;
  /** Sotilgan dona (o'z xaridlarisiz) */
  units: number;
  revenue: number;
  /** Davr xarajatlaridan keyin; pulsiz shablonda null */
  netProfit: number | null;
  /** Sof foyda / tushum, %; pulsiz shablonda null */
  margin: number | null;
  avgCheck: number;
  /** Qaytgan dona / (qabul qilingan + qaytgan), % */
  returnsRate: number;
  /** Qabul qilingan / (qabul qilingan + qaytgan + bekor), % */
  buyoutRate: number;
  /** Bekor qilingan buyurtmalar (Uzum usulida) */
  canceled: number;
  /** O'z xaridlari — buyurtmalar ichida */
  selfOrders: number;
}

/** GET /dashboard/year */
export interface YearReviewResponse {
  year: number;
  /** Hisob boshlangan sana (yil boshi yoki tarif tarixi chegarasi) */
  from: string;
  /** Oxirgi sana (bugun yoki 31-dekabr) */
  to: string;
  /** Tarif tarixi yilning boshini qamramadi */
  clamped: boolean;
  /** Oynadagi birinchi sotuv kuni; sotuv bo'lmasa null */
  dataFrom: string | null;
  /** Hisobga kirgan do'konlar nomi */
  stores: string[];
  totals: YearReviewTotals;
  months: YearReviewMonth[];
  bestMonth: YearReviewMonth | null;
  bestDay: YearReviewDay | null;
  /** Dushanbadan yakshanbagacha (7 ta) buyurtmalar */
  weekdays: number[];
  /** 0–23 soatlar (Toshkent vaqti) bo'yicha buyurtmalar */
  hours: number[];
  /** Eng ko'p buyurtma kelgan 5 ta shahar */
  cities: YearReviewCity[];
  /** Buyurtma kelgan shaharlar soni (noma'lumsiz) */
  citiesCount: number;
  /** Tushum bo'yicha 5 ta mahsulot */
  topProducts: YearReviewProduct[];
  /** Kamida bitta sotuv bo'lgan kunlar */
  activeDays: number;
  longestStreak: YearReviewStreak | null;
  growth: YearReviewGrowth | null;
}

export interface YearReviewDaysSummary {
  months: YearReviewMonth[];
  bestMonth: YearReviewMonth | null;
  bestDay: YearReviewDay | null;
  weekdays: number[];
  activeDays: number;
  longestStreak: YearReviewStreak | null;
  growth: YearReviewGrowth | null;
  dataFrom: string | null;
}

const round1 = (v: number): number => Math.round(v * 10) / 10;

/** ISO sanadan hafta kuni: 0 — dushanba ... 6 — yakshanba */
export function mondayIndex(isoDate: string): number {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00.000Z`).getUTCDay();
  return (d + 6) % 7;
}

/** Ikki ISO sana orasidagi kunlar (b − a) */
function dayDiff(a: string, b: string): number {
  return Math.round(
    (Date.parse(`${b.slice(0, 10)}T00:00:00.000Z`) - Date.parse(`${a.slice(0, 10)}T00:00:00.000Z`)) / 86_400_000,
  );
}

/** O'sish solishtiruvi uchun oyna (kun) — boshidagi va oxiridagi shuncha kun */
export const YEAR_GROWTH_WINDOW = 30;

/**
 * Kunlik qatorlardan yilning kesimlari. `year` — oylar ro'yxati shu yilning
 * 12 oyi (sotuv bo'lmagan oy 0 bilan qoladi, grafikda bo'sh ustun).
 *
 * Eng yaxshi kun — buyurtmalar bo'yicha, teng bo'lsa tushum ko'p bo'lgani;
 * eng yaxshi oy — tushum bo'yicha, teng bo'lsa buyurtma. O'sish — birinchi
 * sotuv kunidan boshlab birinchi 30 kun va oxirgi 30 kunning kunlik
 * o'rtachasi; ma'lumot 60 kundan kam bo'lsa solishtirilmaydi (null).
 */
export function summarizeYearDays(days: YearReviewDayInput[], year: number): YearReviewDaysSummary {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));

  const months: YearReviewMonth[] = Array.from({ length: 12 }, (_, i) => ({
    month: `${year}-${String(i + 1).padStart(2, '0')}`,
    orders: 0,
    revenue: 0,
  }));
  const weekdays = [0, 0, 0, 0, 0, 0, 0];

  let bestDay: YearReviewDay | null = null;
  let activeDays = 0;
  let dataFrom: string | null = null;

  let streak: YearReviewStreak | null = null;
  let runFrom: string | null = null;
  let runPrev: string | null = null;
  let runLen = 0;

  for (const d of sorted) {
    if (d.date.slice(0, 4) === String(year)) {
      const m = months[Number(d.date.slice(5, 7)) - 1];
      if (m) {
        m.orders += d.orders;
        m.revenue += d.revenue;
      }
    }
    if (d.orders <= 0) continue;

    activeDays += 1;
    dataFrom ??= d.date;
    weekdays[mondayIndex(d.date)] += d.orders;

    if (
      !bestDay ||
      d.orders > bestDay.orders ||
      (d.orders === bestDay.orders && d.revenue > bestDay.revenue)
    ) {
      bestDay = { date: d.date, orders: d.orders, revenue: d.revenue };
    }

    // Ketma-ket sotuv kunlari: oldingi sotuv kuni aynan kecha bo'lsa davom etadi
    if (runPrev && dayDiff(runPrev, d.date) === 1) {
      runLen += 1;
    } else {
      runFrom = d.date;
      runLen = 1;
    }
    runPrev = d.date;
    if (!streak || runLen > streak.days) streak = { days: runLen, from: runFrom ?? d.date, to: d.date };
  }

  let bestMonth: YearReviewMonth | null = null;
  for (const m of months) {
    if (m.orders <= 0 && m.revenue <= 0) continue;
    if (!bestMonth || m.revenue > bestMonth.revenue || (m.revenue === bestMonth.revenue && m.orders > bestMonth.orders)) {
      bestMonth = { ...m };
    }
  }

  let growth: YearReviewGrowth | null = null;
  const last = sorted[sorted.length - 1];
  if (dataFrom && last && dayDiff(dataFrom, last.date) + 1 >= YEAR_GROWTH_WINDOW * 2) {
    let firstSum = 0;
    let lastSum = 0;
    for (const d of sorted) {
      const fromStart = dayDiff(dataFrom, d.date);
      const toEnd = dayDiff(d.date, last.date);
      if (fromStart >= 0 && fromStart < YEAR_GROWTH_WINDOW) firstSum += d.orders;
      if (toEnd >= 0 && toEnd < YEAR_GROWTH_WINDOW) lastSum += d.orders;
    }
    const firstAvg = round1(firstSum / YEAR_GROWTH_WINDOW);
    const lastAvg = round1(lastSum / YEAR_GROWTH_WINDOW);
    growth = {
      firstAvg,
      lastAvg,
      pct: firstSum > 0 ? round1(((lastSum - firstSum) / firstSum) * 100) : null,
    };
  }

  return { months, bestMonth, bestDay, weekdays, activeDays, longestStreak: streak, growth, dataFrom };
}

/** Yil yakunlari qaysi yil uchun ochiladi: yanvarda — o'tgan yil, qolgan oylarda — joriy yil */
export function defaultReviewYear(todayIso: string): number {
  const year = Number(todayIso.slice(0, 4));
  return todayIso.slice(5, 7) === '01' ? year - 1 : year;
}

/** Paneldagi "Yil yakunlari" banneri ko'rinadigan mavsum: 1-dekabrdan 31-yanvargacha */
export function isYearReviewSeason(todayIso: string): boolean {
  const m = todayIso.slice(5, 7);
  return m === '12' || m === '01';
}
