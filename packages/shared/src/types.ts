/**
 * API shartnomalari (DTO) — apps/api va apps/web o'rtasida umumiy.
 * Barcha pul qiymatlari UZS (butun so'mda), sanalar ISO-8601 string.
 */

import type { PlanId, FeatureAccess, FeatureId } from './plans.js';
import type { CardAuditResult, CardLang, CardSectionId } from './card-seo.js';
import type { MemberView } from './views.js';
import type { PlanHoldReason, SkuPlanMode } from './sku-plan.js';

export type Lang = 'uz' | 'ru' | 'en';
export type DeliveryType = 'FBO' | 'FBS' | 'DBS';
export type OrderStatus = 'new' | 'processing' | 'delivered' | 'canceled' | 'returned';
export type ExpenseCategory =
  | 'commission'
  | 'logistics'
  | 'marketing'
  | 'storage'
  /** Uzum yechib olish haqi (jadval bo'yicha 1% yoki shoshilinch 2,5%) — payout-fee.ts */
  | 'payout_fee'
  | 'tax'
  | 'salary'
  | 'other';

// ─────────────────────────── Umumiy javob konvertlari ───────────────────────────

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export interface Period {
  from: string; // ISO date (inclusive)
  to: string; // ISO date (inclusive)
}

export interface RangeQuery extends Partial<Period> {
  storeId?: string;
  page?: number;
  pageSize?: number;
  search?: string;
  sort?: string;
  order?: 'asc' | 'desc';
}

// ─────────────────────────── Auth ───────────────────────────

export interface AuthUser {
  id: string;
  telegramId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  photoUrl: string | null;
  phone: string | null;
  language: Lang;
  role: 'user' | 'admin';
  referralCode: string;
  createdAt: string;
}

export interface CompanySummary {
  id: string;
  name: string;
  taxRate: number;
  currency: string;
  onboarded: boolean;
  onboardStep: 'company' | 'tax' | 'api_key' | 'syncing' | 'done';
  role: 'owner' | 'manager' | 'viewer';
  /**
   * Ko'rinish shabloni (views.ts): null — rol ruxsat bergan hamma bo'lim.
   * Egasida doim null.
   */
  view: MemberView | null;
}

export interface SubscriptionSummary {
  plan: PlanId;
  status: 'active' | 'expired' | 'canceled' | 'pending';
  startedAt: string;
  expiresAt: string;
  daysLeft: number;
  autoRenew: boolean;
  isTrial: boolean;
}

export interface StoreSummary {
  id: string;
  title: string;
  uzumShopId: string | null;
  status: string;
  productsCount?: number;
}

export interface MeResponse {
  localAssistant?: boolean;
  user: AuthUser;
  company: CompanySummary | null;
  companies: CompanySummary[];
  subscription: SubscriptionSummary | null;
  stores: StoreSummary[];
  features: Record<FeatureId, FeatureAccess>;
  limits: {
    stores: number;
    cabinets: number;
    members: number;
    historyDays: number;
    used: { stores: number; cabinets: number; members: number };
  };
  sync: SyncStatus | null;
  unreadNotifications: number;
}

export interface TelegramAuthPayload {
  id: number | string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number | string;
  hash: string;
  /** referal kodi (havoladan) */
  ref?: string;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: AuthUser;
  isNewUser: boolean;
}

// ─────────────────────────── Uzum kabinet & sinxron ───────────────────────────

export interface UzumAccountSummary {
  id: string;
  label: string;
  keyHint: string | null;
  status: 'pending' | 'active' | 'invalid' | 'disabled';
  lastSyncAt: string | null;
  nextSyncAt: string | null;
  lastError: string | null;
  storesCount: number;
  createdAt: string;
}

export type SyncStepId =
  | 'queued'
  | 'auth'
  | 'shops'
  | 'products'
  | 'stocks'
  | 'orders'
  | 'finance'
  | 'returns'
  | 'reviews'
  | 'analytics'
  | 'done';

export interface SyncStatus {
  jobId: string | null;
  status: 'idle' | 'queued' | 'running' | 'done' | 'failed';
  progress: number; // 0..100
  step: SyncStepId;
  stepIndex: number;
  totalSteps: number;
  message: string | null;
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  /**
   * Taxminiy qolgan vaqt (sekund) — oldingi sinxronlarning haqiqiy
   * davomiyligidan. 0 — hali noma'lum (birinchi sinxron boshida).
   */
  etaSeconds: number;
  firstRun: boolean;
  /**
   * Oxirgi MUVAFFAQIYATLI sinxron (kompaniya kabinetlaridan eng yangisi).
   * `finishedAt` xato bilan tugagan jobda ham to'ladi — "ma'lumot qachon
   * yangilandi" degan savolga javob bermaydi (2026-10-22 da Uzum ishlamay
   * qolganda aynan shunday edi: job yiqilgan, ma'lumot esa eski).
   */
  lastSuccessAt: string | null;
  /** Eng yaqin rejali sinxron */
  nextSyncAt: string | null;
  /**
   * Saqlangan tarix chuqurligi va uni tarif chegarasigacha yuklash holati.
   * Kabinet ulanmagan bo'lsa yoki hisoblab bo'lmasa — null/yo'q.
   */
  history?: HistoryCoverage | null;
}

/**
 * Tarix qamrovi (backfill). Sinovda 60 kunlik tarix bilan ulangan kabinet
 * 365 kunlik tarifga o'tsa, yetishmagan oylar alohida, past ustuvorlikdagi
 * jarayonda yuklanadi — oddiy sinxronlarni kutdirmaydi (2026-10-24).
 */
export interface HistoryCoverage {
  /** Ma'lumot shu kundan beri to'liq (YYYY-MM-DD); null — hali to'liq sinxron bo'lmagan */
  from: string | null;
  /** Tarif ruxsat bergan tarix boshi (YYYY-MM-DD) */
  floor: string;
  /** Tarifdagi tarix chuqurligi, kun */
  planDays: number;
  /** Tarif ochgan, lekin hali yuklanmagan kunlar; 0 — tarix to'liq */
  missingDays: number;
  /** idle — jarayon yo'q · queued — navbatda · running — yuklanmoqda · done — yuklandi · failed — yuklab bo'lmadi */
  status: 'idle' | 'queued' | 'running' | 'done' | 'failed';
  /** 0..100 — yuklash davomida */
  progress: number;
  /** Taxminiy qolgan vaqt (s); 0 — hali noma'lum */
  etaSeconds: number;
  error: string | null;
  /** "Tarixni yuklash" tugmasi ma'noga egami (yetishmagan kun bor va jarayon ketmayapti) */
  canBackfill: boolean;
  /** Yuklash vaqtincha to'xtab turibdi — qachongacha (ISO) */
  pausedUntil: string | null;
  /** night — tungi tinch soatlar · budget — Uzum so'rovlari soatlik chegarasi · retry — vaqtinchalik xatodan keyin kutish */
  pauseReason: 'night' | 'budget' | 'retry' | null;
  /** Eski birinchi sinxron Uzum chegarasida kesilgan bo'lishi mumkin — tarixda bo'shliq ehtimoli */
  suspectGap: boolean;
  /** "Tarixni qayta tekshirish" (butun tarif oralig'ini qayta o'qish) mumkinmi */
  canRescan: boolean;
}

// ─────────────────────────── Dashboard ───────────────────────────

export interface MetricValue {
  value: number;
  /** oldingi shu davrga nisbatan % o'zgarish */
  deltaPct: number | null;
  previous: number | null;
}

export interface DashboardResponse {
  period: Period;
  currency: string;
  revenue: MetricValue;
  payout: MetricValue;
  /**
   * Sof foyda — BARCHA xarajatdan keyin: komissiya, mijozga yetkazish, tannarx,
   * soliq VA davr xarajatlari (omborga logistika, reklama, saqlash, sotuvchining
   * o'z xarajatlari). Marja va ROI ham shundan hisoblanadi.
   */
  netProfit: MetricValue;
  /**
   * Sotilgan tovarlar bo'yicha foyda — davr xarajatlaridan OLDIN
   * (`netProfit + expenses.periodOnly`). Buyurtma va mahsulot darajasidagi
   * foyda shu ma'noda: davr xarajatini alohida buyurtmaga bog'lab bo'lmaydi.
   */
  itemProfit: number;
  margin: MetricValue;
  roi: MetricValue;
  ordersCount: MetricValue;
  unitsSold: MetricValue;
  avgCheck: MetricValue;
  buyoutRate: MetricValue;
  returnsRate: MetricValue;
  paidYesterday: number;
  expectedToday: number;
  /**
   * Uzum kabinetidagi "Umumiy balans" — hisobda to'plangan va hali yechib
   * olinmagan pul: sotuv − komissiya − Uzum ushlagan xizmat to'lovlari.
   * Foyda ko'rsatkichlari bilan solishtirilmaydi: foyda tannarxni ham
   * ayiradi, balans esa yo'q.
   */
  uzumBalance: number;
  paidOrdersYesterday: number;
  expectedOrdersToday: number;
  expenses: {
    commission: number;
    logistics: number;
    marketing: number;
    storage: number;
    /** Uzum yechib olish haqi — reklama emas, alohida (2026-11-14) */
    payout_fee: number;
    tax: number;
    other: number;
    total: number;
    /**
     * Davr xarajatlari (omborga logistika, reklama, saqlash, yechib olish haqi, boshqa) —
     * `itemProfit` dan ayirilib `netProfit` chiqadi. Komissiya va mijozga
     * yetkazish buyurtmaning o'zida ayrilgani uchun bu yerga kirmaydi.
     */
    periodOnly: number;
  };
  series: TimeSeriesPoint[];
  /**
   * Taqqoslash davri (`comparePeriod`, rejimi `?compare=`) kunma-kun, `series`
   * bilan o'sha ta'rifda (foyda davr xarajatlaridan keyin). Indeks bo'yicha
   * tekislangan: i-nuqta taqqoslash davrining i-kuni, `date` — o'sha haqiqiy
   * sana. 'prev' rejimida uzunligi joriy davr bilan teng; 'prevMonth' /
   * 'prevYear' da qisqa yoki uzun bo'lishi mumkin (fevral ↔ mart). Joriy
   * seriya bugun bilan tugasa ham bu davrning to'liq uzunligida — yig'indisi
   * KPI'lardagi `previous` bilan teng. Oldingi davr saqlangan tarixdan (tarif
   * chuqurligi, birinchi sinxron) tashqarida bo'lsa null: nol chiziq "o'sish"
   * deb o'qilmasin.
   */
  previousSeries?: TimeSeriesPoint[] | null;
  /** `previousSeries` qaysi kunlar (= KPI o'zgarishlari qaysi davrga nisbatan); taqqoslab bo'lmasa null */
  comparePeriod?: Period | null;
  storesBreakdown: { storeId: string; title: string; revenue: number; orders: number }[];
  topProducts: TopProductRow[];
  insights: Insight[];
  stockValue: { units: number; amount: number; fbo: number; fbs: number };
  /** ABC mini-karta; tarifda ABC tahlil to'liq bo'lmasa null */
  abc?: DashboardAbc | null;
  /** Dinamika do'konlar kesimida; bitta do'kon tanlangan bo'lsa null */
  storeSeries?: DashboardStoreSeries | null;
}

export interface TimeSeriesPoint {
  date: string;
  revenue: number;
  profit: number;
  orders: number;
  units: number;
  payout?: number;
  returns?: number;
}

export interface TopProductRow {
  skuId: string;
  sku: string;
  /** SKU nomi — ko'pincha faqat variant («ЧЕРН», «БЕЛЫЙ») */
  title: string;
  /** Mahsulot nomi: ikki xil tovarning bir xil nomli variantlarini ajratadi */
  productTitle?: string;
  imageUrl: string | null;
  revenue: number;
  profit: number;
  units: number;
  share: number;
  margin: number;
  /** Mahsulot sahifasiga o'tish uchun */
  productId?: string;
  /** Hozirgi qoldiq (barcha omborlar, dona) */
  stock?: number;
  /** Qoldiq necha kunga yetadi — Rejalashtiruvchi (yetkazish muddati bilan); sotuv yo'q — null */
  daysLeft?: number | null;
  /** Qoldiqlar sahifasidagi nishonning o'zi (planStockStatus) */
  stockStatus?: 'critical' | 'low' | 'ok' | 'excess' | 'dead';
  /** Oyiga potensial sotuv, dona: kunlik sur'at × 30 ("Sotuv va qoldiq" bilan bir xil) */
  monthPotential?: number;
}

/** Boshqaruv panelidagi ABC mini-karta — bitta rejim (tushum yoki foyda) bo'yicha */
export interface DashboardAbcMode {
  /** Jami: tushum yoki IJOBIY foydalar yig'indisi, so'm */
  total: number;
  groups: { group: 'A' | 'B' | 'C'; skuCount: number; value: number; share: number }[];
  /** A guruhining yetakchilari (5 tagacha) */
  leaders: {
    skuId: string;
    sku: string;
    title: string;
    productTitle?: string;
    imageUrl: string | null;
    value: number;
    share: number;
  }[];
}

export interface DashboardAbc {
  revenue: DashboardAbcMode;
  /** Pulni ko'rmaydigan ko'rinish shablonida null */
  profit: DashboardAbcMode | null;
}

/** Dinamika grafigi do'konlar kesimida (faqat 2+ do'kon tanlanganda) */
export interface DashboardStoreSeries {
  /** Tushum bo'yicha eng katta 7 do'kon, qolgani bitta "Boshqa" (storeId = null) */
  stores: { storeId: string | null; title: string; revenue: number }[];
  /** `series` bilan bir xil kunlar; massivlar `stores` tartibida */
  points: { date: string; revenue: number[]; orders: number[]; units: number[] }[];
}

export interface Insight {
  id: string;
  level: 'info' | 'success' | 'warning' | 'danger';
  title: string;
  body: string;
  /** UI'da bosilganda o'tadigan sahifa */
  link?: string;
  metric?: string;
}

/**
 * GET /analytics/cost-coverage — tanlangan davrda sotilgan donalarning
 * qanchasida tannarx bor. Foyda faqat shu ulushda ishonchli: tannarxsiz
 * pozitsiyada cogs = 0, ya'ni foyda shu tovarlar tannarxicha ortiq chiqadi.
 *
 * "Sotilgan" — Boshqaruv paneli foydasi bilan bir xil qoida: davr buyurtma
 * sanasi bo'yicha, bekor qilingan va qaytgan pozitsiyalar kirmaydi
 * (`soldUnits` = `DashboardResponse.unitsSold`, `revenue` = `revenue`).
 */
export interface CostCoverageResponse {
  period: Period;
  /** Davrda sotilgan dona */
  soldUnits: number;
  /** Shulardan tannarxsiz sotilgani (pozitsiyadagi tannarx 0) */
  unitsNoCost: number;
  /** Sotuv tushumi, so'm */
  revenue: number;
  /** Tannarxsiz sotilgan donalar tushumi, so'm */
  revenueNoCost: number;
  /** Tannarxsiz sotilgan SKU'lar soni (katalogga bog'lanmagan pozitsiyalar sanalmaydi) */
  skusNoCost: number;
  /**
   * Tannarxi bor donalar ulushi, % — bir xonagacha PASTGA yaxlitlangan:
   * bitta dona tannarxsiz bo'lsa ham 100 chiqmaydi. Sotuv bo'lmasa 100.
   */
  pct: number;
  /**
   * Foyda taxminan shuncha ortiq ko'rinadi, so'm: tannarxi bor sotuvlardagi
   * tannarx/tushum nisbati × tannarxsiz tushum. Taxmin uchun asos bo'lmasa
   * (davrda tannarxi bor sotuv yo'q) — null.
   */
  estMissingCogs: number | null;
}

// ─────────────────────────── Sotuv tahlili ───────────────────────────

export interface HourlyPoint {
  hour: number; // 0..23
  orders: number;
  revenue: number;
}

export interface OrderRow {
  id: string;
  uzumOrderId: string | null;
  status: OrderStatus;
  deliveryType: DeliveryType;
  orderedAt: string;
  buyerCity: string | null;
  title: string;
  sku: string | null;
  imageUrl: string | null;
  qty: number;
  purchasePrice: number;
  sellPrice: number;
  revenue: number;
  commission: number;
  logistics: number;
  payout: number;
  netProfit: number;
  margin: number;
  /**
   * O'z xaridi — sotuvchi o'zi sotib olgan. Buyurtmalar soniga kiradi,
   * tushum, foyda va marjaga kirmaydi. Satrdagi raqamlar o'zgarmaydi
   * (buyurtmaning haqiqiy hisobi), faqat jami ko'rsatkichlarga qo'shilmaydi.
   */
  selfPurchase: boolean;
}

export interface SalesAnalyticsResponse {
  period: Period;
  /** Davrdagi jami tushum (filtr qo'llangan) */
  revenue: number;
  /** Davrdagi jami sof foyda (filtr qo'llangan) */
  netProfit: number;
  /**
   * BUYURTMALAR SONI — Uzum usulida (order-count.ts): xariddagi har bir
   * mahsulot alohida buyurtma; bekor qilinmagan va qaytarilmaganlari (filtr
   * qo'llangan). Yangi buyurtma darhol sanaladi va xaridor olib ketgach ham
   * sanoqda qoladi; bekor bo'lsa yoki qaytarilsa — sanoqdan chiqadi.
   * Sahifadagi barcha kesimlar (soat, hafta kuni, yetkazish turi, shahar) shu sanoqda.
   */
  ordersActive: number;
  /** `ordersActive` ichidagi o'z xaridlari — tushum va foydaga kirmagan */
  ordersSelf: number;
  /** Tirik XARIDLAR (cheklar) soni, o'z xaridlarisiz — o'rtacha chekning maxraji */
  checks: number;
  /** Sanoqqa kirmagan: butunlay bekor qilingan buyurtmalar */
  ordersCanceled: number;
  /** Sanoqqa kirmagan: butunlay qaytarilgan buyurtmalar */
  ordersReturned: number;
  hourly: HourlyPoint[];
  /** Davrdagi BARCHA buyurtmalar, bekor va qaytarilganlari bilan (filtrsiz) */
  totalOrders: number;
  orders: Paginated<OrderRow>;
  byDeliveryType: { type: DeliveryType; orders: number; revenue: number }[];
  byCity: { city: string; orders: number; revenue: number }[];
  byWeekday: { weekday: number; orders: number; revenue: number }[];
}

// ─────────────────────────── Sotuv voronkasi ───────────────────────────

/**
 * Buyurtma qilingan dona to'rt holatdan biriga tushadi (yig'indisi = ordered):
 * sotildi (xaridor qabul qildi), yo'lda (hali qabul qilmadi), bekor, qaytdi.
 * Ilgari `inTransit` yo'q edi va yo'ldagi dona "sotildi" ga qo'shilardi —
 * sotib olish foizi sun'iy ~90% chiqardi (2026-10-24).
 */
export type FunnelStepId = 'ordered' | 'sold' | 'inTransit' | 'canceled' | 'returned';

export interface FunnelStep {
  id: FunnelStepId;
  /** Dona */
  value: number;
  /** So'm */
  amount: number;
  /**
   * Taqqoslash davri (`FunnelResponse.previous`, rejimi `?compare=`) — TENG
   * YOSHDA: sotildi/yo'lda bo'linishi o'sha davr hozirgi davr yoshida bo'lgan
   * paytdagi holat (hozir − ikki davr boshlari orasidagi farq; 'prev' da bu
   * davr uzunligi, 'prevMonth' / 'prevYear' da bir oy / yil). Ilgari yakuniy
   * holat olinardi va "Sotildi" o'zgarishi sun'iy tushardi (2026-10-24).
   * Bekor/qaytgan esa yakuniy holat bo'yicha.
   *
   * null — taqqoslash davri saqlangan tarixdan tashqarida (`FunnelResponse.comparePeriod`
   * null): u yerdagi nol "sotuv bo'lmagan" emas, "ma'lumot yo'q" degani.
   */
  prevValue: number | null;
  prevAmount: number | null;
  /** Taqqoslash davriga nisbatan o'zgarish, %; taqqoslab bo'lmasa null */
  deltaPct: number | null;
  /** Buyurtma qilingan donalardagi ulushi, % */
  conversion: number | null;
}

/**
 * Yo'qotish voronkasining to'rt bosqichi — har birida dona kamayadi:
 *   ordered  — buyurtma qilindi;
 *   shipped  — bekor qilinmadi (jo'natildi) = buyurtma − bekor qilingan;
 *   received — xaridor qabul qildi = jo'natilgan − hali yo'ldagi;
 *   kept     — qaytarilmadi (sotildi) = qabul qilingan − qaytgan.
 * Yo'ldagi dona "shipped" da bor, "received" da yo'q: u na sotilgan, na
 * yo'qotilgan, shuning uchun bu ikki bosqich orasidagi farq yo'qotish emas —
 * natija kutilmoqda. "received" ga qaytganlar ham kiradi: Uzum topshirish
 * punktida olinmaganini va olib qaytarilganini ajratmaydi (services/returns.ts).
 */
export type FunnelStageId = 'ordered' | 'shipped' | 'received' | 'kept';

/** Oldingi bosqichdan shu bosqichgacha ajralgan qism */
export interface FunnelStageDrop {
  /**
   * `steps` dagi mos holat — o'zgarish foizi va oldingi qiymat o'sha yerda.
   * canceled, returned — yo'qotish; inTransit — hali natija yo'q.
   */
  id: Extract<FunnelStepId, 'canceled' | 'inTransit' | 'returned'>;
  units: number;
  amount: number;
  /**
   * Oldingi bosqich donasidan, %. Bekor qilishda bu bekor qilish ulushi
   * (÷ buyurtma qilingan), qaytarishda — qaytarish ulushi (÷ xaridor qabul
   * qilgan + qaytgan): Boshqaruv panelidagi karta bilan aynan bir xil ta'rif.
   * Oldingi bosqichda dona bo'lmasa null.
   */
  rate: number | null;
}

export interface FunnelStage {
  id: FunnelStageId;
  units: number;
  /** So'm; bosqichlar ayirmasi `drop.amount` ga aynan teng */
  amount: number;
  /** Buyurtma qilingan donadan, %; buyurtma bo'lmasa null */
  share: number | null;
  /** Oldingi bosqichdan ajralgan qism; birinchi bosqichda null */
  drop: FunnelStageDrop | null;
}

/** Yo'qotilgan qiymat — bekor qilingan va qaytgan donalar (yo'ldagilar kirmaydi) */
export interface FunnelLost {
  units: number;
  /** Yo'qotilgan tushum: sotuv narxi × dona (bekor + qaytgan) */
  amount: number;
  /** Buyurtmalar summasidagi ulushi, %; buyurtma bo'lmasa null */
  share: number | null;
  /**
   * Yo'qotilgan foyda — shu donalar sotilganda keltirgan bo'lardi: har SKU
   * uchun shu davrdagi tirik (bekor qilinmagan, qaytmagan) donalarining
   * o'rtacha sof foydasi × yo'qotilgan dona. Yo'qotilgan dona bo'lmasa 0; bor-u,
   * bittasi ham baholanmasa null. Qaytarish bilan bog'liq qo'shimcha xarajat
   * (bo'lsa) bu yerga kirmaydi.
   */
  profit: number | null;
  /** Foydasi baholanmagan dona: davrda shu SKU'ning tirik donasi yo'q yoki SKU noma'lum */
  unpricedUnits: number;
  /** O'sha donalarning tushumi — yo'qotilgan tushumga kirgan, foydaga kirmagan */
  unpricedAmount: number;
  /** Taqqoslash davri (yakuniy holat); taqqoslab bo'lmasa null */
  prevAmount: number | null;
  prevProfit: number | null;
  amountDeltaPct: number | null;
  profitDeltaPct: number | null;
}

/** Bekor qilish yoki qaytarish sababi — dona va so'mda */
export interface FunnelReason {
  /**
   * Uzum bergan asl matn; null — sabab ko'rsatilmagan (bo'sh yoki "Клиент не
   * указал причину" — services/returns.ts `realReason` qoidasi)
   */
  raw: string | null;
  units: number;
  amount: number;
  /** Shu turdagi (bekor yoki qaytgan) yo'qotilgan summadagi ulushi, % */
  share: number;
}

export interface FunnelProductRow {
  skuId: string;
  sku: string;
  title: string;
  imageUrl: string | null;
  /** Buyurtma qilingan DONA (buyurtmalar soni emas) */
  ordered: number;
  orderedAmount: number;
  /** Xaridor qabul qilgan dona (buyurtmada `deliveredAt` bor) */
  sold: number;
  soldAmount: number;
  /** Hali yo'ldagi dona — sotilgan ham, yo'qotilgan ham emas */
  inTransit: number;
  canceled: number;
  returned: number;
  /** Yakunlangan dona: sotildi + bekor + qaytdi (yo'ldagilar kirmaydi) */
  completed: number;
  /**
   * Sotib olish foizi: sotildi / yakunlangan. Yakunlangani bo'lmasa `null`
   * ("—"): hammasi yo'lda bo'lgan tovar "0% sotib olindi" emas.
   */
  buyoutRate: number | null;
  /** Bitta dona uchun o'rtacha narx */
  avgPrice: number;
  /** Sotilgan summadagi ulushi, % */
  share: number;
  /**
   * Taqqoslash davriga nisbatan, % — teng yoshda (`FunnelStep.prevValue`
   * dagi kabi); taqqoslab bo'lmasa (`comparePeriod` null) hammasi null
   */
  deltas: {
    ordered: number | null;
    sold: number | null;
    soldAmount: number | null;
    buyoutRate: number | null;
  };
}

export interface FunnelResponse {
  period: Period;
  previous: Period;
  currency: string;
  steps: FunnelStep[];
  totals: {
    /**
     * Buyurtmalar soni (alohida `orderId`). Qolgan sanoqlar DONA: ilgari
     * "Buyurtma qilindi" yorlig'i ostida dona ko'rsatilardi (2026-10-24).
     */
    orders: number;
    /** Buyurtmalar sonining taqqoslash davriga nisbatan o'zgarishi, % */
    ordersDeltaPct: number | null;
    ordered: number;
    orderedAmount: number;
    sold: number;
    soldAmount: number;
    inTransit: number;
    inTransitAmount: number;
    canceled: number;
    returned: number;
    canceledAmount: number;
    /** Qaytgan dona summasi: sotuv narxi × qaytgan dona (ilgari doim 0 edi) */
    returnedAmount: number;
    /** Yakunlangan dona: sotildi + bekor + qaytdi */
    completed: number;
    /** Yakunlangan donaning buyurtma qilingandagi ulushi, %; buyurtma bo'lmasa null */
    completedPct: number | null;
    /** Sotib olish foizi: sotildi / yakunlangan; yakunlangani bo'lmasa `null` */
    buyoutRate: number | null;
    /**
     * Sotib olish foizi DASTLABKI: buyurtma qilingan donaning 95% idan kami
     * yakunlangan — yo'ldagilar yetib borgach (yoki bekor bo'lgach) foiz
     * o'zgaradi. Foizning o'zi bo'lmasa (`buyoutRate` null) — false.
     */
    preliminary: boolean;
    avgPrice: number;
  };
  /**
   * Taqqoslanadigan davr — `previous` ning o'zi, agar u taqqoslashga yaroqli
   * bo'lsa (services/pnl.ts comparablePeriod). null — taqqoslash davri
   * saqlangan tarixdan tashqarida: barcha o'zgarish va oldingi qiymatlar null
   * ("—"), qisman oyna yolg'on o'sish ko'rsatmasin.
   */
  comparePeriod: Period | null;
  /** Yo'qotish voronkasi — 4 bosqich, `FunnelStageId` tartibida */
  stages: FunnelStage[];
  lost: FunnelLost;
  /** Sabablar so'mda: haqiqiy sabablar summa bo'yicha kamayib, sababsizi (raw null) oxirida */
  reasons: { canceled: FunnelReason[]; returned: FunnelReason[] };
  /** Kunlik DONA; sold + inTransit + canceled + returned = ordered */
  daily: { date: string; ordered: number; sold: number; inTransit: number; canceled: number; returned: number }[];
  rows: FunnelProductRow[];
  /** Uzum API bermaydigan bosqichlar (namoyish, kartochka ochish, savatga qo'shish) */
  missingSteps: string[];
}

// ─────────────────────────── Sotuv va qoldiq ───────────────────────────

export interface SalesStockRow {
  skuId: string;
  sku: string;
  title: string;
  storeTitle: string;
  imageUrl: string | null;
  sold: number;
  stockFbo: number;
  stockFbs: number;
  stockOwn: number;
  revenue: number;
  payout: number;
  netProfit: number;
  /** Kunlik sotuv — Rejalashtiruvchi tezligi (tugab turgan kunlarsiz); rejada yo'q SKU'da 30 kunlik o'rtacha (StockRow bilan bir xil) */
  avgDaily: number;
  /** Qoldiq (yo'ldagisi bilan) necha kunga yetadi — Rejalashtiruvchi hisobi */
  daysLeft: number | null;
  /** Oyiga potentsial sotuv (dona): `avgDaily` × 30 */
  monthPotential: number;
  /** Qoldiqlar sahifasidagi nishonning o'zi: critical/low — Rejalashtiruvchidan (yetkazish muddati bilan) */
  status: 'critical' | 'low' | 'ok' | 'excess' | 'dead';
}

export interface SalesStockResponse {
  period: Period;
  totals: {
    sold: number;
    inStock: number;
    revenue: number;
    payout: number;
    netProfit: number;
    skuCount: number;
    /**
     * Holatlar soni — qidiruvga mos barcha SKU bo'yicha, holat filtridan
     * oldin. Filtr tanlanganda ham o'zgarmaydi (tasma va tugmalar shundan).
     */
    statusCounts: Record<SalesStockRow['status'], number>;
    /**
     * Ro'yxatdagi (qidiruv va holat filtridan keyin, BARCHA sahifalar) eng
     * katta SKU tushumi — tushum chizig'ining miqyosi. Ilgari mijoz uni joriy
     * 50 qatordan olardi: har sahifaning birinchi qatori to'liq chiziq olardi
     * (2026-10-24).
     */
    maxRevenue: number;
  };
  rows: Paginated<SalesStockRow>;
}

// ─────────────────────────── Mahsulotlar ───────────────────────────

export interface ProductCardSku {
  id: string;
  sku: string;
  title: string;
  price: number;
  /**
   * SOF sotib olish narxi — foydalanuvchi tahrirlaydigan maydon.
   * Qo'shimcha xarajat (`extraCost`) bu yerga QO'SHILMAYDI: ilgari
   * birlashtirilgan qiymat qaytarilar va tahrir oynasiga ham o'sha tushar edi,
   * saqlanganda esa qo'shimcha xarajat tannarxga qo'shilib ketardi —
   * har tahrirda tannarx o'z-o'zidan o'sib borardi.
   */
  purchasePrice: number;
  /** Qadoq, marker va boshqa qo'shimcha xarajat (bir dona uchun) */
  extraCost: number;
  /** `purchasePrice + extraCost` — ko'rsatish uchun to'liq tannarx */
  totalCost: number;
  stockFbo: number;
  stockFbs: number;
  stockOwn: number;
  sold: number;
  revenue: number;
  profit: number;
  /** Reja rejimi: avtomatik, pauza, endi olinmaydi, mavsumiy (shared sku-plan.ts) */
  planMode: SkuPlanMode;
  /** pause: shu kuni o'zi qaytadi; null — muddatsiz */
  pauseUntil: string | null;
  /** seasonal: sotiladigan oylar (1..12) */
  seasonMonths: number[];
}

export interface ProductCard {
  id: string;
  uzumProductId: string | null;
  title: string;
  category: string | null;
  imageUrl: string | null;
  status: string;
  rating: number;
  reviewsCount: number;
  skuCount: number;
  /**
   * JORIY narx — katalogdagi eng arzon SKU narxi (aksiyada bo'lsa aksiya narxi).
   *
   * Ilgari bu yerda davr bo'yicha o'rtacha sotilgan narx turardi va joriy narx
   * uning ostida "eski narx"dek chizib ko'rsatilardi: 59 000 ga sotilayotgan
   * tovar "44 333, 59 000 dan −25%" bo'lib chiqardi. O'rtacha endi alohida
   * maydonda (`avgSoldPrice`) va o'z nomi bilan ko'rsatiladi.
   */
  minPrice: number;
  /** Chegirmadan OLDINGI narx; chegirma bo'lmasa 0 */
  listPrice: number;
  /** Davr ichida xaridorlar haqiqatda to'lagan o'rtacha narx (tushum / dona); sotuv bo'lmasa 0 */
  avgSoldPrice: number;
  /** Faol aksiya — nomi va tugash sanasi (ISO) */
  promo: { name: string; endsAt: string | null } | null;
  sold: number;
  returns: number;
  revenue: number;
  profit: number;
  roi: number;
  margin: number;
  /**
   * Xarid foizi, %: xaridor qabul qilgan dona ÷ (qabul qilingan + bekor + qaytgan).
   * Faqat davrdagi YAKUNLANGAN pozitsiyalar — yo'ldagilar kirmaydi. Yakunlangani
   * bo'lmasa `null` ("—"), 0% emas.
   *
   * Ilgari bu o'rinda `conversion` turardi — bozor o'rtachasi (2,5%) va
   * reytingdan to'qilgan "konversiya". Seller API ko'rishlarni bermaydi, demak
   * u raqam haqiqiy emas edi (2026-10-24).
   */
  buyoutRate: number | null;
  /** Xaridor qabul qilgan dona (Order.deliveredAt bor, bekor/qaytmagan) */
  buyoutUnits: number;
  /** Xarid foizi asosi — yakunlangan dona: qabul qilingan + bekor + qaytgan */
  completedUnits: number;
  /** Hali yo'ldagi dona (xaridor qabul qilmagan) — xarid foiziga kirmaydi */
  transitUnits: number;
  stockFbo: number;
  stockFbs: number;
  stockOwn: number;
  /** Eng tez tugaydigan sotiladigan SKU qoldig'i (yo'ldagisi bilan) necha kunga yetadi — `plan.daysLeft` */
  daysLeft: number | null;
  /** Sotib olish kerak, dona (SKU'lar yig'indisi) — `plan.reorderQty`, Rejalashtiruvchi bilan bir xil */
  needOrder: number;
  /** Rejalashtiruvchi xulosasi (services/plan.ts); arxivdagi mahsulotda yo'q */
  plan?: StockPlanSummary;
  /** Kartochkadagi belgilar (Tannarxsiz, Kam qoldiq, Nolikvid…) — server hisoblaydi */
  flags?: ProductCardFlag[];
  /** Arxivdagi tovar SavdoIQ'da o'chirilgan — ro'yxatlarda va tannarxda ko'rinmaydi */
  hidden: boolean;
  skus: ProductCardSku[];
}

/**
 * Mahsulot kartochkasidagi belgi — server qoidasi (apps/api routes/products.ts
 * `cardFlags`), sayt faqat chizadi:
 *   noCost   — sotuvdagi (yoki davrda sotilgan) variantlardan birining tannarxi kiritilmagan;
 *   lowStock — Rejalashtiruvchida "Kritik": bugun buyurtma berilsa ham tovar kelguncha tugaydi;
 *   illiquid — qoldiq bor, 30 kun sotuv yo'q va tovar katalogda 30 kundan beri (Nolikvid sahifasi bilan bir xil chegara);
 *   excess   — eng tez tugaydigan variant ham 90 kundan ortiqqa yetadi (STOCK_THRESHOLDS.excess);
 *   loss     — davrda sotuv bor, sof foyda manfiy.
 */
export type ProductCardFlag = 'noCost' | 'lowStock' | 'illiquid' | 'excess' | 'loss';

/**
 * Mahsulot sahifasidagi "Sifat" kartasi (GET /products/:id `quality`).
 * Qaytarish — "Qaytarishlar" sahifasi va Boshqaruv panelidagi kartadagi
 * AYNAN o'sha ta'rif (apps/api services/returns.ts splitLine, realReason,
 * returnsRate), faqat shu mahsulot SKU'lari bo'yicha va tanlangan davrda.
 */
export interface ProductQualityStats {
  /** Davrda xaridor qaytargan dona (bekor qilinganlar kirmaydi) */
  returnedUnits: number;
  /** Davrda bekor qilingan dona */
  canceledUnits: number;
  /** Xaridor qabul qilgan dona — qaytarish ulushining asosi */
  handedUnits: number;
  /** Qaytarish ulushi, %: qaytgan ÷ (qabul qilingan + qaytgan) */
  returnRate: number;
  /** Eng ko'p qaytarish sababi (asl matn; "sabab ko'rsatilmagan" kirmaydi); bo'lmasa null */
  topReason: { raw: string; qty: number; share: number } | null;
  /** 1–2 yulduzli sharhlar (barcha vaqt — Uzum sharhlari davrga bog'lanmaydi) */
  negativeReviews: number;
}

export interface ProductsResponse {
  totals: {
    products: number;
    skus: number;
    inStock: number;
    needOrder: number;
    storageCostPerDay: number;
    /** O'chirilgan (yashirilgan) tovarlar soni — qidiruv hisobga olingan */
    hidden: number;
  };
  /**
   * "Buyurtma kerak" va "yetadi" shu muddatlar bilan hisoblangan — kompaniya
   * sozlamasi (Rejalashtiruvchi) yoki so'rovdagi aniq ?cover=. Sahifa
   * zaxira davrini o'zi tanlamaydi: Mahsulotlar va Rejalashtiruvchi bir xil
   * son ko'rsatsin (2026-10-24).
   */
  planner?: PlannerSettings;
  items: Paginated<ProductCard>;
}

// ─────────────────────────── Mahsulot foydasi ───────────────────────────

/**
 * Bitta mahsulotning pul oqimi davr bo'yicha: tushumdan sof foydagacha.
 *
 * Zanjir yopiladi:
 *   tushum − komissiya − yetkazish = chiqarishga (Uzum to'laydigan pul)
 *   chiqarishga − tannarx − qo'shimcha − soliq − reklama = sof foyda
 * Bekor qilingan va qaytarilgan sotuvlar kirmaydi.
 */
export interface ProductProfitMoney {
  revenue: number;
  commission: number;
  logistics: number;
  /** Uzum "yechib olish uchun" beradigan summa */
  payout: number;
  /** Tovar tannarxi (sotib olish narxi × dona) */
  cogs: number;
  /** Bir donaga qo'shimcha xarajat (qadoq, marker) × dona */
  otherCost: number;
  tax: number;
  /** Shu mahsulotning reklama to'lovi (buyurtmalarni ko'paytirish) */
  ads: number;
  storage: number;
  netProfit: number;
}

/**
 * Xarid foizi — Sotuv voronkasi bilan AYNAN bir xil ta'rif (routes/funnel.ts,
 * services/returns.ts splitLine): xaridor qabul qilgan dona ÷ yakunlangan dona
 * (qabul qilingan + bekor qilingan + qaytgan). Yo'ldagi dona foizga kirmaydi;
 * yakunlangani bo'lmasa `buyoutRate` null ("—") — "0%" sotuvchini "hech kim
 * olmadi" deb chalg'itardi. Maydon nomlari ProductCard'dagi bilan bir xil —
 * saytdagi `useBuyout` ikkalasini ham bir xil o'qiydi.
 */
export interface ProductProfitBuyout {
  buyoutRate: number | null;
  /** Xaridor qabul qilgan dona */
  buyoutUnits: number;
  /** Yakunlangan dona: qabul qilingan + bekor + qaytgan */
  completedUnits: number;
  /** Hali yo'ldagi dona — foizga kirmaydi */
  transitUnits: number;
}

/**
 * Mahsulotning muammo belgisi. Server hisoblaydi (services/product-profit.ts):
 * sahifadagi bo'limlar (tablar), ularning sanog'i, Excel'dagi "Muammo" ustuni
 * va "E‘tibor talab qiladi" kartalari bitta qoidadan chiqadi. Chegaralar
 * javobdagi `thresholds` da.
 *   loss      — sof foyda manfiy (reklama ayirilgandan keyin);
 *   lowMargin — sotuv bor, zarar yo'q, lekin marja `thresholds.lowMargin` dan past;
 *   noCost    — sotilgan variantlardan kamida birining tannarxi kiritilmagan;
 *   lowBuyout — xarid foizi do'kon o'rtachasidan kamida `thresholds.buyoutGap`
 *               p.p. past (kamida `thresholds.buyoutMinCompleted` yakunlangan dona).
 */
export type ProductProfitFlag = 'loss' | 'lowMargin' | 'noCost' | 'lowBuyout';

/** Mahsulotning bitta SKU varianti (rang, o'lcham) — jadvalda qator ochilganda */
export interface ProductProfitVariant extends ProductProfitBuyout {
  skuId: string;
  /** Sotuvchi SKU kodi */
  sku: string;
  /** SKU'ning to'liq nomi */
  title: string;
  /** Variant qismi (rang, o'lcham); SKU nomi mahsulot nomini takrorlasa null */
  variant: string | null;
  /** Sotilgan dona (bekor va qaytarilganlarsiz) */
  units: number;
  revenue: number;
  /** Tannarx (sotib olish narxi × dona); sotuv bor-u 0 bo'lsa — kiritilmagan */
  cogs: number;
  /** Reklama ayirilgan sof foyda */
  netProfit: number;
  /** Bir donaga sof foyda; sotuv bo'lmasa 0 */
  perUnitProfit: number;
  margin: number;
  /** Variantning o'z belgilari — mahsulotnikidek qoida (noCost — aynan shu variant tannarxsiz) */
  flags: ProductProfitFlag[];
  /** Qidiruv uchun (shared search.ts): shtrix-kod va Uzum SKU ID */
  barcode?: string | null;
  uzumSkuId?: string | null;
}

export interface ProductProfitRow extends ProductProfitMoney, ProductProfitBuyout {
  /** Ichki mahsulot id'si — tafsilot sahifasiga havola */
  productId: string;
  /** Uzum mahsulot ID'si — qidiruv uchun (kartochkadagi "ID: 701009") */
  uzumProductId?: string | null;
  title: string;
  category: string | null;
  imageUrl: string | null;
  /** Sotuvchi katalogdan yashirgan mahsulot — puli baribir hisobda */
  hidden: boolean;
  skuCount: number;
  /** Sotilgan dona (bekor va qaytarilganlarsiz) */
  units: number;
  orders: number;
  returns: number;
  margin: number;
  /** Sof foyda ÷ (tannarx + qo'shimcha), % */
  roi: number;
  /** Bir donaga: shu davrdagi o'rtacha (jami ÷ dona); sotuv bo'lmasa 0 */
  perUnit: ProductProfitMoney;
  /** Muammo belgilari — bo'limlar, ularning sanog'i va eksport shundan */
  flags: ProductProfitFlag[];
  /**
   * Davrda harakati bo'lgan SKU variantlari, sof foyda bo'yicha kamayish
   * tartibida. Pul maydonlari variantlarniki yig'indisiga so'mgacha teng.
   */
  variants: ProductProfitVariant[];
}

interface ProductProfitAttentionOf<K extends string, V> {
  kind: K;
  productId: string;
  /**
   * Matn uchun raqamlar: so'm — butun, foiz — 2 xonagacha, dona. Matnning
   * o'zi saytda i18n'dan yig'iladi (uch tilda). `impact` — kartalar shu pul
   * ta'siri (so'm) bo'yicha tartiblangan.
   */
  values: V & { impact: number };
}

/**
 * "E‘tibor talab qiladi" kartasi. `more` — shu muammoli yana nechta mahsulot
 * bor (bo'limda ko'rinadi).
 */
export type ProductProfitAttention =
  /** Eng katta sof foyda — tannarxi to'liq, reklama ayirilgan; `share` — foydali mahsulotlar foydasidagi ulushi, % */
  | ProductProfitAttentionOf<'profitLeader', { netProfit: number; margin: number; share: number }>
  /** Eng ko'p sotilgan (dona); `share` — sotilgan donalardagi ulushi, % */
  | ProductProfitAttentionOf<'topSeller', { units: number; share: number; perUnit: number }>
  /** Xarid foizi do'kon o'rtachasidan past; `lost` — bekor qilingan va qaytgan dona */
  | ProductProfitAttentionOf<'lowBuyout', { rate: number; storeRate: number; gap: number; lost: number; more: number }>
  /** Sotuv bor, lekin marja deyarli nol */
  | ProductProfitAttentionOf<'checkEconomics', { margin: number; revenue: number; perUnit: number; more: number }>
  /** Tannarxsiz sotilgan dona va ularning tushumi; `skus` — tannarxsiz variantlar */
  | ProductProfitAttentionOf<'noCost', { units: number; revenue: number; skus: number; more: number }>
  /** Zarar (manfiy); `ads` — shu mahsulot reklamasi */
  | ProductProfitAttentionOf<'lossMaker', { netProfit: number; perUnit: number; ads: number; more: number }>;

export type ProductProfitAttentionKind = ProductProfitAttention['kind'];

export interface ProductProfitResponse {
  period: Period;
  currency: string;
  /** Jadvaldagi barcha mahsulotlar bo'yicha; xarid foizi — "do'kon o'rtachasi" */
  totals: ProductProfitMoney &
    ProductProfitBuyout & { units: number; orders: number; products: number; margin: number; roi: number };
  rows: ProductProfitRow[];
  /**
   * Mahsulotga bog'lab bo'lmaydigan davr xarajatlari: omborga logistika, umumiy
   * reklama, saqlash va h.k. Mahsulotlar sof foydasi yig'indisidan shu ayrilsa —
   * do'konning sof foydasi chiqadi (Boshqaruv panelidagi bilan bir xil).
   */
  unallocated: number;
  /** "E‘tibor talab qiladi" — eng ko'pi 4 ta, har biri boshqa tur va boshqa mahsulot */
  attention: ProductProfitAttention[];
  /** `flags` chegaralari — saytdagi izohlar shu raqamlarni ko'rsatadi */
  thresholds: {
    /** Past marja, % */
    lowMargin: number;
    /** "Iqtisodini tekshiring" kartasi uchun deyarli nol marja, % */
    nearZeroMargin: number;
    /** Past xarid: do'kon o'rtachasidan kamida shuncha p.p. past */
    buyoutGap: number;
    /** Past xarid: kamida shuncha yakunlangan dona */
    buyoutMinCompleted: number;
  };
}

// ─────────────────────────── O'sish: Kategoriyalarim ───────────────────────────

/**
 * Kategoriya ko'rsatkichlari — FAQAT sotuvchining o'z katalogi va
 * buyurtmalaridan (apps/api routes/categories.ts). Bozor va raqobatchilar
 * ma'lumoti ATAYLAB yo'q: SavdoIQ Uzum'dan faqat sotuvchining o'z kaliti
 * beradigan ma'lumotni oladi, boshqa saytlarni o'qimaydi (2026-10-24).
 *
 *  • pul (tushum, komissiya, sof foyda, marja) — "Mahsulot foydasi" bilan
 *    BITTA hisob (services/product-profit.ts): kategoriyalar yig'indisi o'sha
 *    sahifadagi mahsulotlar yig'indisiga so'mgacha teng;
 *  • qaytarish va bekor qilish ulushi — services/returns.ts ta'rifi
 *    (`splitLine`, davr buyurtma sanasi bo'yicha);
 *  • qoldiq va nolikvid qiymati — HOZIRGI holat (davrga bog'liq emas), tannarx bo'yicha.
 */
export interface CategoryMetrics {
  revenue: number;
  /** Sotilgan dona (bekor qilingan va qaytganlarsiz) */
  units: number;
  commission: number;
  logistics: number;
  netProfit: number;
  /** Sof foyda ÷ tushum, % */
  margin: number;
  /** Uzum komissiyasining tushumdagi ulushi, %; tushum bo'lmasa null */
  commissionShare: number | null;
  /** Davrda buyurtma qilingan barcha dona: sotildi + yo'lda + bekor + qaytdi */
  orderedUnits: number;
  returnedUnits: number;
  canceledUnits: number;
  /** Qaytgan ÷ (xaridor qabul qilgan + qaytgan), %; asosi bo'lmasa null */
  returnRate: number | null;
  /** Bekor qilingan ÷ buyurtma qilingan barcha dona, %; buyurtma bo'lmasa null */
  cancelRate: number | null;
}

/** Taqqoslash davridagi qiymatlar — o'sha mahsulotlar HOZIRGI kategoriyasi bo'yicha */
export interface CategoryPrevious {
  revenue: number;
  units: number;
  netProfit: number;
  margin: number;
  returnRate: number | null;
  /** Do'kon tushumidagi ulushi, % */
  revenueShare: number;
}

/**
 * O'zgarishlar. Taqqoslab bo'lmasa (CategoriesResponse.comparePeriod null) —
 * hammasi null. Pul va dona — nisbiy, % (shared deltaPct: oldingi qiymat 0
 * bo'lsa null); marja, qaytarish va ulush — FOIZ PUNKTIDA, ikkala davrda ham
 * asosi bo'lsagina.
 */
export interface CategoryDeltas {
  revenue: number | null;
  units: number | null;
  netProfit: number | null;
  margin: number | null;
  returnRate: number | null;
  revenueShare: number | null;
}

/** Kategoriyadagi mahsulot — qator ochilganda (eng foydalilari) */
export interface CategoryProduct {
  productId: string;
  title: string;
  imageUrl: string | null;
  units: number;
  revenue: number;
  netProfit: number;
  margin: number;
  /** Kategoriya tushumidagi ulushi, % */
  share: number;
  /** Sotilgan variantlardan birining tannarxi kiritilmagan — foyda oshib ko'rinadi */
  noCost: boolean;
  /** Sotuvchi katalogdan yashirgan — puli baribir hisobda */
  hidden: boolean;
}

export interface CategoryRow extends CategoryMetrics {
  /** Product.category; null — kategoriyasi ko'rsatilmagan mahsulotlar */
  category: string | null;
  /** Do'kon tushumidagi ulushi, % */
  revenueShare: number;
  /** Davrda sotilgan (yoki reklamasi yechilgan) mahsulotlar */
  products: number;
  /** Faol katalogdagi SKU (arxivdagilarsiz) */
  skuCount: number;
  /** Davrda kamida bitta donasi sotilgan SKU */
  sellingSkus: number;
  /** Hozirgi qoldiq (dona) va uning tannarx bo'yicha qiymati — "Qoldiqlar" sahifasi bilan bir xil */
  stockUnits: number;
  stockValue: number;
  /** Nolikvid qoldiq qiymati (tannarx) — "Nolikvidlar" sahifasi qoidasi bilan */
  frozenValue: number;
  frozenSkus: number;
  /** Tannarxi kiritilmagan sotuvli mahsulotlar */
  noCostProducts: number;
  /**
   * Taqqoslash davri; taqqoslab bo'lmasa (comparePeriod null) — null. O'sha
   * davrda kategoriyada harakat bo'lmagan bo'lsa — nollar ("yangi kategoriya").
   */
  previous: CategoryPrevious | null;
  deltas: CategoryDeltas;
  /** Eng foydali mahsulotlar, sof foyda bo'yicha (eng ko'pi `thresholds.topProducts` ta) */
  topProducts: CategoryProduct[];
  /** `topProducts` dan tashqarida yana nechta sotuvli mahsulot bor */
  moreProducts: number;
}

export interface CategoryTotals extends CategoryMetrics {
  categories: number;
  products: number;
  skuCount: number;
  sellingSkus: number;
  stockUnits: number;
  stockValue: number;
  frozenValue: number;
  frozenSkus: number;
  noCostProducts: number;
  previous: Omit<CategoryPrevious, 'revenueShare'> | null;
  deltas: Omit<CategoryDeltas, 'revenueShare'>;
}

/** GET /growth/categories — davr, do'kon va taqqoslash filtri boshqa sahifalardagidek */
export interface CategoriesResponse {
  period: Period;
  /** Taqqoslash davri (services/pnl.ts comparablePeriod); tarixdan tashqarida bo'lsa null */
  comparePeriod: Period | null;
  currency: string;
  totals: CategoryTotals;
  /** Sof foyda bo'yicha kamayish tartibida */
  rows: CategoryRow[];
  /**
   * Mahsulotga bog'lab bo'lmaydigan davr xarajatlari ("Mahsulot foydasi"
   * bilan bir xil) — kategoriyalar sof foydasiga kirmaydi.
   */
  unallocated: number;
  thresholds: {
    /** Nolikvid: shuncha kundan beri sotilmagan */
    illiquidDays: number;
    /** ...yoki qoldiq shuncha kundan ortiqqa yetadi */
    excessDays: number;
    topProducts: number;
  };
}

// ─────────────────────────── O'sish: Mening radarim ───────────────────────────

/**
 * Radar signallari — sotuvchining o'z SKU'lari bo'yicha, faqat bizning
 * bazadagi sotuv va qoldiqdan (apps/api routes/radar.ts):
 *  accelerating  — so'nggi 7 kun tezligi oldingi 28 kundagidan ancha yuqori;
 *  slowing       — ancha past (tovar shu 7 kun davomida omborda bo'lgan);
 *  newStars      — yaqinda birinchi marta sotilgan va tez sotilayotgan;
 *  stockout      — Rejalashtiruvchi hisobi: tovar kelguncha yoki tez orada tugaydi;
 *  returnsRising — qaytarish ulushi oldingi 28 kunga nisbatan o'sgan.
 */
export type RadarSignalKind = 'accelerating' | 'slowing' | 'newStars' | 'stockout' | 'returnsRising';

/**
 * 'noHistory' — taqqoslash oynasi saqlangan tarixdan tashqarida;
 * 'stale' — oxirgi muvaffaqiyatli sinxron kechagi kunni to'liq qamramaydi
 *           (yo'q sotuv "sekinlashish" bo'lib ko'rinardi);
 * 'locked' — tarifda yopiq (`count` baribir aytiladi, qatorlar yo'q).
 */
export type RadarSignalState = 'ready' | 'noHistory' | 'stale' | 'locked';

export interface RadarSkuRef {
  skuId: string;
  productId: string;
  sku: string;
  /** Mahsulot nomi */
  title: string;
  /** Variant (rang, o'lcham); SKU nomi mahsulot nomini takrorlasa null */
  variant: string | null;
  imageUrl: string | null;
  category: string | null;
  /** Oxirgi 35 to'liq savdo kunidagi sotuv (dona), eng eskisi birinchi — kichik grafik uchun */
  daily: number[];
}

export interface RadarVelocityRow extends RadarSkuRef {
  /** So'nggi 7 kun: sotilgan dona va kunlik tezlik */
  recentUnits: number;
  recentRate: number;
  /** Oldingi 28 kun: dona va tezlik — tovar sotuvda bo'lgan kunlar bo'yicha (services/demand.ts) */
  prevUnits: number;
  prevRate: number;
  prevInStockDays: number;
  /** Tezlik o'zgarishi, % */
  changePct: number;
  /** Kunlik tushum farqi, so'm: (yangi − eski tezlik) × o'rtacha sotuv narxi */
  revenuePerDay: number;
  /** Hozirgi qoldiq va u necha kunga yetadi (Rejalashtiruvchi hisobi) */
  stock: number;
  daysLeft: number | null;
}

export interface RadarNewStarRow extends RadarSkuRef {
  /** Birinchi sotuv — Toshkent savdo kuni */
  firstSaleDate: string;
  daysOnSale: number;
  units: number;
  revenue: number;
  /** Kunlik tezlik (sotuvda bo'lgan kunlar bo'yicha) */
  rate: number;
  stock: number;
  daysLeft: number | null;
}

/** Rejalashtiruvchining o'z qatori (services/plan.ts) — raqamlar /planner bilan bir xil */
export interface RadarStockoutRow extends RadarSkuRef {
  status: 'critical' | 'ending';
  stock: number;
  inbound: number;
  avgDaily: number;
  daysLeft: number | null;
  stockoutDate: string | null;
  orderBy: string | null;
  orderInDays: number | null;
  recommendedQty: number;
  lostRevenue: number;
}

export interface RadarReturnsRow extends RadarSkuRef {
  /** Qaytarish ulushi, % — qaytgan ÷ (xaridor qabul qilgan + qaytgan), services/returns.ts ta'rifi */
  recentRate: number;
  prevRate: number;
  /** Foiz punktida */
  deltaPp: number;
  recentReturned: number;
  /** Ulush asosi: xaridor qabul qilgan + qaytgan dona */
  recentBase: number;
  prevReturned: number;
  prevBase: number;
  /** So'nggi oynada qaytgan donalar summasi (sotuv narxida), so'm */
  returnedAmount: number;
  /** Eng ko'p uchragan haqiqiy sabab (Uzum asl matni); sababsizlari hisobga olinmaydi */
  topReason: string | null;
}

export interface RadarSignal<R> {
  state: RadarSignalState;
  /** Shartga tushgan SKU'lar soni; qatorlar — eng muhimlari (eng ko'pi `thresholds.maxRows`) */
  count: number;
  rows: R[];
  /**
   * Bo'lim tarifda faqat ko'rish uchun ochiq ('preview'): qatorlar eng
   * muhim bir nechtasi bilan cheklangan — Rejalashtiruvchining o'z namunasi
   * (GET /planner/preview) kabi. Qolgani pullik tarifda.
   */
  limited?: boolean;
}

/** Chegaralar — sayt izohlari shu raqamlarni ko'rsatadi */
export interface RadarThresholds {
  /** Tezlashish: so'nggi 7 kunda kamida shuncha dona va tezlik kamida shuncha % yuqori */
  accelMinUnits: number;
  accelMinPct: number;
  /** Sekinlashish: oldingi 28 kunda kamida shuncha dona va tezlik kamida shuncha % past */
  slowMinPrevUnits: number;
  slowMinPct: number;
  /** Taqqoslash oynasida tovar kamida shuncha kun sotuvda bo'lgan */
  minInStockDays: number;
  /** Yangi: birinchi sotuvdan beri ko'pi bilan shuncha kun, kamida shuncha dona */
  newDays: number;
  newMinUnits: number;
  /** Yangi yulduz tezligi chegarasi (dona/kun) — do'kondagi eski SKU'lar tezligining yuqori choragi */
  newMinRate: number;
  /** Qaytarish: har ikki oynada asos kamida, so'nggisida qaytgan kamida, o'sish kamida (p.p.) */
  returnsMinBase: number;
  returnsMinReturned: number;
  returnsMinPp: number;
  maxRows: number;
}

/** GET /growth/radar — davr tanlagichiga bog'liq emas: oynalar oxirgi to'liq savdo kuni bilan tugaydi */
export interface RadarResponse {
  /** Oxirgi to'liq savdo kuni (kecha, Toshkent) */
  asOf: string;
  windows: {
    /** So'nggi 7 kun */
    recent: Period;
    /** Undan oldingi 28 kun */
    previous: Period;
    returnsRecent: Period;
    returnsPrevious: Period;
    /** Shu kundan boshlab birinchi marta sotilgan SKU — "yangi" */
    newSince: string;
  };
  /** Kompaniyaning yetkazish muddati (Rejalashtiruvchi sozlamasi), kun */
  leadDays: number;
  /** Faol katalogdagi SKU va ulardan oxirgi 35 kunda sotilgani */
  skus: number;
  sellingSkus: number;
  accelerating: RadarSignal<RadarVelocityRow>;
  slowing: RadarSignal<RadarVelocityRow>;
  newStars: RadarSignal<RadarNewStarRow>;
  stockout: RadarSignal<RadarStockoutRow>;
  returnsRising: RadarSignal<RadarReturnsRow>;
  thresholds: RadarThresholds;
}

// ─────────────────────────── ABC tahlil ───────────────────────────

/**
 * Qatordagi qidiruv kalitlari: mahalliy qidiruvli jadvallar (ABC, Qoldiqlar)
 * nom va SKU kodidan tashqari shtrix-kod, Uzum SKU va mahsulot ID'si bo'yicha
 * ham topadi — server bilan bir xil qoida (shared search.ts, 2026-10-24).
 */
export interface SkuSearchKeys {
  productId?: string;
  /**
   * Mahsulot nomi — faqat qidiruv uchun: server (services/common.ts
   * skuInfoMatches) ham SKU'ni mahsulot nomi bo'yicha topadi. Jonli Uzumda
   * SKU nomi ko'pincha faqat variant («ЧЕРН», «БЕЛЫЙ»): ilgari Qoldiqlar, ABC,
   * Ombor va Pullik saqlash jadvallari mahsulot nomi bo'yicha bunday SKU'ni
   * topmasdi, server qidiruvi va Excel esa topardi (2026-10-27).
   */
  productTitle?: string;
  uzumProductId?: string | null;
  barcode?: string | null;
  uzumSkuId?: string | null;
}

export interface AbcRow extends SkuSearchKeys {
  skuId: string;
  sku: string;
  title: string;
  imageUrl: string | null;
  revenue: number;
  profit: number;
  units: number;
  share: number;
  cumulativeShare: number;
  group: 'A' | 'B' | 'C';
  xyzGroup?: 'X' | 'Y' | 'Z';
}

export interface AbcResponse {
  period: Period;
  groups: {
    group: 'A' | 'B' | 'C';
    skuCount: number;
    revenue: number;
    units: number;
    revenueShare: number;
  }[];
  rows: AbcRow[];
}

// ─────────────────────────── Nolikvid ───────────────────────────

export interface IlliquidRow {
  skuId: string;
  sku: string;
  title: string;
  imageUrl: string | null;
  stock: number;
  stockValue: number;
  daysWithoutSale: number;
  lastSaleAt: string | null;
  storageCostPerMonth: number;
  recommendation: 'discount' | 'promo' | 'withdraw' | 'watch';
  frozenCapital: number;
}

export interface IlliquidResponse {
  period: Period;
  totalFrozen: number;
  totalUnits: number;
  rows: Paginated<IlliquidRow>;
}

// ─────────────────────────── Qoldiqlar / ombor ───────────────────────────

export interface StockRow extends SkuSearchKeys {
  skuId: string;
  sku: string;
  title: string;
  // productTitle (mahsulot nomi, qidiruv uchun) — SkuSearchKeys'dan
  imageUrl: string | null;
  storeTitle: string;
  fbo: number;
  fbs: number;
  own: number;
  reserved: number;
  inTransit: number;
  total: number;
  costValue: number;
  retailValue: number;
  /** Kutilayotgan tushum: qoldiq hammasi joriy narxda sotilsa, Uzum komissiyasi va logistikasidan keyin */
  payoutValue: number;
  /** Bir donadan tushum */
  payoutPerUnit: number;
  /** Komissiya va logistika shu SKU sotuvidan ('sales') yoki taxmin ('estimate') */
  payoutSource: 'sales' | 'estimate';
  /** Kutilayotgan foyda: tushum − tannarx − soliq; tannarx kiritilmagan bo'lsa null */
  profitValue: number | null;
  /** Kunlik sotuv — Rejalashtiruvchi tezligi (tugab turgan kunlarsiz); rejada yo'q SKU'da 30 kunlik o'rtacha */
  avgDaily: number;
  /** Qoldiq (yo'ldagisi bilan) necha kunga yetadi — Rejalashtiruvchi hisobi */
  daysLeft: number | null;
  /** critical/low — Rejalashtiruvchidagi "Kritik"/"Buyurtma vaqti" (yetkazish muddati bilan); excess/dead — qoldiq qoidasi */
  status: 'critical' | 'low' | 'ok' | 'excess' | 'dead';
  /** "Buyurtma kerak" — Rejalashtiruvchi hisobi (services/plan.ts); arxivdagi SKU'da yo'q */
  plan?: StockPlanSummary;
}

/** Qoldiqlar sahifasidagi holat (StockRow.status) */
export type StockStatus = StockRow['status'];

/** Bir holatdagi SKU'lar: soni, donasi va tannarx qiymati */
export interface StockStatusStat {
  skus: number;
  units: number;
  costValue: number;
}

/**
 * GET /stocks — qidiruv (`?search=`), holat (`?status=`), tartib
 * (`?sort=&order=`) va sahifalash SERVERDA (2026-10-27). Ilgari sahifa 500
 * qatorni olib, qolganini o'zi qilardi: 500 dan ortiq SKU'li do'konda jadval
 * kesilib, 10 000 qatorgacha bo'lgan Excel bilan farq qilardi.
 *
 * Har blok o'z to'plami bo'yicha (sahifadagidek):
 *  - `totals` (KPI kartochkalari) — do'kon filtridagi BUTUN ombor, qidiruv va holatdan qat'i nazar;
 *  - `byStatus`, `topCost` — qidiruvga mos barcha SKU, holat filtridan oldin;
 *  - `filtered` (jadval oyog'idagi jami) va `rows.total` — qidiruv + holat, BARCHA sahifalar;
 *  - `rows.items` — faqat so'ralgan sahifa.
 */
export interface StocksResponse {
  totals: {
    units: number;
    costValue: number;
    retailValue: number;
    skuCount: number;
    /** Kutilayotgan tushum (jami) */
    payoutValue: number;
    /** Kutilayotgan foyda — faqat tannarxi kiritilgan SKU'lar bo'yicha */
    profitValue: number;
    /** Qoldig'i bor, tannarxi kiritilmagan dona — foydaga kirmagan */
    unitsNoCost: number;
  };
  /** Holatlar kesimi (tugmalardagi son va taqsimot kartasi) */
  byStatus: Record<StockStatus, StockStatusStat>;
  /** Jadval oyog'i: filtrlangan BARCHA qatorlar jami (faqat joriy sahifa emas) */
  filtered: { units: number; costValue: number; payoutValue: number };
  /** Tannarx qiymati bo'yicha eng katta 10 SKU */
  topCost: { skuId: string; sku: string; title: string; costValue: number }[];
  rows: Paginated<StockRow>;
}

// ─────────────────────────── Rejalashtiruvchi ───────────────────────────

export interface PlannerRow {
  skuId: string;
  sku: string;
  /** Mahsulot nomi */
  title: string;
  /** Variant (rang, o'lcham) — mahsulot nomidan farq qilsa, aks holda null */
  variant: string | null;
  imageUrl: string | null;
  /** Sotuvdagi qoldiq: FBO + FBS + o'z ombori */
  stock: number;
  /** Uzum omboriga jo'natilgan, hali qabul qilinmagan dona */
  inbound: number;
  /**
   * Kunlik sotuv tezligi — tovar sotuvda BO'LGAN kunlar bo'yicha.
   * Tugab turgan kunlar bo'luvchiga kirmaydi, aks holda tezlik past ko'rinadi.
   */
  avgDaily: number;
  /** Tezlik hisoblangan oynadagi sotuv, dona */
  soldUnits: number;
  /** Shu oynada tovar sotuvda bo'lgan kunlar */
  inStockDays: number;
  /** Shu oynada tovar tugab turgan kunlar */
  stockoutDays: number;
  /** Oxirgi 14 kun tezligining butun oynaga nisbatan farqi, %; ma'lumot kam bo'lsa null */
  trendPct: number | null;
  /** Qoldiq (yo'ldagisi bilan) necha kunga yetadi; sotuv yo'q bo'lsa null */
  daysLeft: number | null;
  stockoutDate: string | null;
  /** Shu sanadan kechikmay buyurtma berilsa, tovar tugamasdan yetib keladi */
  orderBy: string | null;
  /** `orderBy` gacha qolgan kun; 0 va manfiy — bugun berish kerak yoki kechikilgan */
  orderInDays: number | null;
  /**
   * SOTIB OLISH kerak (dona): yetkazish muddati + zaxira davri talabidan butun
   * ta'minot (FBO + FBS + o'z ombori + yo'ldagi) ayirmasi. Mahsulotlar,
   * Qoldiqlar va "Bugun nima qilish kerak" ham aynan shu sonni ko'rsatadi
   * (apps/api services/plan.ts).
   */
  recommendedQty: number;
  /** `recommendedQty` × (tannarx + qo'shimcha xarajat) */
  purchaseCost: number;
  /** Uzum omboridagi (FBO) qoldiq — `stock` ning bir qismi */
  fbo: number;
  /** O'z ombori + FBS, band qilingani ayirilgan: FBO'ga jo'natsa bo'ladigan dona */
  shippable: number;
  /**
   * "Ombordan FBO'ga jo'nating" (dona): FBO'ga kerakli miqdorning (talab − FBO −
   * yo'ldagi) `shippable` qoplay oladigan qismi. Qoplay olmagani — `recommendedQty`.
   * Yetkazma qoralamasiga faqat shu miqdor tushadi.
   */
  shipQty: number;
  /**
   * critical — bugun buyurtma berilsa ham tovar kelguncha tugaydi;
   * ending — buyurtma kuni yetdi yoki bir hafta ichida;
   * enough — hozircha shoshilmasa bo'ladi; no_action — sotuv yo'q;
   * held — sotuvchi to'xtatgan (pauza, endi olinmaydi) yoki mavsum emas /
   *        mavsum tugashiga ulgurmaydi: sotib olish tavsiya qilinmaydi (`hold`).
   */
  status: 'critical' | 'ending' | 'enough' | 'no_action' | 'held';
  /** Bugun buyurtma berilsa ham tovar kelguncha qoldiqsiz o'tadigan kunlar */
  gapDays: number;
  /** O'sha kunlarda yo'qotiladigan tushum */
  lostRevenue: number;
  /** Oynada tugab turgan kunlarda sotilmay qolgan taxminiy tushum */
  lostPast: number;

  // ── Aqlli reja (2026-11-15) ──
  /** Prognoz tezligi: 30 kunlik tezlik oxirgi 14 kun yo'nalishi bilan to'g'rilangan (hisob shu bilan) */
  forecastDaily: number;
  /** Talab tebranishiga qarab ehtiyot zaxirasi, dona (miqdorga qo'shilgan) */
  safetyUnits: number;
  /**
   * Sotib olingan, lekin hali Uzumga topshirilmagan dona (Partiyalar: Xitoy
   * omborida, cargoda, keldi, rejadagi ta'minot). Sotib olish miqdoridan ayiriladi.
   */
  pipeline: number;
  /** Shundan Toshkentga kelgani — FBO'ga jo'natsa bo'ladi (`shippable` ichida) */
  pipelineArrived: number;
  /**
   * Tovar butun oyna davomida tugab turgan: tezlik undan oldingi 60 kundagi
   * sotuvdan olingan (aks holda "sotuv yo'q" bo'lib, buyurtma tavsiya qilinmasdi)
   */
  historicRate: boolean;
  /** Sotuvchi belgilagan rejim (shared sku-plan.ts) */
  planMode: SkuPlanMode;
  /** pause: qayta yoqiladigan kun (rejim oynasi uchun) */
  pauseUntil: string | null;
  /** seasonal: sotiladigan oylar (rejim oynasi uchun) */
  seasonMonths: number[];
  /** Nega sotib olish tavsiya qilinmaydi; null — odatdagidek */
  hold: PlanHoldReason | null;
  /** pause — qayta yoqiladigan kun; off_season — buyurtma kuni (mavsumga tayyorlanish) */
  holdUntil: string | null;
  /** Mavsumiy tovar: hozirgi yoki keyingi mavsum */
  season: { start: string; end: string; inSeason: boolean } | null;
  /**
   * Mavsumdan tashqarida: keyingi mavsumga rejalashtirilgan miqdor, `holdUntil`
   * kuni buyurtma qilinadi. Hozir sotib olinmaydi — `recommendedQty` 0.
   */
  seasonQty: number;
}

export interface BudgetCandidate {
  skuId: string;
  sku: string;
  title: string;
  maxQty: number;
  unitCost: number;
  unitProfit: number;
  critical: boolean;
  daysLeft: number | null;
}

export interface PurchaseCandidate extends BudgetCandidate {
  productId: string;
  storeTitle: string;
  sold30: number;
  stock: number;
  incoming: number;
  orderBy: string | null;
}

export interface PurchaseReport {
  rows: PurchaseCandidate[];
  skipped: number;
  leadDays: number;
  coverDays: number;
}

export interface DebtForecast {
  today: string;
  rows: { date: string; amount: number }[];
  approximateRate: boolean;
  withoutSchedule: number;
}

export interface PlannerResponse {
  coverDays: number;
  leadDays: number;
  /** Sotuv tezligi hisoblangan oyna, kun */
  windowDays: number;
  /** Buyurtma kuni hisobidagi ehtiyot zaxirasi, kun */
  safetyDays: number;
  counts: { all: number; critical: number; ending: number; enough: number; noAction: number; held: number };
  /** Butun katalog bo'yicha — qaysi yorliq ochiq bo'lishidan qat'i nazar */
  totals: {
    /**
     * HOZIR sotib olinadigan SKU'lar: buyurtma kuni bir hafta ichida (kritik va
     * tugayapti). Ilgari miqdori bor har qator (hafta keyin ham bo'ladigani)
     * qo'shilardi — ro'yxat va summa shishib ketardi.
     */
    needSkus: number;
    purchaseCost: number;
    /** Keyinroq (buyurtma kuni bir haftadan keyin) — rejada, hozir pul ketmaydi */
    laterSkus: number;
    laterCost: number;
    /** Partiyalarda sotib olingan, hali Uzumga topshirilmagan dona */
    pipelineUnits: number;
    /** Sotuvchi to'xtatgan yoki mavsum emas — tavsiya qilinmaydigan SKU'lar */
    heldSkus: number;
    /** Tovar kelguncha yo'qotiladigan tushum (kritik pozitsiyalar) */
    lostRevenue: number;
    /** Oynada tovar tugab turgani uchun sotilmay qolgan taxminiy tushum */
    lostPast: number;
    /** Buyurtma kuni yetgan yoki o'tgan SKU'lar soni */
    orderNow: number;
    /** Sotib olinadigan jami dona (`recommendedQty` yig'indisi) */
    buyUnits: number;
    /** O'z ombori/FBS dan FBO'ga jo'natiladigan SKU'lar va dona — "{n} SKU bo'yicha yetkazma" */
    shipSkus: number;
    shipUnits: number;
    /** Shulardan buyurtma kuni yetgan yoki o'tganlari — "Faqat shoshilinchlar" */
    urgentShipSkus: number;
  };
  rows: PlannerRow[];
}

/**
 * Rejalashtiruvchi sozlamasi — KOMPANIYA darajasida (CompanySetting
 * 'planner.leadDays' va 'planner.coverDays'). Rejalashtiruvchi, "Bugun nima
 * qilish kerak", Mahsulotlar va Qoldiqlar shu qiymatlar bilan hisoblaydi.
 * Ilgari yetkazish muddati faqat brauzerda saqlanardi, server esa hamma
 * joyda 7 kun deb olardi (2026-10-24).
 */
export interface PlannerSettings {
  /** Yetkazib berish muddati, kun: buyurtmadan Uzum omboriga tushgunicha */
  leadDays: number;
  /** Zaxira davri, kun: qoldiq necha kunga yetishi kerak */
  coverDays: number;
}

export interface PlannerSettingsResponse extends PlannerSettings {
  defaults: PlannerSettings;
  limits: { leadMin: number; leadMax: number; coverMin: number; coverMax: number };
  /** Kompaniya o'zi saqlaganmi (aks holda — standart qiymatlar) */
  saved: boolean;
  updatedAt: string | null;
}

/** Bir bosishda yetkazma: 'needed' — jo'natiladigan hamma SKU, 'urgent' — buyurtma kuni yetganlari */
export type PlannerDraftScope = 'needed' | 'urgent';

/** POST /planner/shipment-draft javobi: qoralama + unga KIRMAGAN sotib olish qismi */
export interface PlannerDraftResponse extends ShipmentRow {
  /** Jo'natadigan tovari yo'q (faqat sotib olish kerak) — qoralamaga kirmagan SKU'lar */
  skipped: number;
  /** Tanlangan SKU'lar bo'yicha sotib olish kerak: SKU va dona (yetkazmaga KIRMAYDI) */
  buySkus: number;
  buyUnits: number;
}

/** Sinov tarifidagi namuna: sotuvchining o'z eng shoshilinch SKU'lari, qolgani xiralashgan */
export interface PlannerPreviewResponse {
  leadDays: number;
  coverDays: number;
  counts: PlannerResponse['counts'];
  totals: PlannerResponse['totals'];
  rows: PlannerRow[];
  /** Ko'rsatilmagan, rejadagi (sotuvi bor) qolgan SKU'lar */
  more: number;
}

/**
 * "Buyurtma kerak" xulosasi — bitta SKU yoki butun mahsulot bo'yicha, Rejalashtiruvchi
 * qatori bilan AYNAN bir xil hisob (apps/api services/plan.ts planSku / planProduct)
 * va kompaniyaning yetkazish muddati / zaxira davri bilan.
 *
 * Mahsulotda holat va "yetadi" — eng shoshilinch sotiladigan SKU'niki, miqdorlar —
 * SKU'lar yig'indisi. Ilgari jami qoldiq jami tezlikka bo'linardi: "Paxta choyshab
 * 22 kunga yetadi", kulrang varianti esa 0 da va kritik edi (2026-10-24).
 */
export interface StockPlanSummary {
  status: PlannerRow['status'];
  daysLeft: number | null;
  stockoutDate: string | null;
  orderBy: string | null;
  orderInDays: number | null;
  /** Sotib olish kerak, dona — Rejalashtiruvchidagi "Tavsiya" */
  reorderQty: number;
  /** O'z ombori / FBS dan FBO'ga jo'natish, dona */
  shipQty: number;
  purchaseCost: number;
  /** Bugun buyurtma berilsa ham tovar kelguncha yo'qotiladigan tushum */
  lostRevenue: number;
  /** Kunlik sotuv tezligi (tugab turgan kunlarsiz) */
  avgDaily: number;
  inbound: number;
  /** Kritik SKU'lar soni (SKU'ning o'zida 0 yoki 1) */
  criticalSkus: number;
  /** Hisobga kirgan SKU'lar (arxivdagilar kirmaydi) */
  skus: number;
  leadDays: number;
  coverDays: number;
  /** Partiyalarda sotib olingan, hali Uzumga topshirilmagan dona */
  pipeline: number;
  /** To'xtatilgan (pauza, endi olinmaydi, mavsum emas) SKU'lar soni */
  heldSkus: number;
  /** Hammasi bir sabab bilan to'xtatilgan bo'lsa — o'sha sabab; aks holda null */
  hold: PlanHoldReason | null;
  /** Eng yaqin: pauza tugashi yoki mavsumga buyurtma kuni */
  holdUntil: string | null;
  /** Keyingi mavsumga rejalashtirilgan dona (hozir sotib olinmaydi) */
  seasonQty: number;
}

// ─────────────────────────── Oylik hisobot ───────────────────────────

/**
 * Oylik hisobot yakuniymi (2026-10-24). Joriy oy, yoki buyurtma qilingan
 * donaning sezilarli qismi hali xaridorga yetib bormagan oy — ORALIQ: yo'ldagi
 * tovar hali bekor bo'lishi yoki qaytishi mumkin, raqamlar o'zgaradi. Sotuvchi
 * faylni buxgalterga yuborganda qaysi biri ekanini bilishi kerak.
 */
export interface MonthlyReportFinality {
  status: 'final' | 'preliminary';
  /** Nega oraliq: 'current' — davr hali tugamagan, 'in_transit' — yakunlangan ulush chegaradan past; yakuniyda null */
  reason: 'current' | 'in_transit' | null;
  /** Taqdiri hal bo'lgan dona ÷ buyurtma qilingan dona, % (buyurtma bo'lmasa 100) */
  completionPct: number;
  /** Yakuniy deb hisoblash chegarasi, % */
  thresholdPct: number;
  /** Davrda buyurtma qilingan barcha dona (bekor va qaytganlar bilan) */
  orderedUnits: number;
  /** Xaridor qabul qilgan, bekor qilingan yoki qaytgan dona */
  completedUnits: number;
  /** Hali xaridorga yetib bormagan dona */
  inTransitUnits: number;
}

export interface MonthlyReportResponse {
  period: Period;
  revenue: number;
  grossProfit: number;
  /** Sof foyda — davr xarajatlaridan keyin, Boshqaruv panelidagi bilan bir xil ta'rif */
  netProfit: number;
  /** To'lov — Uzum o'tkazadigan summa (tushum − komissiya − logistika), tirik pozitsiyalar bo'yicha */
  payout: number;
  /** Sotilgan tovarlar tannarxi: tushum − tannarx = yalpi foyda */
  cogs: number;
  /** Sof marja, % — sahifa ham, Excel fayl ham shu bitta qiymatni ko'rsatadi */
  margin: number;
  /** Yakuniy yoki oraliq hisobot */
  finality: MonthlyReportFinality;
  avgCheck: number;
  ordersTotal: number;
  ordersSuccess: number;
  unitsSold: number;
  /** Bekor qilingan BUYURTMALAR soni */
  canceled: number;
  /** Qaytarilgan BUYURTMALAR soni */
  returns: number;
  /**
   * Qaytarish ulushi, % — DONA bo'yicha, Boshqaruv paneli kartasi
   * (/dashboard/returns `current.returned.rate`) bilan bir ta'rif:
   * returnedUnits ÷ (receivedUnits + returnedUnits). Ilgari "qaytgan buyurtma ÷
   * barcha buyurtma" edi (2026-10-27). Maydon nomi o'zgarmadi — oylik
   * Telegram dayjesti shuni o'qiydi.
   */
  returnRate: number;
  /** Qaytgan dona (to'liq va qisman qaytishlar) — /dashboard/returns `current.returned.qty` */
  returnedUnits: number;
  /** Xaridor qabul qilgan dona — /dashboard/returns `current.soldUnits`; returnedUnits bilan qaytarish ulushi asosi */
  receivedUnits: number;
  /** Muvaffaqiyatli buyurtmalar ÷ jami buyurtmalar, % (BUYURTMA bo'yicha) */
  successRate: number;
  grossMargin: number;
  taxRate: number;
  expenses: { category: ExpenseCategory; amount: number }[];
  expensesTotal: number;
  topProducts: TopProductRow[];
  categories: { category: string; revenue: number; share: number }[];
  deliveryTypes: { type: DeliveryType; orders: number; success: number }[];
  warehouse: { fbo: number; fboAmount: number; fbs: number; fbsAmount: number };
  daily: TimeSeriesPoint[];
  insights: Insight[];
}

// ─────────────────────────── Moliya / unit-iqtisod ───────────────────────────

export interface FinanceResponse {
  period: Period;
  revenue: number;
  payout: number;
  cogs: number;
  /** Tushum − tannarx */
  grossProfit: number;
  /**
   * Sof foyda — SOTILGAN TOVARLAR bo'yicha: tushum − tannarx − komissiya −
   * mijozga yetkazish − soliq. Boshqaruv panelidagi "Sof foyda" bilan bir xil.
   */
  netProfit: number;
  /**
   * Davr foydasi — sof foydadan davr xarajatlari ayrilgandan keyin:
   * omborga logistika, reklama, saqlash, ish haqi va boshqalar.
   * Bu — yakuniy natija.
   */
  operatingProfit: number;
  /** Sof foydaga kirmagan davr xarajatlari yig'indisi */
  periodExpenses: number;
  expenses: { category: ExpenseCategory; amount: number; share: number }[];
  expensesTotal: number;
  taxAmount: number;
  daily: { date: string; revenue: number; expenses: number; profit: number }[];
  /**
   * Taqqoslash davri kunma-kun, `daily` bilan o'sha ta'rifda va indeks bo'yicha
   * tekislangan (DashboardResponse.previousSeries kabi — uzunligi rejimga qarab
   * joriy davrdan farq qilishi mumkin). Tarix yetmasa null.
   */
  previousDaily?: { date: string; revenue: number; expenses: number; profit: number }[] | null;
  /** `previousDaily` qaysi kunlar; taqqoslab bo'lmasa null */
  comparePeriod?: Period | null;
  balance: {
    /** Yetkazilgan buyurtmalar bo'yicha to'lovga tayyor summa */
    paidOut: number;
    /** Hali yetkazilmagan buyurtmalar summasi */
    pending: number;
    /** Uzumdagi "Umumiy balans" — hisobda to'plangan, hali yechib olinmagan pul */
    total: number;
    nextPayoutAt: string | null;
    /**
     * `nextPayoutAt` sotuvchi TASDIQLAGAN jadvaldan hisoblanganmi.
     *
     * Uzum to'lov jadvalini API'da bermaydi. Tasdiqlanmagan bo'lsa sana
     * standart jadvaldan chiqadi va uni haqiqatdek ko'rsatish xato bo'ladi.
     */
    payoutConfirmed: boolean;
  };
}

export interface UnitEconomicsRow {
  skuId: string;
  sku: string;
  title: string;
  imageUrl: string | null;
  price: number;
  purchasePrice: number;
  commissionPct: number;
  commission: number;
  logistics: number;
  storage: number;
  otherCost: number;
  tax: number;
  netProfit: number;
  margin: number;
  roi: number;
  breakEvenPrice: number;
  unitsSold: number;
  totalProfit: number;
}

export interface UnitEconomicsResponse {
  period: Period;
  totals: { revenue: number; profit: number; margin: number; roi: number };
  rows: Paginated<UnitEconomicsRow>;
}

export interface UnitCalcInput {
  price: number;
  purchasePrice: number;
  commissionPct: number;
  logistics: number;
  storagePerDay: number;
  storageDays: number;
  packaging: number;
  otherCost: number;
  taxPct: number;
  buyoutPct: number;
  returnLogistics: number;
  qty: number;
}

export interface UnitCalcResult {
  revenue: number;
  commission: number;
  logisticsTotal: number;
  storageTotal: number;
  cogs: number;
  tax: number;
  costTotal: number;
  netProfit: number;
  netProfitPerUnit: number;
  margin: number;
  markup: number;
  roi: number;
  breakEvenPrice: number;
  breakEvenQty: number;
}

// ─────────────────────────── Xitoydan import (PDD) kalkulyatori ───────────────────────────

export interface ImportCalcInput {
  /** PDD/1688 dagi narx (yuan, kupondan keyingi — 券后) */
  pddPrice: number;
  /** Qadoq bilan og'irligi (gramm) */
  weightGr: number;
  /** 1 CNY necha so'm */
  rate: number;
  /** Kargo narxi: so'm / kg */
  cargoPerKg: number;
  /** Uzum komissiyasi, % */
  commissionPct: number;
  /** Reklama va aksiyalarga ajratma, % */
  adsPct: number;
  /** Bitta buyurtma uchun yetkazib berish, so'm */
  deliveryFee: number;
  /** Foyda koeffitsienti: tannarxga nisbatan (2 = tannarxdan 2 barobar foyda) */
  profitMultiplier: number;
  /** Narxni yaxlitlash qadami (so'm). 0 — yaxlitlanmaydi */
  roundStep?: number;
}

export interface ImportCalcResult {
  /** Tovarning so'mdagi narxi (PDD × kurs) */
  goodsCost: number;
  /** Kargo (yetkazib olib kelish) xarajati */
  cargoCost: number;
  /** Tannarx = tovar + kargo */
  cost: number;
  /** Yaxlitlashdan oldingi narx */
  rawPrice: number;
  /** Uzum'da qo'yish kerak bo'lgan narx */
  price: number;
  commission: number;
  ads: number;
  delivery: number;
  netProfit: number;
  margin: number;
  roi: number;
  costShare: number;
  /** Qoida koeffitsienti: maksimal tannarx = narx × maxCostFactor − maxCostOffset */
  maxCostFactor: number;
  maxCostOffset: number;
  /** Komissiya + reklama 100% dan oshmasa true */
  valid: boolean;
}

export interface ImportDefaults extends ImportCalcInput {
  /** Kurs manbasi: cbu — Markaziy bank, fallback — zaxira qiymat */
  rateSource: 'cbu' | 'manual' | 'fallback';
  rateUpdatedAt: string | null;
  /** Komissiya haqiqiy buyurtmalardan hisoblandimi */
  commissionFromData: boolean;
}

// ─────────────────────────── Xarid partiyalari ───────────────────────────

export type BatchDelivery = 'avia' | 'avto';

/** Sotuvchi kiritadigan maydonlar — qolgani hisoblanadi */
export interface BatchItemInput {
  name: string;
  /** Xarid platformasi, tanlanmagan bo‘lsa bo‘sh satr. */
  platform: string;
  trackCode: string;
  /** Nechta dona; 0 — kiritilmagan */
  qty: number;
  /** Qatorning jami narxi (barcha donalar uchun), ¥ */
  priceCny: number;
  cargoName: string;
  delivery: BatchDelivery;
  /** Kargo reys raqami; bo'sh — ko'rsatilmagan. Har reys alohida jo'natma */
  trip: string;
  weightKg: number;
  /** Kargo haqi, so'm */
  cargoCost: number;
  /** Qo'shimcha xarajatdan chiqarilgan: ulush olmaydi (masalan shaxsiy yoki namuna tovar) */
  extraExcluded: boolean;
  /** Shu tovarning cargo puli to'langan: cargosi "to'langan"ga qo'shiladi, qolgani — to'lash kerak */
  cargoPaid: boolean;
  /**
   * Shu qator Uzum'dagi qaysi tovar(lar): sotuvchi SKU kodlari (bir tovarning
   * ranglari, o'lchamlari...). Partiya foydasi shu bog'lanish bo'yicha hisoblanadi.
   * null — sotuvchi tegmagan (nomi bo'yicha avtomatik bog'lanishi mumkin);
   * [] — ataylab bog'lanmagan ("Uzumda yo'q")
   */
  skuCodes: string[] | null;
}

/**
 * Qo'shimcha xarajat turi. Yo'l kira — tovarni olib kelish puli, partiyalar
 * umumiy summasiga kiradi. Boshqalari (logistika, paket...) — kirmaydi.
 * Ikkalasi ham tovar tannarxiga soni va kg ni birga hisobga olib bo'linadi (`calcBatch`).
 */
export type BatchExtraKind = 'road' | 'other';

/** Qo'shimcha xarajatning bitta qatori */
export interface BatchExtraInput {
  /** Izoh: nima uchun to'langan (bojxona, yo'l haqi...) */
  name: string;
  /** so'm */
  amount: number;
  kind?: BatchExtraKind;
}

/** Cargo uchun to'lov (oldindan yoki yetib kelganda) — tannarxga ta'sir qilmaydi, faqat qarzni kuzatish */
export interface BatchPaymentInput {
  /** To'lov kuni, YYYY-MM-DD; null — ko'rsatilmagan */
  date: string | null;
  /** so'm */
  amount: number;
  /** Qaysi kargoga (partiyada bir nechta kargo bo'lsa); bo'sh — butun partiya */
  cargoName: string;
  note: string;
}

/**
 * Cargo to'lovi holati: none — cargo ham, to'lov ham yo'q; untracked — to'lovlar
 * kuzatilishidan oldin yaratilgan partiya va unga hali to'lov yozilmagan (qarz
 * hisoblanmaydi: u allaqachon to'langan bo'lishi mumkin)
 */
export type CargoPayStatus = 'none' | 'untracked' | 'unpaid' | 'partial' | 'paid' | 'over';

/** Jadvaldagi cargo jami va to'langani: belgilangan tovarlar + yozilgan to'lovlar (`cargoPayment`) */
export interface CargoPayment {
  total: number;
  paid: number;
  /** To'lash kerak: jami − to'langan (manfiy emas) */
  due: number;
  /** Ortiqcha to'langan: to'langan − jami (manfiy emas) */
  over: number;
  status: CargoPayStatus;
}

export interface BatchItemRow extends BatchItemInput {
  id: string;
  /** priceCny × kurs, so'm */
  priceUzs: number;
  /** priceUzs + cargoCost */
  total: number;
  /** total ÷ qty; soni kiritilmagan bo'lsa null */
  unitCost: number | null;
  /** Qo'shimcha xarajatning shu qatorga tushgan qismi (√(soni × kg) ga mutanosib, `calcBatch`), so'm */
  extraShare: number;
  /**
   * (total + extraShare) ÷ qty; soni kiritilmagan yoki (xarajat bo'lib, boshqalarda kg bor-u) shu qatorda kg yo'q
   * bo'lsa null. Xarajatdan chiqarilgan qatorda — total ÷ qty
   */
  unitCostFull: number | null;
}

export interface BatchTotals {
  items: number;
  qty: number;
  weightKg: number;
  priceCny: number;
  goodsUzs: number;
  cargoUzs: number;
  extra: number;
  /** Qo'shimcha xarajat ÷ xarajat bo'linadigan qatorlarning jami soni (o'rtacha); soni kiritilmagan bo'lsa 0 */
  extraPerUnit: number;
  total: number;
}

/** Jo'natma holati: Xitoydagi omborda → yo'lda → keldi */
export type ShipmentStatus = 'warehouse' | 'shipped' | 'arrived';

/**
 * Partiyadagi bitta jo'natma — bitta kargo va bitta yetkazish turi bilan
 * ketgan tovarlar (masalan "MANDARIN · avia" va "TEZ-TEZ · avto" — ikki jo'natma).
 */
export interface BatchShipment {
  /** Qatorlardagi yozilishi (birinchi uchragani); bo'sh — kargo ko'rsatilmagan */
  cargoName: string;
  delivery: BatchDelivery;
  /** Reys raqami (qatorlardagi yozilishi); bo'sh — ko'rsatilmagan */
  trip: string;
  /** Shu jo'natmadagi qatorlar soni */
  items: number;
  qty: number;
  status: ShipmentStatus;
  /** YYYY-MM-DD */
  shippedAt: string | null;
  arrivedAt: string | null;
  /** Keldi — yo'lda o'tgan kunlar; yo'lda — jo'natilgandan beri o'tgan kunlar */
  days: number | null;
  /** Yo'lda bo'lsa: taxminiy kelish kuni (YYYY-MM-DD) */
  expectedAt: string | null;
  /**
   * Taxmin nimaga asoslangan: `cargo` — shu kargo va turining o'zi olib kelgan
   * jo'natmalar; `mode` — bu kargo bo'yicha hali ma'lumot yo'q, shu turdagi
   * (avia yoki avto) barcha kargolar o'rtachasi. Taxmin bo'lmasa null.
   */
  expectedBasis: 'cargo' | 'mode' | null;
  /** Taxminiy kelishgacha qolgan kun (bugun — savdo kuni); manfiy — kechikmoqda */
  daysLeft: number | null;
}

export interface BatchSummary {
  id: string;
  name: string;
  rate: number;
  extra: number;
  totals: BatchTotals;
  createdAt: string;
  updatedAt: string;
  /**
   * Qolgan tovar qayerda: biror jo'natma yo'lda bo'lsa — yo'lda, aks holda
   * biror jo'natma omborda bo'lsa — omborda, hammasi kelgan bo'lsa — keldi.
   */
  status: ShipmentStatus;
  shipments: BatchShipment[];
  /** Qo'shimcha xarajatlardan yo'l kira yig'indisi — ro'yxatdagi "Umumiy" shu bilan */
  roadExtra: number;
  /** Cargo qancha to'langan va qancha qolgan */
  cargoPayment: CargoPayment;
  /**
   * Uzum'da sotish uchun: false — shaxsiy yoki boshqa joyga xarid, «Partiya foydasi»da
   * hisoblanmaydi (2026-11-13). Eski server javobida yo'q bo'lishi mumkin — `!== false`
   */
  forUzum: boolean;
  /** MY tabidagi shaxsiy partiya. */
  personal: boolean;
}

/** Kargo kompaniyasi va yetkazish turi bo'yicha haqiqiy muddat */
export interface CargoStat {
  cargoName: string;
  delivery: BatchDelivery;
  /**
   * Ikkala sanasi kiritilgan, kelgan jo'natmalar soni. Bitta reys bir necha
   * partiyaning tovarini olib kelgan bo'lsa ham — bitta (o'rtacha ikki marta sanalmaydi)
   */
  arrived: number;
  avgDays: number | null;
  minDays: number | null;
  maxDays: number | null;
  /** Hozir yo'lda */
  inTransit: number;
}

export interface BatchDetail extends BatchSummary {
  items: BatchItemRow[];
  /** Qo'shimcha xarajat tafsiloti; bo'sh bo'lsa `extra` qo'lda kiritilgan */
  extras: BatchExtraInput[];
  /** Kompaniyaning boshqa partiyalarida ishlatilgan kargo nomlari — tanlash uchun */
  cargoNames: string[];
  /** Kompaniyaning qo‘shimcha xarid platformalari. */
  platformNames: string[];
  /** Cargo to'lovlari, yozilgan tartibda */
  payments: BatchPaymentInput[];
}

export interface BatchListResponse {
  items: BatchSummary[];
  total: number;
  /**
   * Barcha partiyalar bo'yicha jami. `total` = tovar + cargo + yo'l kira;
   * logistika, paket kabi boshqa xarajatlar (`otherExtra`) unga kirmaydi.
   */
  grand: {
    qty: number;
    priceCny: number;
    goodsUzs: number;
    cargoUzs: number;
    extra: number;
    roadExtra: number;
    otherExtra: number;
    total: number;
    /** Cargo uchun to'langan va to'lanmagan (har partiyaning qoldig'i yig'indisi) */
    cargoPaid: number;
    cargoDue: number;
  };
  cargoStats: CargoStat[];
}

export interface BatchRate {
  rate: number;
  source: 'cbu' | 'fallback';
  updatedAt: string | null;
}

// ─────────────────────────── Yo'qotish / qaytarish / saqlash ───────────────────────────

/**
 * SavdoIQ o'zi aniqlagan yo'qotish turi (Uzum API'da yo'qotishlar ro'yxati yo'q):
 *  • `balance`  — tovar balansida hisobda yo'q: qabul qilingan − sotilgan − ombordagi;
 *  • `counter`  — Uzum o'zi "yo'qolgan" deb belgilagan dona;
 *  • `defect`   — Uzum brak deb belgilagan dona;
 *  • `shortage` — nakladnoyda yuborilgandan kam qabul qilingan.
 */
export type LossKind = 'balance' | 'counter' | 'defect' | 'shortage';

/** Bekor qilingan yoki qaytarilgan, ammo omborga qaytgani ko'rinmagan buyurtma */
export interface BalanceOrderRef {
  orderId: string;
  /** Buyurtma sanasi (ISO) */
  date: string;
  /** missing — buyurtmada tovar bo'lmagan (Uzum yo'qotgan, omborga qaytishi kutilmaydi) */
  kind: 'canceled' | 'returned' | 'missing';
  qty: number;
  /** Uzum bergan sabab (asl matni) */
  cause: string | null;
  /** Shu sanagacha omborga qaytishi kutiladi (ISO) */
  expectedBy: string;
}

/**
 * Kompensatsiya taxmini — Uzum qo'llanmasi 6.8 formulasi bo'yicha:
 * tovarning haqiqiy narxi − marketpleys komissiyasi.
 */
export interface CompensationBasis {
  /** "Haqiqiy narx": bir donaning o'rtacha sotuv narxi */
  price: number;
  /**
   * Narx qayerdan: oxirgi 30 kun o'rtachasi → sotuv bo'lmasa 90 kun →
   * u ham bo'lmasa oxirgi sotuv narxi → umuman sotilmagan bo'lsa kabinetdagi narx.
   */
  basis: '30d' | '90d' | 'last' | 'list';
  /** Bir donadagi marketpleys komissiyasi */
  commission: number;
  /** Bir dona uchun kompensatsiya: narx − komissiya */
  unit: number;
}

/** Yo'qotish yozuvining dalili — raqam qayerdan chiqqani */
export interface LossEvidence {
  /** Summa qanday hisoblangani */
  comp?: CompensationBasis;
  /** Shu donalarning tannarxi — solishtirish uchun */
  cost?: number;
  /** balance: tenglama hadlari */
  accepted?: number;
  sold?: number;
  returnedToSeller?: number;
  onHand?: number;
  /** Uzumda, lekin sotuvda emas (qo'shimcha ombor, fotostudiya, brak) */
  held?: number;
  /** Qaytishi hali kutilayotgan dona — yo'qotishga kirmagan */
  inReturn?: number;
  /** Omborga qaytmagan buyurtmalar (nomzodlar, yangisi birinchi) */
  suspects?: BalanceOrderRef[];
  /** Qoldiq buyurtmasiz kamaygan kunlar */
  removals?: { date: string; qty: number }[];
  /** shortage: nakladnoy raqami va yuborilgan dona */
  invoice?: string;
  sent?: number;
}

export interface LossRow {
  id: string;
  barcode?: string | null;
  uzumSkuId?: string | null;
  unitPrice?: number;
  sku: string | null;
  title: string | null;
  imageUrl: string | null;
  type: 'lost' | 'damaged' | 'not_delivered';
  /** SavdoIQ aniqlagan yozuvda — turi; Uzum/namuna yozuvida null */
  kind: LossKind | null;
  scheme: 'FBO' | 'FBS';
  qty: number;
  amount: number;
  compensated: number;
  status: 'open' | 'claimed' | 'compensated' | 'rejected' | 'utilized' | 'defective';
  happenedAt: string;
  evidence: LossEvidence | null;
  note: string | null;
}

export type StockBalanceState =
  /** Hammasi joyida */
  | 'ok'
  /** Hisobda yo'q dona bor */
  | 'loss'
  /** Farq bor, lekin qaytishi kutilayotgan dona bilan tushuntiriladi */
  | 'waiting'
  /** Yaqinda qabul qilingan — Uzum qoldig'i hali o'rnashmagan */
  | 'settling'
  /** Buyurtmalar tarixi to'liq emas — hisoblab bo'lmaydi */
  | 'incomplete';

/** Bitta SKU bo'yicha tovar balansi (butun davr) */
export interface StockBalanceRow {
  skuId: string;
  sku: string;
  title: string;
  imageUrl: string | null;
  state: StockBalanceState;
  /** Uzum nakladnoylari bo'yicha qabul qilingan */
  accepted: number;
  /** Sotilgan (yo'ldagi buyurtmalar bilan) */
  sold: number;
  /** Uzum sotuvchiga qaytarib bergan (qaytarish nakladnoylari) */
  returnedToSeller: number;
  /** Uzum omborida sotuvda turgan */
  onHand: number;
  /** Uzumda, lekin sotuvda emas: qo'shimcha ombor, fotostudiya, brak */
  held: number;
  /** Bekor qilingan/qaytarilgan, omborga qaytishi kutilmoqda */
  inReturn: number;
  /** Hisobda yo'q */
  unaccounted: number;
  /** Hisobda yo'q donalar uchun kompensatsiya taxmini (Uzum formulasi) */
  amount: number;
  /** Summa qanday hisoblangani; yo'qotish bo'lmasa null */
  comp: CompensationBasis | null;
  /** Kutilayotgan donalar eng kechi shu sanagacha qaytishi kerak (ISO) */
  waitingUntil: string | null;
  suspects: BalanceOrderRef[];
  removals: { date: string; qty: number }[];
}

/** Uzoq vaqt xaridorga topshirilmagan buyurtma */
export interface StuckOrderRow {
  orderId: string;
  sku: string | null;
  title: string | null;
  imageUrl: string | null;
  qty: number;
  /** Buyurtma summasi (xaridor narxida) */
  amount: number;
  orderedAt: string;
  days: number;
}

export interface StockBalanceSummary {
  /** Qoldiq qaysi kun holatida (ISO); nakladnoy topilmasa null */
  asOf: string | null;
  totals: {
    skus: number;
    accepted: number;
    sold: number;
    onHand: number;
    inReturn: number;
    unaccounted: number;
    amount: number;
  };
  rows: StockBalanceRow[];
  stuck: StuckOrderRow[];
  /** Qoidalar — sahifadagi izohlar shu raqamlardan */
  rules: {
    /** Bekor bo'lgan payti noma'lum buyurtma: buyurtma kunidan shuncha kun kutiladi */
    returnWaitDays: number;
    /** Bekor qilingan buyurtma tovari omborga shuncha kun ichida qaytadi (bekor qilingan kundan) */
    cancelWaitDays: number;
    stuckDays: number;
    minClaim: number;
  };
}

export interface LossesResponse {
  utilizedQty?: number;
  /** Tovar balansi — butun davr bo'yicha, tanlangan davrga bog'liq emas */
  balance: StockBalanceSummary;
  /**
   * Hali da'vo yuborilmagan yo'qotishlar — filtr va davrdan qat'i nazar.
   * Uzum da'voni `balance.rules.minClaim` dan kam summaga qabul qilmaydi.
   */
  open: { count: number; qty: number; amount: number };
  totals: { skuCount: number; qty: number; amount: number; compensated: number };
  /**
   * Da'vo holati bo'yicha jamilar — BUTUN davr bo'yicha.
   * Ilgari sayt buni jadvalning joriy 25 qatoridan hisoblardi va
   * "Qoplanish darajasi" sahifa almashganda o'zgarib ketardi.
   */
  claims: {
    receivedAmount: number;
    pendingAmount: number;
    rejectedAmount: number;
    receivedCount: number;
    pendingCount: number;
    rejectedCount: number;
  };
  rows: Paginated<LossRow>;
}

/**
 * Uzum'ga kompensatsiya da'vosi uchun sotuvchi rekvizitlari (qo'llanma 6.8:
 * Претензия + Дополнительное соглашение). Bir marta kiritiladi, kompaniyada
 * saqlanadi va har da'vo paketiga avtomatik yoziladi. Bo'sh maydon — hujjatda "______".
 */
export interface ClaimApplication {
  number: number;
  date: string;
  ticket: string;
  status: 'draft' | 'open' | 'closed';
  revision: number;
  items: {
    id: string;
    storeId: string;
    storeTitle: string;
    scheme: string;
    code: string;
    sku: string;
    barcode: string;
    name: string;
    reason: 'loss' | 'damage';
    qty: number;
    paidQty: number;
    unitPrice: number;
  }[];
}

export interface ClaimRequisites {
  signature: string;
  /** F.I.Sh. — da'voni imzolovchi */
  fio: string;
  /** YaTT / MChJ nomi */
  entity: string;
  /** STIR (9 raqam) yoki JShShIR (14 raqam) */
  tin: string;
  /** Hisob raqami (20 raqam) */
  account: string;
  /** Bank MFO (5 raqam) */
  mfo: string;
  bank: string;
  /** YaTT guvohnomasi / MChJ litsenziya (asos) raqami — qo'shimcha kelishuv uchun */
  license: string;
  /** Tashkilot manzili */
  address: string;
  /** Uzum bilan shartnoma (oferta) raqami */
  contractNo: string;
  /** Shartnoma sanasi, KK.OO.YYYY */
  contractDate: string;
}

export interface ClaimRequisitesResponse {
  requisites: ClaimRequisites;
  /** Da'vo uchun majburiy maydonlar (F.I.Sh., YaTT/MChJ, STIR, hisob, MFO) to'ldirilganmi */
  filled: boolean;
  /** Bo'sh qolgan majburiy maydonlar */
  missing: (keyof ClaimRequisites)[];
}

/**
 * Xaridor tomonidagi holat:
 *  • `returned` — tovar punktga keldi, xaridor olmadi yoki oldi-yu qaytardi;
 *  • `canceled` — xaridor tovarni olmasdan buyurtmani bekor qildi.
 */
export type ReturnKind = 'returned' | 'canceled';

export interface ReturnRow {
  id: string;
  sku: string | null;
  title: string | null;
  imageUrl: string | null;
  orderCode: string | null;
  qty: number;
  amount: number;
  /** Uzum bergan asl sabab matni (ko'pincha ruscha) */
  reason: string | null;
  /** `kind` bilan bir xil — eski mijozlar uchun qoldirilgan */
  status: string;
  kind: ReturnKind;
  /**
   * Buyurtmada tovar bo'lmagan ("Товара не оказалось в заказе") — Uzum
   * yo'qotgan: tovar qaytmaydi, Uzum kompensatsiya to'laydi. Bunday qator
   * `kind: 'canceled'` (xaridorga yetmagan), bu belgi uni alohida ko'rsatadi.
   */
  missing?: boolean;
  /** Taxminiy qaytish sanasi (Uzum aniq sanani bermaydi); bo'lmasa buyurtma kuni */
  returnedAt: string;
  /** Buyurtma kuni, YYYY-MM-DD — davr va jadval tartibi shu bo'yicha */
  orderedAt: string;
}

/**
 * "Qaytarishlar" sahifasidagi tanlov: qaytarishlar, bekor qilishlar, ular
 * ichidan Uzum yo'qotganlari (`missing`) va hammasi.
 */
export type ReturnsView = ReturnKind | 'missing' | 'all';

export interface ReturnsResponse {
  /** Qaysi tur ko'rsatilmoqda */
  kind: ReturnsView;
  /**
   * Turlar bo'yicha davr jamlari — tanlovdan qat'i nazar. `missing` —
   * bekor qilishlarning bir qismi (ularga ham kirgan).
   */
  counts: Record<ReturnKind | 'missing', { qty: number; amount: number }>;
  totals: { qty: number; amount: number; rate: number };
  byReason: { reason: string; qty: number; share: number }[];
  /** Kunlik qaytarishlar — BUTUN davr bo'yicha (jadval sahifasiga bog'liq emas) */
  daily: { date: string; qty: number; amount: number }[];
  /** Eng ko'p qaytariladigan tovarlar — butun davr bo'yicha */
  topRisky: {
    key: string;
    sku: string | null;
    title: string | null;
    imageUrl: string | null;
    qty: number;
    amount: number;
    /** Shu tovar jami qaytarishlarning necha foizi */
    share: number;
  }[];
  rows: Paginated<ReturnRow>;
}

export interface StorageRow {
  skuId: string | null;
  sku: string | null;
  title: string | null;
  qty: number;
  volumeL: number;
  amount: number;
  perUnit: number;
  daysStored: number;
  shareOfProfit: number;
}

export interface StorageResponse {
  totals: { amount: number; perDay: number; volumeL: number };
  daily: { date: string; amount: number }[];
  rows: Paginated<StorageRow>;
}

/**
 * Pullik saqlash AYLANMA bo'yicha (GET /warehouse/storage/turnover) — Uzum
 * qo'llanmasi, 01.06.2026 dan (tariffs.ts). Aylanma = oxirgi 15 kunlik
 * o'rtacha kunlik FBO qoldig'i ÷ o'rtacha kunlik sotuv:
 *   free      — aylanma 60 kungacha, bepul;
 *   near      — aylanma 45–60: hozircha bepul, sotuv sekinlashsa yoki tovar
 *               qo'shilsa pullik bo'ladi;
 *   paid      — aylanma 60 dan oshgan, to'lov hisoblanadi;
 *   new_free  — yangi SKU bepul davrida (30 yoki 60 kun);
 *   no_volume — aylanma 60 dan oshgan, lekin hajmi noma'lum: summa o'ylab
 *               topilmaydi, "hajm yo'q" deb ko'rsatiladi.
 */
export type StorageTurnoverStatus = 'free' | 'near' | 'paid' | 'new_free' | 'no_volume';

/** Aylanma guruhi: free — 60 kungacha, tier1 — 61–180, tier2 — 181–360, tier3 — 361+ (yoki sotuv yo'q) */
export type StorageTurnoverTier = 'free' | 'tier1' | 'tier2' | 'tier3';

/** Qidiruv kalitlari (SkuSearchKeys) — sahifa jadvalni o'zi qidiradi, shtrix-kod va Uzum ID bo'yicha ham */
export interface StorageTurnoverRow extends SkuSearchKeys {
  skuId: string;
  sku: string;
  title: string;
  imageUrl: string | null;
  storeId: string;
  /** Mahsulot toifasi (Uzum bergan nom) — tarif turi shundan aniqlanadi */
  category: string | null;
  /** Qo'llangan tarif: imtiyozli (kiyim, poyabzal...) yoki oddiy — toifa nomidan, taxminiy */
  tariffKind: 'standard' | 'reduced';
  /** Hozirgi FBO qoldig'i (Uzum omborida), dona — to'lov shundan olinadi */
  stock: number;
  /** Oynadagi o'rtacha kunlik FBO qoldig'i, dona */
  avgStock: number;
  /** O'rtacha qoldiq necha kunlik yozuvdan; 15 dan kam — qoldiq tarixi hali to'liq yig'ilmagan */
  stockDays: number;
  /** Oynada sotilgan dona (bekor qilingan va qaytarilganlarsiz) */
  sold: number;
  /** O'rtacha kunlik sotuv = sotilgan ÷ 15 */
  avgDaily: number;
  /** Aylanma, kun (yuqoriga yaxlitlangan); null — oynada sotuv yo'q (361+ guruh) */
  turnoverDays: number | null;
  tier: StorageTurnoverTier;
  /** Hisobga olinadigan litr (yuqoriga yaxlitlangan); 0 — hajm noma'lum */
  liters: number;
  /** Joriy guruh stavkasi, so'm / litr / kun (bepul guruhda 0) */
  rate: number;
  /** Bir dona uchun kunlik to'lov (chegara bilan); hajm noma'lum bo'lsa null */
  perItemDay: number | null;
  status: StorageTurnoverStatus;
  /** Bugungi to'lov prognozi, so'm; hajm noma'lum bo'lsa null */
  feeToday: number | null;
  /** Bugundan boshlab 30 kun: joriy sotuv sur'atida, yangi yetkazmasiz; hisoblab bo'lmasa null */
  fee30d: number | null;
  /** Shu 30 kun ichida to'lov boshlanadigan kun (0 — bugun); null — boshlanmaydi */
  paidFromDay: number | null;
  /** Aylanmani 60 kunga qaytarish uchun sotish yoki olib chiqish kerak: qoldiq − 60 × kunlik sotuv */
  excessUnits: number;
  /** Sotuvda necha kun — eng erta dalil (katalogga qo'shilgan kun yoki birinchi buyurtma); `ageKnown` false bo'lsa — kamida shuncha */
  daysOnSale: number;
  /**
   * Yoshi aniqmi: SKU do'kon SavdoIQ'ga ulangandan KEYIN paydo bo'lgan. Ulanish
   * paytida bor tovarning Uzumdagi haqiqiy yoshi noma'lum — unga bepul davr
   * qo'llanmaydi (to'lov ko'rsatiladi, yashirilmaydi).
   */
  ageKnown: boolean;
  /** Yangi SKU bepul kunlari: 30, qo'llanmaning 2-ilovasidagi toifalarda 60 */
  newSkuFreeDays: number;
  /** new_free: shu kungacha (shu jumladan) bepul */
  freeUntil: string | null;
  /** Uzum oxirgi 30 kunda shu SKU uchun haqiqatda ushlagan saqlash to'lovi (StorageFee), so'm */
  actual30d: number;
}

export interface StorageTurnoverResponse {
  /** Hisob kuni (Toshkent) */
  date: string;
  /** Aylanma oynasi — tugagan 15 kun: [bugun − 15, kecha] */
  window: Period;
  rules: {
    /** Shu aylanmagacha bepul (60) */
    freeTurnoverDays: number;
    /** "Tez orada pullik" shu aylanmadan boshlanadi (45) */
    nearFromDays: number;
    windowDays: number;
    projectionDays: number;
    /** Tariflar amalga kirgan sana */
    effectiveFrom: string;
  };
  totals: {
    /** FBO qoldig'i bor SKU'lar */
    skus: number;
    byStatus: Record<StorageTurnoverStatus, number>;
    /** Prognoz: bugun va 30 kun (hajmi noma'lumlar kirmaydi) */
    feeToday: number;
    fee30d: number;
    fee30dByStatus: Record<StorageTurnoverStatus, number>;
    excessUnits: number;
    /** Uzum haqiqatda ushlagan: oxirgi 30 kun va oxirgi to'lov kuni (StorageFee) */
    actual30d: number;
    actualLastDay: number;
    actualLastDate: string | null;
  };
  /** Shoshilinchlik tartibida: pullik → hajmi noma'lum → tez orada → yangi → bepul */
  rows: StorageTurnoverRow[];
}

// ─────────────────────────── Yetkazmalar ───────────────────────────

export interface ShipmentItemRow {
  id: string;
  skuId: string;
  sku: string;
  title: string;
  qty: number;
  accepted: number;
  boxes: number;
  /** SavdoIQ'dagi tannarx (1 dona): xarid narxi + qo'shimcha xarajat */
  costPrice: number;
  /** Uzum nakladnoyidagi "Sotib olish narxi" (1 dona); qo'lda yaratilgan yoki hali sinxronlanmagan — null */
  invoicePrice: number | null;
  imageUrl: string | null;
}

export interface ShipmentRow {
  id: string;
  code: string;
  destination: string | null;
  /** accepting — Uzum ombori qabul qilmoqda ("Qabul qilish jarayonida"), faqat Uzum nakladnoyida */
  status: 'draft' | 'planned' | 'in_transit' | 'accepting' | 'accepted' | 'canceled';
  plannedAt: string | null;
  acceptedAt: string | null;
  itemsCount: number;
  unitsCount: number;
  costValue: number;
  note: string | null;
  /** manual — saytda yaratilgan; uzum — Uzum nakladnoyidan (faqat o'qiladi) */
  source: 'manual' | 'uzum';
  items?: ShipmentItemRow[];
}

// ─────────────────────────── Hajm va VGH (logistika yig'imi) ───────────────────────────

/**
 * Uzum logistika yig'imini kartochkadagi hajm bo'yicha olyaptimi (tarif —
 * tariffs.ts `logisticsFee`):
 *  ok            — Uzum kartochkadagi litr bo'yicha oladi;
 *  mismatch      — Uzum boshqa litr hisoblayapti (`direction` — ko'p yoki kam);
 *  no_dimensions — kartochkada o'lcham yo'q: hajmdan qat'i nazar 50 000 so'm;
 *  insufficient  — davrda yig'im olingan topshirilgan satr yetarli emas.
 */
export type VghStatus = 'ok' | 'mismatch' | 'no_dimensions' | 'insufficient';

export interface VghRow {
  skuId: string;
  sku: string;
  title: string;
  imageUrl: string | null;
  storeTitle: string;
  /** Kartochkadagi hajm, litr (0 — o'lcham yo'q) */
  volumeL: number;
  /** Tarif hisoblaydigan litr — butun songa yuqoriga; o'lcham yo'q bo'lsa 0 */
  billableL: number;
  /** Vazn, gramm (0 — noma'lum). Logistika yig'imiga ta'sir qilmaydi */
  weightGr: number;
  /** Kartochkadagi hajm bo'yicha kutilgan yig'im, so'm/dona (o'lchamsiz — 50 000) */
  expectedFee: number;
  /** Uzum haqiqatda ushlagan yig'im — davr satrlarining medianasi, so'm/dona; satr yetarli bo'lmasa null */
  actualFee: number | null;
  /** Shu yig'imga mos litr; 50 000 (chegara yoki o'lchamsiz tarif) litr bermaydi — null */
  actualL: number | null;
  /** Medianaga kirgan satrlar: topshirilgan, qaytarilmagan, yig'im olingan */
  lines: number;
  /** Shu satrlardagi dona */
  units: number;
  status: VghStatus;
  /** Faqat mismatch: 'over' — Uzum ko'proq litr hisoblayapti, 'under' — kamroq */
  direction: 'over' | 'under' | null;
  /** Dona uchun farq (Uzum oldi − kutilgan), so'm; mos — 0; solishtirib bo'lmasa null */
  extraPerUnit: number | null;
  /** Davr uchun farq: extraPerUnit × units */
  extraTotal: number | null;
}

export interface VghResponse {
  period: Period;
  /** Solishtirish qoidalari — sahifadagi izoh shu qiymatlar bilan yoziladi */
  rules: {
    /** Uzum yig'imi shuncha satrdan kam bo'lsa solishtirilmaydi */
    minLines: number;
    /** Tarif shu sanadan amalda: undan oldin topshirilgan buyurtmalar kirmaydi */
    effectiveFrom: string;
  };
  totals: {
    skuCount: number;
    /** Holatlar bo'yicha SKU soni — holat filtridan qat'i nazar */
    byStatus: Record<VghStatus, number>;
    /** mismatch ichida Uzum ko'proq olayotganlari */
    over: number;
    /** Ortiqcha to'langan logistika — faqat 'over' SKU'lar bo'yicha, so'm */
    extraPaid: number;
    /** Shu ortiqcha to'lov tushgan dona */
    extraUnits: number;
  };
  rows: Paginated<VghRow>;
}

// ─────────────────────────── Sharhlar ───────────────────────────

export interface ReviewRow {
  id: string;
  rating: number;
  text: string | null;
  author: string | null;
  publishedAt: string;
  answered: boolean;
  answerText: string | null;
  autoAnswered: boolean;
  productTitle: string | null;
  sku: string | null;
  imageUrl: string | null;
}

export interface ReviewsResponse {
  /**
   * Sayt sharhga javobni Uzum'ga yubora oladimi. Uzum API javob yozishga
   * ruxsat bermaydi — jonli rejimda `false`, javob Uzum kabinetida yoziladi.
   */
  canReply: boolean;
  totals: { count: number; avgRating: number; answered: number; unanswered: number };
  distribution: { rating: number; count: number }[];
  rows: Paginated<ReviewRow>;
}

// ─────────────────────────── Billing ───────────────────────────

export interface PlanPublic {
  id: PlanId;
  name: string;
  price: number;
  trialDays?: number;
  badge?: 'popular' | 'best';
  tagline: string;
  limits: {
    stores: number;
    cabinets: number;
    members: number;
    historyDays: number;
    syncIntervalMinutes: number;
  };
  features: { id: FeatureId; label: string; access: FeatureAccess }[];
  yearlyDiscount: number;
  current?: boolean;
}

export interface InvoiceRow {
  id: string;
  plan: PlanId;
  months: number;
  amount: number;
  currency: string;
  provider: string;
  status: 'pending' | 'paid' | 'failed' | 'canceled';
  payUrl: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface ReferralResponse {
  code: string;
  link: string;
  botLink: string;
  percent: number;
  invited: number;
  activePaying: number;
  earnedTotal: number;
  pending: number;
  paid: number;
  history: {
    id: string;
    company: string;
    amount: number;
    status: string;
    createdAt: string;
  }[];
}

// ─────────────────────────── Bildirishnomalar ───────────────────────────

export interface ReminderRow {
  id: string;
  body: string;
  dueAt: string;
  notifiedAt: string | null;
}

export interface NotificationRow {
  id: string;
  type: 'info' | 'success' | 'warning' | 'danger';
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
}

// ─────────────────────────── Marketing: aksiyalar ───────────────────────────

/** Aksiyadagi bitta SKU — joriy va aksiya narxidagi iqtisod bilan */
export interface PromoSkuRow {
  skuId: string;
  sku: string;
  title: string;
  imageUrl: string | null;
  /** Sotuvchi shu aksiyaga qo'shilganmi */
  joined: boolean;
  /** Joriy (ro'yxat) narxi */
  price: number;
  /** Uzum taklif qilgan aksiya narxi */
  promoPrice: number;
  /** Chegirma ulushi, % */
  discountPct: number;
  /** Joriy narxda bir donadan sof foyda */
  profitNow: number;
  /** Aksiya narxida bir donadan sof foyda */
  profitPromo: number;
  /** Aksiya narxidagi marja, % */
  marginPromo: number;
  /** Farq: aksiyaga kirsa har donada qancha yo'qotadi/yutadi */
  profitDelta: number;
  /** Oxirgi 30 kunda sotilgan dona — qaror uchun muhim */
  unitsSold: number;
  stock: number;
}

/** Bitta aksiya kampaniyasi */
export interface PromoRow {
  /** Uzumdagi aksiya nomi — guruhlash kaliti */
  name: string;
  /** Aksiyaga mos keladigan SKU soni */
  matched: number;
  /** Shulardan nechtasi qatnashyapti */
  joined: number;
  /** Qatnashmaganlar orasida foydali bo'lganlari */
  profitable: number;
  /** Barcha mos SKU'lar bo'yicha o'rtacha chegirma, % */
  avgDiscountPct: number;
  rows: PromoSkuRow[];
}

export interface PromosResponse {
  promos: PromoRow[];
  totals: {
    promos: number;
    matched: number;
    joined: number;
    /** Qatnashmagan foydali SKU'lardan kutilayotgan qo'shimcha foyda (30 kunlik sotuv tezligida) */
    potentialProfit: number;
  };
}

// ─────────────────────────── SKU holati ───────────────────────────

export type SkuHealthIssue = 'blocked' | 'archived' | 'high_returns' | 'defected' | 'missing' | 'no_cost' | 'ok';

export interface SkuHealthRow {
  skuId: string;
  sku: string;
  title: string;
  imageUrl: string | null;
  issues: SkuHealthIssue[];
  blocked: boolean;
  blockingReason: string | null;
  archived: boolean;
  /** Uzum hisoblagan qaytarishlar ulushi, % */
  returnedPct: number;
  /** Uzum omborida yaroqsiz (brak) dona */
  qtyDefected: number;
  /** Uzum omborida yo'qolgan dona */
  qtyMissing: number;
  /** Brak va yo'qolganning tannarxdagi qiymati */
  lossValue: number;
  stock: number;
  price: number;
}

export interface SkuHealthResponse {
  totals: {
    skus: number;
    blocked: number;
    archived: number;
    highReturns: number;
    defected: number;
    missing: number;
    /** Brak va yo'qolgan donalarning jami tannarxi */
    lossValue: number;
    /** Muammosiz SKU soni */
    healthy: number;
  };
  rows: Paginated<SkuHealthRow>;
}

// ─────────────────────────── Pul kalendari ───────────────────────────

/**
 * To'lov jadvali — Uzum kabinetidagi "To'lovlar jadvalini sozlash".
 * Har birining o'z xizmat haqi bor: tez-tez to'lansa qimmatroq.
 */
export type PayoutMode = 'daily' | 'weekly' | 'biweekly' | 'monthly';

/**
 * Bir kunda ochiladigan summa — faqat HALI KELADIGAN pul.
 * To'langan va xizmat to'lovlariga ketgan qism kirmaydi, shuning uchun
 * ochilgan kunlar yig'indisi "Yechib olish mumkin" ga teng chiqadi.
 */
export interface PayoutDay {
  /** Yechib olish uchun ochiladigan sana (ISO) */
  date: string;
  amount: number;
  orders: number;
  /** Bugun yoki undan oldinmi — ya'ni allaqachon ochilganmi */
  unlocked: boolean;
}

/**
 * Buyurtma puli qaysi bosqichda:
 * transit — sotilgan, xaridor hali qabul qilmagan (kutish boshlanmagan);
 * waiting — qabul qilingan, kutish muddati sanalyapti;
 * ready — ochilgan, yechib olish mumkin.
 */
export type PayoutOrderState = 'transit' | 'waiting' | 'ready';

/**
 * Puli hali kelmagan bitta buyurtma. Uzum to'liq yechib bergan yoki puli
 * xizmat to'lovlariga ketgan buyurtma ro'yxatdan chiqadi.
 */
export interface PayoutOrder {
  uzumOrderId: string | null;
  title: string;
  state: PayoutOrderState;
  /** Buyurtma berilgan (sotilgan) sana */
  orderedAt: string;
  /** Xaridor tovarni qabul qilgan sana; yo'lda bo'lsa null */
  acceptedAt: string | null;
  /** Yechib olish uchun ochiladigan sana; yo'lda bo'lsa hali noma'lum */
  unlockAt: string | null;
  /** Jadval bo'yicha pul haqiqatda tushadigan sana */
  payoutAt: string | null;
  /** Shu buyurtmadan hali keladigan summa */
  amount: number;
  unlocked: boolean;
  daysLeft: number;
  /** Ochilishgacha qolgan soat (ochilgan bo'lsa 0) */
  hoursLeft: number;
  /** Ochilishning aniq vaqti (ISO) — qabul vaqti + 10 × 24 soat */
  unlockTime: string | null;
  /**
   * 10 kunlik muddat o'tgan, lekin Uzum pulni hali ochmagan (buyurtma hali
   * PROCESSING). Bunday pul eng yaqin to'lovga kirmaydi — keyingisiga o'tadi.
   */
  overdue?: boolean;
}

/** Uzum o'tkazgan bitta to'lov */
export interface PayoutHistoryRow {
  date: string;
  /** Hisobingizga tushgan summa — Uzum haqi ayirilgandan keyin (withdrawnProfit o'sishi) */
  amount: number;
  /**
   * Uzum yechib olish haqi: jadval bo'yicha to'lovda 1% (har hafta), erta
   * yechishda 2,5%. Haq satri hali kelmagan bo'lsa 0 (keyingi sinxron qo'shadi).
   */
  fee: number;
  /** Uzum kabinetidagi "To'lovlar tarixi" raqami: amount + fee */
  gross: number;
  /** scheduled — jadval bo'yicha · early — erta yechish · earlier — tarix yuritilishidan oldingi jami */
  kind: 'scheduled' | 'early' | 'earlier';
}

/** Jadval bo'yicha bitta to'lov kuni */
export interface PayoutPlanDay {
  date: string;
  /**
   * Shu sanada o'tkaziladigan summa (jadval haqidan oldin): balansdan
   * yo'ldagi va shu sana 00:00 gacha ochilmaydigan buyurtmalar, hamda oldingi
   * sanalarda beriladigan pul ayirilgani. Xizmat to'lovlari balansda ayirilgan.
   */
  amount: number;
  /** Shu sanaga to'g'ri keladigan buyurtmalar yig'indisi (sotuv − komissiya), ushlanmalarsiz */
  gross: number;
  /** Uzum balansdan ushlab qolgani uchun shu to'lovdan kamaygan summa (xizmat to'lovlari); 0 — yo'q */
  deducted: number;
  orders: number;
  /** Jadval haqi ayirilgandan keyin qo'lga tegadigan summa */
  net: number;
  /**
   * Yo'ldagi (hali qabul qilinmagan) buyurtmalar: `acceptedUntil` gacha qabul
   * qilinsa shu to'lovga qo'shiladi. Faqat qabul muddati hali o'tmagan eng
   * yaqin sanada to'ldiriladi, qolganlarida 0. `amount` ga KIRMAYDI — shartli pul.
   */
  transitOrders: number;
  /**
   * O'sha buyurtmalardan kutilayotgan summa: sotuv − komissiya − yetkazish haqi
   * (kabinetdagi "Yechib olish uchun"). Yetkazish haqini Uzum qabul kuni
   * ushlaydi, shuning uchun u hali balansda ayirilmagan — bu yerda ayiriladi.
   */
  transitAmount: number;
  /**
   * Shu sanagacha (shu kun ham) QABUL QILINGAN buyurtmalar to'lovga kiradi —
   * kabinetdagi "… gacha yig'ilgan jami pul". To'lov 00:00 da o'tadi, shuning
   * uchun bu to'lov kunidan (kutish kunlari + 1) kun oldin.
   */
  acceptedUntil: string;
  /** Shu sanada kuchda bo'lgan jadval — o'zgarish rejalashtirilgan bo'lsa farq qiladi */
  mode: PayoutMode;
  /** Shu sanadagi jadval haqi, % */
  feePct: number;
  /**
   * Shu sanagacha necha kun qolgani — SERVERDA sanaladi.
   *
   * Brauzerda sanalganda UTC yarim tuni mijozning mahalliy vaqti bilan
   * solishtirilib, Toshkentda 00:00–05:00 orasida bir kunga adashardi.
   */
  daysLeft: number;
}

/**
 * Tezkor yechib olish mezoni.
 *
 * `unknown` — biz tekshira olmaymiz (faqat Uzumda ma'lum). Uni "bajarildi"
 * deb ko'rsatish sotuvchini chalg'itardi.
 */
export interface PayoutCheck {
  key: 'no_debt' | 'not_blocked' | 'age_60d' | 'stable_sales' | 'no_anomaly' | 'antifraud';
  status: 'ok' | 'fail' | 'unknown';
  /** Aniq raqam bilan izoh: "62 kun", "18 kun savdo bo'lgan" */
  detail: string;
}

/** `PATCH /payout/rules` tanasi — sotuvchi kabinetdagi jadvalni qayd etadi */
export interface PayoutRulesRequest {
  mode: PayoutMode;
  /** Kelajakdagi o'zgarish — ikkalasi birga yuboriladi yoki ikkalasi ham `null` */
  nextMode?: PayoutMode | null;
  nextFrom?: string | null;
}

export interface PayoutCalendarResponse {
  /** Qoidalar — sozlamalardan olinadi, Uzum shartlari o'zgarsa moslanadi */
  rules: {
    holdDays: number;
    /** Bugun amal qiladigan erta (tezkor) yechib olish haqi, % — bepul davrda 0 */
    earlyFeePct: number;
    /** Erta yechish shu sanagacha bepul (ISO), aks holda null */
    earlyFeeFreeUntil: string | null;
    /** BUGUN kuchda turgan to'lov jadvali */
    mode: PayoutMode;
    /** Shu jadval uchun xizmat haqi, % */
    scheduleFeePct: number;
    /** Oy ichidagi to'lov sanalari (daily rejimda bo'sh) */
    payoutDays: number[];
    /**
     * Kelajakda kuchga kiradigan jadval — Uzum kabinetida jadvalni
     * o'zgartirganda u darhol emas, kelgusi sanadan ishlaydi
     * ("08.10.2026 dan amal qiladi"). O'zgarish yo'q bo'lsa `null`.
     */
    nextMode: PayoutMode | null;
    /** Yangi jadval kuchga kiradigan sana (ISO) */
    nextFrom: string | null;
    /**
     * Sotuvchi jadvalni TASDIQLAGANMI.
     *
     * Uzum ochiq API'da to'lov jadvalini bermaydi, shuning uchun u
     * tasdiqlanmaguncha standart variant olinadi. Tasdiqlanmagan hisob
     * ekranda ochiq aytiladi — jim turgan taxmin sotuvchini chalg'itadi.
     */
    confirmed: boolean;
  };
  totals: {
    /**
     * Hozir yechib olish mumkin: umumiy balans − hali ochilmagan buyurtmalar.
     * Xizmat to'lovlari va yechib olingan pul ayrilgan, 0 dan kam emas.
     */
    unlocked: number;
    /** Hisob boshidan beri sotuvchiga yechib berilgan (Uzum withdrawnProfit) */
    withdrawn: number;
    /** Umumiy balans — Moliya va Boshqaruv paneli bilan bir xil */
    balance: number;
    /** Uzum hozirgacha yechib bergan jami summa (`withdrawn` bilan bir xil) */
    paidOut: number;
    /** Qabul qilingan, lekin 10 kunlik kutish tugamagan buyurtmalar */
    pending: number;
    /** Hali xaridorga yetmagan buyurtmalar: balansda bor, kutish boshlanmagan */
    inTransit: number;
    /** Yo'ldagi buyurtmalar soni */
    transitOrders: number;
    /** Davr ichidagi xizmat to'lovlari (logistika, reklama, saqlash) */
    charges: number;
    /** Eng yaqin ochilish sanasi (ISO) yoki null */
    nextDate: string | null;
    /** Eng yaqin ochilishning aniq vaqti (ISO) yoki null */
    nextAt: string | null;
    nextAmount: number;
  };
  /** Kunlar bo'yicha ochilish jadvali — faqat puli hali kelmagan kunlar */
  days: PayoutDay[];
  /** Jadval bo'yicha KELGUSI to'lov kunlari (kamida uchta) */
  plan: PayoutPlanDay[];
  /** Uzum o'tkazgan to'lovlar — eng yangisi birinchi */
  history: PayoutHistoryRow[];
  /** Puli hali kelmagan buyurtmalar: avval ochilganlar, keyin kutilayotganlar, oxirida yo'ldagilar */
  orders: PayoutOrder[];
  /** Tezkor yechib olish mezonlari */
  instant: {
    /** Barcha tekshirsa bo'ladigan mezonlar bajarildimi (null — noma'lum qolganlari bor) */
    eligible: boolean | null;
    checks: PayoutCheck[];
  };
}

// ─────────────────────────── Admin: kompaniya ichi ───────────────────────────

/** GET /admin/companies/:id — kompaniya nimadan iborat (faqat o'qish) */
export interface AdminCompanyDetail {
  id: string;
  name: string;
  createdAt: string;
  onboarded: boolean;
  /** Seed yaratgan namunaviy kompaniya (haqiqiy mijoz emas) */
  demo: boolean;
  plan: PlanId;
  planActive: boolean;
  expiresAt: string | null;
  members: { id: string; name: string; username: string | null; telegramId: string; role: string }[];
  /** Uzum kabinetlari — kalitning o'zi qaytarilmaydi */
  cabinets: { id: string; label: string; status: string; lastSyncAt: string | null; lastError: string | null }[];
  stores: {
    id: string;
    title: string;
    uzumShopId: string | null;
    status: string;
    products: number;
    skus: number;
    orders: number;
    lastOrderAt: string | null;
  }[];
  totals: {
    products: number;
    /** Arxivda bo'lmagan SKU'lar */
    skus: number;
    /** Tannarxi kiritilgan (arxivda bo'lmagan) SKU'lar */
    withCost: number;
    stockUnits: number;
    /** Qoldiq × (tannarx + qo'shimcha xarajat) — tannarxi bor SKU'lar bo'yicha */
    stockCost: number;
    /** Qoldiq × joriy narx */
    stockRetail: number;
    /** Kutilayotgan tushum: hammasi joriy narxda sotilsa Uzum komissiya va logistikadan keyin to'laydigan summa */
    stockPayout: number;
    /** Kutilayotgan foyda: tushum − tannarx − soliq (faqat tannarxi kiritilganlar) */
    stockProfit: number;
    /** Qoldig'i bor, tannarxi kiritilmagan — foydaga kirmagan */
    stockUnitsNoCost: number;
    stockSkusNoCost: number;
  };
}

/** GET /admin/companies/:id/products — bitta SKU qatori */
export interface AdminCompanySkuRow {
  id: string;
  productId: string;
  title: string;
  /** Variant nomi (rang, o'lcham) — mahsulot nomi bilan bir xil bo'lsa null */
  variant: string | null;
  sku: string;
  imageUrl: string | null;
  storeTitle: string;
  price: number;
  oldPrice: number;
  purchasePrice: number;
  extraCost: number;
  stock: number;
  /** Qoldiq × (tannarx + qo'shimcha); tannarx kiritilmagan bo'lsa 0 */
  stockCost: number;
  /** Bir donadan tushum: narx − Uzum komissiyasi − logistika */
  payoutPerUnit: number;
  /** Qoldiq × bir donadan tushum */
  stockPayout: number;
  /** Komissiya va logistika shu SKU'ning sotuvidan ('sales') yoki taxmin ('estimate') */
  payoutSource: 'sales' | 'estimate';
  archived: boolean;
  /** Uzum Market'dagi sahifa (tovar Uzum ID'si bo'lmasa null) */
  uzumUrl: string | null;
}

// ─────────────────────────── Kartochka SEO (/cards) ───────────────────────────

/** Kartochka matni qayerdan: Seller API (faqat nom), sotuvchi joylagan yoki qo'llangan qoralama */
export type CardContentSource = 'seller_api' | 'manual' | 'draft';

export interface CardContentDto {
  lang: CardLang;
  title: string;
  descriptionHtml: string;
  source: CardContentSource;
  /** Seller API'dan kelgan (saqlanmagan) nomda null */
  updatedAt: string | null;
}

export interface CardKeywordDto {
  id: string;
  text: string;
  /** Faqat sotuvchi import qilgan talab (ko'rishlar); taxmin emas */
  demand: number | null;
  source: 'seller' | 'auto' | 'import';
  status: 'active' | 'excluded';
}

export interface CardDraftDto {
  id: string;
  lang: CardLang;
  title: string;
  descriptionHtml: string;
  usp: string[];
  /** ai_chat — bepul chatbot javobidan; manual — sotuvchi o'zi yozgan */
  source: 'ai_chat' | 'manual';
  /** applied — sotuvchi Uzum kabinetiga qo'ydim deb belgilagan */
  status: 'draft' | 'applied';
  scoreBefore: number | null;
  scoreAfter: number | null;
  createdAt: string;
  appliedAt: string | null;
}

/** Ballni qayta hisoblash uchun matndan tashqari ma'lumotlar (sayt jonli hisoblaydi) */
export interface CardAuditContext {
  category: string | null;
  reviews: { count: number; rating: number; answered: number | null } | null;
  health: { blocked: boolean; returnedPct: number | null; hasImage: boolean } | null;
}

export interface CardListRow {
  productId: string;
  title: string;
  imageUrl: string | null;
  category: string | null;
  storeTitle: string;
  uzumUrl: string | null;
  score: number;
  /** Bo'lim bo'yicha foiz (0..100); ma'lumot yo'q bo'lsa null */
  sections: Record<CardSectionId, number | null>;
  /** Oxirgi 30 kun (Toshkent kuni) */
  revenue30: number;
  profit30: number;
  units30: number;
  stock: number;
  /** Ustuvorlik: 30 kunlik tushum × ballgacha yetmagan ulush × omborda borligi */
  opportunity: number;
  titleLangs: CardLang[];
  descriptionLangs: CardLang[];
  keywordsCount: number;
  draftStatus: 'none' | 'draft' | 'applied';
  appliedAt: string | null;
}

export interface CardListResponse extends Paginated<CardListRow> {
  totals: {
    cards: number;
    avgScore: number;
    /** Ball 60 dan past */
    lowScore: number;
    withDescription: number;
    applied: number;
  };
}

export interface CardReviewInsights {
  count: number;
  rating: number;
  answered: number;
  /** [1★, 2★, 3★, 4★, 5★] */
  distribution: number[];
  /** Sharhlardagi "Afzalliklari:" qismlari */
  pros: string[];
  /** Sharhlardagi "Kamchiliklari:" qismlari va past baholi sharhlar */
  cons: string[];
  recent: { rating: number; text: string; date: string }[];
}

export interface CardImpact {
  appliedAt: string;
  /** Qo'llashdan oldingi va keyingi teng kunlar (ko'pi bilan 14) */
  days: number;
  before: { revenue: number; units: number; orders: number };
  after: { revenue: number; units: number; orders: number };
}

export interface CardDetailResponse {
  product: {
    id: string;
    title: string;
    imageUrl: string | null;
    category: string | null;
    brand: string | null;
    storeTitle: string;
    uzumProductId: string | null;
    uzumUrl: string | null;
    blocked: boolean;
    returnedPct: number;
    /** Variant nomlari — AI so'roviga fakt sifatida beriladi */
    skuTitles: string[];
  };
  contents: CardContentDto[];
  keywords: CardKeywordDto[];
  drafts: CardDraftDto[];
  reviews: CardReviewInsights;
  sales: { revenue30: number; profit30: number; units30: number; stock: number };
  auditContext: CardAuditContext;
  /** Server hisoblagan joriy ball (sayt matn o'zgarganda o'zi qayta hisoblaydi) */
  audit: CardAuditResult;
  impact: CardImpact | null;
}

// ─────────────────────────── Oylik maqsadlar (Boshqaruv paneli) ───────────────────────────

/**
 * Oy natijasi — Boshqaruv panelidagi raqamlar bilan AYNAN bir xil ta'rif:
 * sof foyda davr xarajatlaridan keyin, marja = sof foyda ÷ tushum, dona —
 * bekor qilinmagan va qaytmagan sotuv (panelning `unitsSold`i).
 */
export interface GoalMetrics {
  revenue: number;
  netProfit: number;
  units: number;
  /** Foizda, 2 xona (18.42) */
  marginPct: number;
}

/** Maqsad yoki taklif; `null` — bu ko'rsatkich kuzatilmaydi */
export interface GoalTargets {
  revenue: number | null;
  netProfit: number | null;
  units: number | null;
  marginPct: number | null;
}

/** GET /dashboard/goals */
export interface GoalsResponse {
  /** 'YYYY-MM' — Toshkent kalendari bo'yicha joriy oy */
  month: string;
  /** Oyning nechanchi kuni (sarlavhadagi "24-kun / 31") */
  dayOfMonth: number;
  daysInMonth: number;
  /**
   * Oy boshidan o'tgan vaqt KASR kunlarda (24-kuni soat 10:00 da 23.42; kamida 1).
   * Sur'at belgisi, prognoz va "kuniga kerak" shu bilan hisoblanadi.
   */
  elapsedDays: number;
  currency: string;
  actual: GoalMetrics;
  /** Saqlangan maqsad (CompanySetting 'goals:YYYY-MM'); saqlanmagan bo'lsa null */
  target: GoalTargets | null;
  /**
   * O'tgan oy × 1,1 (marja — o'tgan oyniki, chegara sifatida). O'tgan oyda
   * sotuv bo'lmasa null; o'tgan oy zarar bo'lsa sof foyda va marja taklifi null.
   */
  suggested: GoalTargets | null;
  lastMonth: GoalMetrics | null;
  /**
   * Oy oxiri prognozi. Tushum va dona — o'tgan kunlar sur'ati bo'yicha chiziqli;
   * sof foyda — tovarlar foydasi sur'ati minus kutilayotgan davr xarajatlari.
   */
  forecast: { revenue: number; netProfit: number; units: number };
  /**
   * Qolgan kunlarda kuniga qancha kerak (maqsadga yetilgan bo'lsa 0; oxirgi
   * kuni — butun qoldiq). Maqsad saqlanmagan bo'lsa null, saqlanmagan
   * ko'rsatkich uchun ham null. Sof foydada hali tushmagan kutilgan davr
   * xarajati ham hisobga olingan.
   */
  needPerDay: { revenue: number | null; netProfit: number | null; units: number | null } | null;
  /** 'company' — do'kon filtri tanlangan bo'lsa ham hisob barcha do'konlar bo'yicha */
  scope: 'company' | 'store';
}

/** PUT /dashboard/goals — berilmagan yoki null kalit shu maqsadni olib tashlaydi */
export interface GoalsUpdateRequest {
  month: string;
  revenue?: number | null;
  netProfit?: number | null;
  units?: number | null;
  marginPct?: number | null;
}

/** PUT /dashboard/goals javobi; hamma maqsad olib tashlansa target null */
export interface GoalsUpdateResponse {
  month: string;
  target: GoalTargets | null;
}

// ─────────────────────────── Bugun nima qilish kerak (Boshqaruv paneli) ───────────────────────────

/**
 * Vazifa turi — har biri bitta tekshiruv (apps/api routes/today.ts):
 *  loss    — da'vo yuborilmagan yo'qotish (Uzum qoplashi kerak bo'lgan pul);
 *  review  — javobsiz salbiy (≤ 3★) sharh, oxirgi 30 kun;
 *  cost    — 30 kunda sotilgan, lekin tannarxi kiritilmagan SKU;
 *  fbs     — sotuvchi yig'ishi kerak bo'lgan yangi FBS/DBS buyurtma;
 *  stock   — bugun buyurtma berilsa ham tovar kelguncha tugaydigan qoldiq;
 *  storage — pullik saqlash haftadan haftaga o'sdi.
 */
export type TodayTaskKind = 'loss' | 'review' | 'cost' | 'fbs' | 'stock' | 'storage';
export type TodayTaskLevel = 'danger' | 'warn' | 'info';

export interface TodayTask {
  /**
   * Qator kaliti: bitta obyekt — "loss:<id>", "review:<id>", "cost:<skuId>",
   * "fbs:<orderId>", "stock:<skuId>", "storage:<YYYY-Www>"; bir turdagi bir
   * nechta obyekt bitta qatorga yig'ilganda — "<kind>:*".
   */
  key: string;
  kind: TodayTaskKind;
  level: TodayTaskLevel;
  /** O'zbekcha matn (sayt uch tilda `kind` + `params` dan o'zi yasaydi) */
  title: string;
  body: string;
  /** Xavf ostidagi pul, so'm. Halol raqam bo'lmasa (sharh) — null, hech qachon taxmin qilinmaydi */
  amount: number | null;
  link: string;
  cta: string;
  /** Tarifda bu bo'lim faqat ko'rish uchun ochiq ('preview') yoki yopiq */
  locked?: boolean;
  /** Qatordagi obyektlar soni (bitta obyekt — 1) */
  count: number;
  /** "Bajarildi" / "Keyinroq" shu obyekt kalitlariga yoziladi (guruhda — har biriga) */
  keys: string[];
  /** Matnni tilga moslash uchun xom qiymatlar (son, ISO sana, SKU kodi) */
  params: Record<string, string | number>;
}

/** Ishga tushgan va hech narsa topmagan tekshiruv — "Hammasi nazoratda" ro'yxati uchun */
export interface TodayCheck {
  kind: TodayTaskKind;
  label: string;
}

/** GET /dashboard/today — davr tanlagichiga bog'liq emas, "bugun" — Toshkent savdo kuni */
export interface TodayResponse {
  /** Toshkent savdo kuni, YYYY-MM-DD */
  date: string;
  items: TodayTask[];
  cleared: TodayCheck[];
  /**
   * Uzum bugun jadval bo'yicha o'tkazgan to'lov — sinxron uni allaqachon qayd
   * etgan bo'lsa (PayoutRecord). Kabinetdagi kabi haq bilan birga (amount +
   * fee). Bugun to'lov kuni bo'lmasa yoki hali qayd etilmagan bo'lsa null.
   * Vazifa emas, faqat kontekst.
   */
  payoutToday: number | null;
  /** Foydalanuvchi "Bajarildi" yoki "Keyinroq" deb yashirgan obyektlar soni */
  hidden: number;
}

export type TodayAction = 'done' | 'snooze' | 'reset';

/** PATCH /dashboard/today/:key — `keys` berilsa amal har biriga (guruh qatori) */
export interface TodayActionRequest {
  action: TodayAction;
  keys?: string[];
}

export interface TodayActionResponse {
  action: TodayAction;
  keys: string[];
  /** 'snooze' — qachongacha yashiriladi (keyingi Toshkent kunining boshi, ISO) */
  snoozeUntil: string | null;
}

// ─────────────────────────── Qaytarish va bekor qilish (Boshqaruv paneli) ───────────────────────────

/**
 * Davr bo'yicha qaytarish va bekor qilish xulosasi — YAGONA ta'rif
 * (apps/api services/returns.ts `summarizeReturns`). Boshqaruv panelidagi
 * karta, "Qaytarishlar" sahifasi jamlari va Sotuv voronkasidagi qaytgan /
 * bekor qilingan dona va summa shu bilan bir xil chiqadi:
 *  • davr — BUYURTMA sanasi bo'yicha (Uzum qaytarish sanasini bermaydi);
 *  • qaytarish ulushi = qaytgan dona ÷ (xaridor qabul qilgan + qaytgan dona);
 *  • bekor qilish ulushi = bekor qilingan dona ÷ buyurtma qilingan barcha dona;
 *  • summa — sotuv narxi × dona, so'm.
 */
export interface ReturnsSummary {
  /** Xaridor qabul qilgan dona — qaytarish ulushining asosi (yo'ldagilar kirmaydi) */
  soldUnits: number;
  /** Davrda buyurtma qilingan barcha dona: sotilgan + yo'lda + bekor + qaytgan */
  orderedUnits: number;
  /** Qaytgan dona (qisman qaytishlar bilan), summa va ulush (%, 2 xona) */
  returned: { qty: number; amount: number; rate: number };
  /** Bekor qilingan dona, summa va ulush (%, 2 xona) */
  canceled: { qty: number; amount: number; rate: number };
  /**
   * Bekor qilinganlar ichidan buyurtmada tovar bo'lmagani ("Товара не оказалось
   * в заказе") — Uzum yo'qotgan, kompensatsiya qiladi. `canceled` ga kirgan;
   * ulush — buyurtma qilingan barcha donadan.
   */
  missing: { qty: number; amount: number; rate: number };
  /**
   * Qaytarishlar orasida eng ko'p uchragan HAQIQIY sabab — Uzum bergan asl
   * matn (sayt uni "Qaytarishlar" sahifasidagi qoidalar bilan tarjima qiladi).
   * Sababsizlar (bo'sh matn, "Клиент не указал причину") hisobga olinmaydi;
   * haqiqiy sabab umuman bo'lmasa null. `share` — barcha qaytgan donadan, %.
   */
  topReason: { raw: string; qty: number; share: number } | null;
  /** Eng ko'p qaytgan SKU (katalogdagi); `rate` — shu SKU ning o'z qaytarish ulushi, % */
  topSku: {
    skuId: string;
    productId: string;
    sku: string;
    title: string;
    /** Mahsulot nomi — SKU nomi faqat variant ("ЧЕРН") bo'lsa, qaysi tovar ekani shundan */
    productTitle: string;
    imageUrl: string | null;
    qty: number;
    amount: number;
    rate: number;
  } | null;
}

/** GET /dashboard/returns — tanlangan davr va taqqoslash davri (`?compare=`, standart — oldingi teng davr) */
export interface DashboardReturnsResponse {
  period: Period;
  previousPeriod: Period;
  current: ReturnsSummary;
  /**
   * Oldingi davrda buyurtma bo'lmasa yoki u saqlangan tarixdan tashqarida
   * bo'lsa (taqqoslab bo'lmaydi — DashboardResponse.comparePeriod null) null
   */
  previous: ReturnsSummary | null;
  /**
   * Ulush o'zgarishi FOIZ PUNKTIDA (joriy − oldingi, 1 xona). Oldingi davr
   * bo'lmasa null; ulushlardan birining asosi 0 bo'lsa o'sha kalit null.
   */
  deltaPp: { returned: number | null; canceled: number | null } | null;
}

// ─────────────────────────── Jamoa va takliflar (/team) ───────────────────────────

export type MemberRole = CompanySummary['role'];

/** GET /company/members — bitta a'zo */
export interface TeamMemberRow {
  /** A'zolik yozuvining id'si (PATCH/DELETE /company/members/:id) */
  id: string;
  userId: string;
  name: string;
  username: string | null;
  photoUrl: string | null;
  role: MemberRole;
  /** Ko'rinish shabloni; egasida doim null */
  view: MemberView | null;
  /** So'rov yuborgan foydalanuvchining o'zimi */
  isSelf: boolean;
  createdAt: string;
}

export interface TeamMembersResponse {
  members: TeamMemberRow[];
  /** Tarif bo'yicha a'zolar limiti */
  limit: number;
  used: number;
  /** Joriy foydalanuvchi jamoani boshqara oladimi (egasi) */
  canManage: boolean;
}

/** Faol taklif havolasi — havolaning o'zi hech qachon qaytarilmaydi (faqat yaratilganda bir marta) */
export interface TeamInviteRow {
  id: string;
  role: Exclude<MemberRole, 'owner'>;
  view: MemberView | null;
  createdAt: string;
  expiresAt: string;
  /** Kim yaratgan; foydalanuvchi o'chirilgan bo'lsa null */
  createdBy: string | null;
}

export interface TeamInvitesResponse {
  invites: TeamInviteRow[];
}

/** POST /company/invites — havola FAQAT shu javobda, bir marta */
export interface TeamInviteCreated {
  invite: TeamInviteRow;
  url: string;
}

/** GET /invites/:token — ochiq oldindan ko'rish (kirmagan foydalanuvchiga ham) */
export interface InvitePreviewResponse {
  companyName: string;
  role: Exclude<MemberRole, 'owner'>;
  view: MemberView | null;
  expiresAt: string;
  /** Taklif qilgan odamning ismi; noma'lum bo'lsa null */
  inviterName: string | null;
  /** Kirgan foydalanuvchi allaqachon shu jamoada (kirmagan bo'lsa yo'q) */
  alreadyMember?: boolean;
  /** Kirgan foydalanuvchi a'zo bo'lsa — kompaniya id'si (o'tish uchun) */
  companyId?: string;
}

/** POST /invites/:token/accept */
export interface InviteAcceptResponse {
  companyId: string;
  companyName: string;
  role: Exclude<MemberRole, 'owner'>;
  view: MemberView | null;
}
