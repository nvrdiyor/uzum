import type { SyncStepId, ExpenseCategory, PayoutMode } from './types.js';
import { logisticsFee } from './tariffs.js';

/**
 * Sinxronizatsiya bosqichlari.
 *
 * Sinxron haqiqiy tezlikda ishlaydi. `weight` — bosqichlarning bir-biriga
 * nisbatan standart ULUSHI: faqat hali birorta sinxron o'lchanmagan paytda
 * progress uchun ishlatiladi. Keyin har kabinetning o'z o'lchovi olinadi.
 */
export interface SyncStepDef {
  id: SyncStepId;
  /** bosqichning standart ulushi (birlik muhim emas, faqat nisbat) */
  weight: number;
  label: { uz: string; ru: string; en: string };
  hint: { uz: string; ru: string; en: string };
}

export const SYNC_STEPS: SyncStepDef[] = [
  {
    id: 'auth',
    weight: 30,
    label: { uz: 'API kalit tekshirilmoqda', ru: 'Проверка API-ключа', en: 'Verifying API key' },
    hint: {
      uz: 'Uzum kabinetiga ulanish sinovdan o‘tkazilmoqda',
      ru: 'Проверяем подключение к кабинету Uzum',
      en: 'Testing the connection to your Uzum cabinet',
    },
  },
  {
    id: 'shops',
    weight: 60,
    label: { uz: 'Do‘konlar yuklanmoqda', ru: 'Загружаем магазины', en: 'Loading shops' },
    hint: {
      uz: 'Kabinetdagi barcha do‘konlar ro‘yxati olinmoqda',
      ru: 'Получаем список магазинов кабинета',
      en: 'Fetching the shops in your cabinet',
    },
  },
  {
    id: 'products',
    weight: 280,
    label: { uz: 'Mahsulotlar katalogi', ru: 'Каталог товаров', en: 'Product catalogue' },
    hint: {
      uz: 'Mahsulotlar, SKU va narxlar yig‘ilmoqda',
      ru: 'Собираем товары, SKU и цены',
      en: 'Collecting products, SKUs and prices',
    },
  },
  {
    id: 'stocks',
    weight: 220,
    label: { uz: 'Qoldiqlar (FBO/FBS)', ru: 'Остатки (FBO/FBS)', en: 'Stocks (FBO/FBS)' },
    hint: {
      uz: 'Omborlardagi qoldiqlar sinxronlanmoqda',
      ru: 'Синхронизируем остатки на складах',
      en: 'Syncing warehouse stock levels',
    },
  },
  {
    id: 'orders',
    weight: 560,
    label: { uz: 'Buyurtmalar tarixi', ru: 'История заказов', en: 'Order history' },
    hint: {
      uz: 'Bu eng uzun bosqich — barcha buyurtmalar yuklanmoqda',
      ru: 'Самый долгий этап — загружаем все заказы',
      en: 'The longest step — importing every order',
    },
  },
  {
    id: 'finance',
    weight: 280,
    label: { uz: 'Moliya va komissiyalar', ru: 'Финансы и комиссии', en: 'Finance and fees' },
    hint: {
      uz: 'Komissiya, logistika va to‘lovlar hisoblanmoqda',
      ru: 'Считаем комиссии, логистику и выплаты',
      en: 'Computing commission, logistics and payouts',
    },
  },
  {
    id: 'returns',
    weight: 160,
    label: { uz: 'Qaytarishlar va yo‘qotishlar', ru: 'Возвраты и потери', en: 'Returns and losses' },
    hint: {
      uz: 'Qaytarilgan va yo‘qolgan tovarlar aniqlanmoqda',
      ru: 'Определяем возвраты и потерянные товары',
      en: 'Detecting returned and lost items',
    },
  },
  {
    id: 'reviews',
    weight: 110,
    label: { uz: 'Sharhlar', ru: 'Отзывы', en: 'Reviews' },
    hint: {
      uz: 'Mijoz sharhlari va reytinglar olinmoqda',
      ru: 'Загружаем отзывы и рейтинги',
      en: 'Fetching customer reviews and ratings',
    },
  },
  {
    id: 'analytics',
    weight: 100,
    label: { uz: 'Analitika hisoblanmoqda', ru: 'Считаем аналитику', en: 'Building analytics' },
    hint: {
      uz: 'ABC, unit-iqtisod va prognozlar tayyorlanmoqda',
      ru: 'Готовим ABC, юнит-экономику и прогнозы',
      en: 'Preparing ABC, unit economics and forecasts',
    },
  },
];

export const EXPENSE_CATEGORIES: {
  id: ExpenseCategory;
  label: { uz: string; ru: string; en: string };
  color: string;
}[] = [
  {
    id: 'commission',
    label: { uz: 'Komissiya', ru: 'Комиссия', en: 'Commission' },
    color: '#f97362',
  },
  { id: 'logistics', label: { uz: 'Logistika', ru: 'Логистика', en: 'Logistics' }, color: '#f5b544' },
  { id: 'marketing', label: { uz: 'Marketing', ru: 'Маркетинг', en: 'Marketing' }, color: '#6ea8ff' },
  { id: 'storage', label: { uz: 'Ombor', ru: 'Хранение', en: 'Storage' }, color: '#a78bfa' },
  {
    id: 'payout_fee',
    label: { uz: 'Yechib olish haqi', ru: 'Плата за вывод средств', en: 'Payout fees' },
    color: '#8b5cf6',
  },
  { id: 'tax', label: { uz: 'Soliq', ru: 'Налог', en: 'Tax' }, color: '#2dd4a7' },
  { id: 'salary', label: { uz: 'Ish haqi', ru: 'Зарплата', en: 'Salary' }, color: '#38bdf8' },
  {
    id: 'other',
    label: { uz: 'Qo‘shimcha', ru: 'Прочее', en: 'Other' },
    color: '#94a3b8',
  },
];

/**
 * Uzum logistikasi: bazaviy narx + har qo'shimcha litr uchun ustama.
 *
 * Bu raqamlar TAXMIN emas — jonli buyurtmalardan o'lchangan: 7015 ta qatorda
 * eng kichik to'lov aynan 5 250 so'm, dona boshiga o'rtacha 14 975 so'm,
 * eng ko'p uchraydigan qiymatlar 12 200–14 100 oralig'ida. Ilgari bu yerda
 * yagona 12 000 so'm turardi va u haqiqatdan ~20% past edi, ya'ni
 * kalkulyator foydani oshirib ko'rsatardi.
 */
export const LOGISTICS_TARIFF = {
  /** 1 litrgacha bo'lgan tovar uchun bazaviy to'lov */
  base: 5_250,
  /** Har qo'shimcha to'liq litr uchun */
  perExtraLiter: 250,
  /**
   * Hajmi ma'lum bo'lmagan SKU uchun zaxira qiymat — o'lchangan mediana.
   * Nol emas: nol logistika foydani yolg'on ko'rsatadi.
   */
  fallback: 13_350,
} as const;

/**
 * Hajm bo'yicha logistika to'lovi (litr). Hajm noma'lum bo'lsa — zaxira qiymat.
 * Hisob tariffs.ts `logisticsFee` dan (Uzum qo'llanmasi): ilgari bu yerda
 * 50 000 so'm chegara yo'q edi — 200 litrlik tovar 54 750 so'm chiqardi.
 */
export function logisticsForVolume(volumeL: number | null | undefined): number {
  return logisticsFee(volumeL) ?? LOGISTICS_TARIFF.fallback;
}

/** Uzum bo'yicha standart taxminlar (real API bo'lmaganda hisob uchun) */
export const DEFAULTS = {
  /** Jonli buyurtmalarda o'lchangan: 11,76% */
  commissionPct: 12,
  /** `logisticsForVolume` ishlatib bo'lmaganda — o'lchangan mediana */
  logisticsPerUnit: LOGISTICS_TARIFF.fallback,
  /**
   * @deprecated Ishlatmang — tariffs.ts dagi AYLANMA bo'yicha tarif:
   * `storageFeePerDay`, `storageRatePerLiterDay`, `turnoverDays`.
   *
   * Bu qiymat hech qachon o'lchanmagan va haqiqiydan ~10 baravar katta:
   * Uzum qo'llanmasida (01.06.2026 dan) aylanma 60 kungacha bepul, keyin
   * 12 / 18 / 24 so'm/l/kun. Unit-iqtisod, eksport, Ombor sahifasi, demo
   * klient, seed va mahsulotlar/rejalashtiruvchi tariffs.ts ga o'tkazildi
   * (2026-10-24). Kalit faqat hali tugallanmagan o'tishlar buzilmasligi uchun
   * qoldi — hech qayerda ishlatilmay qolgach o'chiriladi.
   */
  storagePerLiterPerDay: 120,
  buyoutPct: 92,
  taxPct: 1,
  currency: 'UZS',
  timezone: 'Asia/Tashkent',
} as const;

/** Qoldiq holati chegaralari (kun) */
export const STOCK_THRESHOLDS = {
  critical: 7,
  low: 14,
  excess: 90,
  deadDays: 45,
} as const;

export const SESSION_DAYS = 30;
export const LOGIN_CODE_TTL_MINUTES = 10;

/**
 * Saytga kirish kodi (botdagi /login): 8 belgi, 32 belgili alifbodan — ~10^12 variant.
 * Ilgari 6 raqam (10^6) edi: IP bo'yicha cheklovga qaramay ko'p manzildan terib
 * chiqib, shu daqiqalarda kod so'ragan BOSHQA foydalanuvchining sessiyasini olish
 * mumkin edi. Alifboda chalkashadigan belgilar (O/0, I/1) yo'q — kod qo'lda teriladi.
 */
export const LOGIN_CODE_LENGTH = 8;
export const LOGIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Kiritilgan kodni solishtirish shakliga keltiradi: katta harf, bo'shliq va chiziqchasiz ("abcd-efgh" → "ABCDEFGH") */
export function normalizeLoginCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// ─────────────────────────── To'lov jadvali ───────────────────────────

/*
 * Uzum kabinetidagi "To'lovlar jadvalini sozlash" to'rtta variant beradi.
 * Bu jadval UCHUN API ENDPOINT YO'Q — Uzum uni ochiq API'da bermaydi,
 * shuning uchun sotuvchi o'zi tanlaydi. Jadvalni ikki joy o'qiydi (server
 * hisobi va sozlama ekrani), shu bois u umumiy paketda turadi.
 */

/** Oy ichidagi to'lov sanalari (`daily` — har ish kuni, sana bilan emas) */
export const SCHEDULE_DAYS: Record<PayoutMode, number[]> = {
  daily: [],
  weekly: [7, 14, 21, 28],
  biweekly: [7, 21],
  monthly: [7],
};

/** Jadval uchun xizmat haqi, % — tez-tez to'lansa qimmatroq */
export const SCHEDULE_FEE: Record<PayoutMode, number> = {
  daily: 1.5,
  weekly: 1,
  biweekly: 0,
  monthly: 0,
};

/** Kabinetdagi tartib — ekranda ham shu ketma-ketlikda ko'rsatiladi */
export const PAYOUT_MODES: PayoutMode[] = ['daily', 'weekly', 'biweekly', 'monthly'];

/**
 * Sotuvchi jadvalni tasdiqlamaguncha shu variant olinadi.
 *
 * Uzumda yangi do'konning boshlang'ich jadvali shu, lekin bu TAXMIN:
 * shuning uchun tasdiqlanmagani ekranda ochiq aytiladi.
 */
export const DEFAULT_PAYOUT_MODE: PayoutMode = 'biweekly';
/** Uzumning joriy sharti: tovar qabul qilingandan keyin 10 kun */
export const DEFAULT_HOLD_DAYS = 10;
/** Tezkor (erta) yechib olish xizmat haqi */
export const DEFAULT_EARLY_FEE_PCT = 2.5;

/**
 * Tovarning Uzum Market'dagi sahifasi. Uzum `/product/<ID>` ni o'zi to'liq
 * manzilga (nom-ID) yo'naltiradi, `skuId` esa kerakli variantni ochadi.
 * Sotuvchi API'sidagi productId / skuId bozordagi bilan bir xil.
 */
export function uzumProductUrl(productId: string, skuId?: string | null): string {
  const base = `https://uzum.uz/uz/product/${encodeURIComponent(productId)}`;
  return skuId ? `${base}?skuId=${encodeURIComponent(skuId)}` : base;
}
