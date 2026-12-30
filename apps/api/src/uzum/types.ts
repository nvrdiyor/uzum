/**
 * Uzum Seller API adapteri — umumiy tiplar (shartnoma).
 *
 * Bu fayl butun loyiha uchun yagona haqiqat manbai: sinxronizatsiya ishchisi,
 * route'lar va bot faqat shu tiplarga tayanadi. `LiveUzumClient` (real API) va
 * `DemoUzumClient` (namunaviy ma'lumot) ikkalasi ham `UzumClient` ni to'liq bajaradi.
 *
 * Kelishuvlar:
 *  - barcha `id` maydonlari **string** (Uzum raqamli id qaytarsa ham string'ga o'giriladi);
 *  - pul qiymatlari **UZS**, butun songa yaqinlashtirilgan;
 *  - sanalar **ISO-8601 string** (`2026-09-03T10:15:00.000Z`);
 *  - ma'lumot topilmasa — bo'sh massiv yoki 0/'' qaytariladi, exception tashlanmaydi.
 */

/** Adapter rejimi: demo — namunaviy ma'lumot, live — haqiqiy Uzum API */
export type UzumMode = 'demo' | 'live';

/** Yetkazib berish sxemasi */
export type UzumDeliveryType = 'FBO' | 'FBS' | 'DBS';

/** Yo'qotish turi */
export type UzumLossType = 'lost' | 'damaged' | 'not_delivered';

/** Yo'qotish bo'yicha da'vo holati */
export type UzumLossStatus = 'open' | 'claimed' | 'compensated' | 'rejected';

/** Xarajat kategoriyasi (Expense modeliga mos) */
export type UzumExpenseCategory =
  | 'commission'
  | 'logistics'
  | 'marketing'
  | 'storage'
  /** Uzum yechib olish haqi — nomidan aniqlanadi (shared payoutFeeKind) */
  | 'payout_fee'
  | 'tax'
  | 'other';

// ─────────────────────────── Katalog ───────────────────────────

/** Kabinetdagi do'kon (magazin) */
export interface UzumShop {
  id: string;
  title: string;
  status?: string;
}

/** Mahsulot varianti (o'lcham/rang) */
export interface UzumSku {
  id: string;
  sku: string;
  barcode?: string;
  title: string;
  imageUrl?: string;
  /**
   * Xaridor to'laydigan HAQIQIY narx. Aksiya faol bo'lsa — aksiya narxi,
   * aks holda ro'yxat narxi. Uzum kabinetidagi "Narxi" ustuni shu.
   */
  price: number;
  /** Chegirmasiz (ro'yxat) narxi — aksiya bo'lsa shu yerda qoladi */
  oldPrice?: number;
  /** Faol aksiya nomi (masalan "14.09-22.09 Hafta chegirmalari") */
  promoName?: string;
  weightGr?: number;
  volumeL?: number;
  /** Uzum omborida faol qoldiq (FBO) — katalog javobidagi quantityActive */
  quantityFbo?: number;
  /** O'z omborida (FBS) — quantityFbs */
  quantityFbs?: number;
  /** Band qilingan (kutilayotgan) miqdor */
  reserved?: number;
  /** Uzum kabinetida kiritilgan tannarx (bo'lsa) */
  purchasePrice?: number;
  /** Uzumda arxivlanganmi */
  archived?: boolean;
  /** Kategoriya bo'yicha komissiya, % */
  commissionPct?: number;
  /** Uzum hisoblagan bir dona uchun oylik saqlash to'lovi (paidStoragePriceItem) */
  storagePerItem?: number;
  /** MXIK (IKPU) — soliq klassifikatori kodi, katalogda `ikpu` */
  ikpu?: string;
  /** Aksiya tugash sanasi (ISO) — `specialOffer.endDate` */
  promoEndsAt?: string;
  /** Aksiya taklif narxi (mechanicPrice) — qo'shilmagan bo'lsa amaldagi narx EMAS */
  promoPrice?: number;
  /** Sotuvchi aksiyaga qo'shilganmi (inOffer) */
  promoJoined?: boolean;
  /** Uzum bu SKU'ni aksiyaga taklif qilganmi (hasRecommendation) */
  promoOffered?: boolean;
  /** Kartochka bloklanganmi */
  blocked?: boolean;
  /** Bloklash sababi */
  blockingReason?: string;
  /** Qaytarishlar ulushi, % (returnedPercentage) */
  returnedPct?: number;
  /** Yaroqsiz (brak) dona */
  qtyDefected?: number;
  /** Yo'qolgan dona */
  qtyMissing?: number;
  /**
   * Uzumda turgan, lekin sotuvda bo'lmagan dona: quantityAdditional +
   * quantityOnPhotoStudio + quantityArchived + quantityPending.
   */
  qtyElsewhere?: number;
  /** Uzumning umrbod hisoblagichi: sotilgan dona (yo'ldagilari bilan) */
  qtySold?: number;
  /** Uzumning umrbod hisoblagichi: bekor qilingan va qaytarilgan dona */
  qtyReturned?: number;
}

/** Mahsulot kartochkasi (bir nechta SKU bilan) */
export interface UzumProduct {
  id: string;
  title: string;
  category?: string;
  brand?: string;
  imageUrl?: string;
  status?: string;
  rating?: number;
  reviewsCount?: number;
  skus: UzumSku[];
}

// ─────────────────────────── Qoldiq ───────────────────────────

/** Bir kunlik qoldiq snapshot'i */
export interface UzumStock {
  skuId: string;
  fbo: number;
  fbs: number;
  reserved?: number;
  inTransit?: number;
  /** ISO sana (`YYYY-MM-DD` yoki to'liq ISO) */
  date: string;
}

// ─────────────────────────── Buyurtma ───────────────────────────

/** Buyurtma tarkibidagi pozitsiya */
export interface UzumOrderItem {
  /** Bog'lash kaliti — Uzum sku id yoki sotuvchi SKU kodi */
  skuId: string;
  skuCode?: string;
  title?: string;
  qty: number;
  sellPrice: number;
  commission?: number;
  logistics?: number;
  status?: string;
  /** Qaytarilgan dona (amountReturns) */
  returnedQty?: number;
  /** Uzum to'laydigan summa (sellerProfit — "yechib olish uchun") */
  payout?: number;
  /** Uzum kabinetida ko'rsatilgan tannarx (purchasePrice) */
  purchasePrice?: number;
  /** Uzum tomonidagi mahsulot id */
  productId?: string;
  /**
   * Bekor qilish yoki qaytarish sababi — Uzum `returnCause` (asl matni,
   * masalan "Отменён до получения"). Pozitsiya holati shundan aniqlanadi.
   */
  returnCause?: string;
  /** Faqat haqiqiy qaytarish uchun (tovar mijozga topshirilgandan keyin) */
  returnedAt?: string;
  /**
   * Uzum `withdrawnProfit` — shu pozitsiyadan sotuvchiga yechib berilgan summa.
   * Erta yechib olishda: yechilgan summa − 2,5% haq (haq alohida xarajat bo'lib keladi).
   */
  withdrawn?: number;
}

/** Buyurtma */
export interface UzumOrder {
  id: string;
  shopId: string;
  status: string;
  deliveryType: UzumDeliveryType;
  orderedAt: string;
  paidAt?: string;
  deliveredAt?: string;
  buyerCity?: string;
  totalAmount: number;
  commission?: number;
  logistics?: number;
  discount?: number;
  items: UzumOrderItem[];
}

// ─────────────────────────── Qaytarish / yo'qotish ───────────────────────────

/**
 * Qaytarish nakladnoyi pozitsiyasi — Uzum omboridan SOTUVCHIGA qaytarilgan
 * tovar (xaridor qaytarishi EMAS: u `finance/orders` dagi `amountReturns`).
 * Demo rejimda eski ma'no (mijoz qaytarishi) saqlangan, `status` bo'lmaydi.
 */
export interface UzumReturn {
  id: string;
  skuId: string;
  orderCode?: string;
  qty: number;
  amount: number;
  reason?: string;
  returnedAt: string;
  /** pending — yig'ilmoqda, completed — sotuvchiga topshirilgan, utilized — utilizatsiya qilingan, canceled — bekor qilingan */
  status?: 'pending' | 'completed' | 'canceled' | 'utilized';
  /** Uzum turi: DEFECTED (brak) | RETURN (oddiy) | FBS */
  kind?: string;
}

/** Uzum omboriga yetkazma (FBO nakladnoy) pozitsiyasi */
export interface UzumInvoiceItem {
  /** Sotuvchi SKU kodi (masalan `LOOTBOX-LBTMPPNK`) — katalogga shu bilan bog'lanadi */
  skuCode: string;
  title?: string;
  qty: number;
  accepted: number;
  purchasePrice?: number;
}

/** Uzum omboriga yetkazma (FBO nakladnoy) */
export interface UzumInvoice {
  id: string;
  /** Kabinetda ko'rinadigan raqam */
  number: string;
  /** draft | planned | in_transit | accepting (Uzum ombori qabul qilmoqda) | accepted | canceled */
  status: 'draft' | 'planned' | 'in_transit' | 'accepting' | 'accepted' | 'canceled';
  /** Uzum holat matni ("Stokda qabul qilingan") */
  statusText?: string;
  createdAt: string;
  plannedAt?: string;
  acceptedAt?: string;
  /** Qabul ombori ("Fullfilment Markazi") */
  destination?: string;
  items: UzumInvoiceItem[];
  /**
   * Tarkibini olib bo'lmadi (tarmoq xatosi): `items` bo'sh, lekin nakladnoy bo'sh
   * emas. Importer bunda bazadagi qatorlarga tegmaydi — aks holda bitta xato
   * nakladnoyning qabul qilingan donalarini keyingi sinxrongacha o'chirib yuborardi.
   */
  itemsFailed?: boolean;
}

/** Marketpleys aybi bilan yo'qolgan/shikastlangan tovar */
export interface UzumLoss {
  id: string;
  skuId: string;
  type: UzumLossType;
  scheme: 'FBO' | 'FBS';
  qty: number;
  amount: number;
  compensated: number;
  status: UzumLossStatus;
  happenedAt: string;
}

// ─────────────────────────── Saqlash / sharh / xarajat ───────────────────────────

/** Pullik saqlash (kunlik, SKU kesimida) */
export interface UzumStorageFee {
  skuId: string;
  date: string;
  qty: number;
  volumeL: number;
  amount: number;
}

/** Mijoz sharhi */
export interface UzumReview {
  id: string;
  productId?: string;
  skuId?: string;
  rating: number;
  text?: string;
  author?: string;
  publishedAt: string;
  answered?: boolean;
  answerText?: string;
}

/** Kunlik xarajat yozuvi */
export interface UzumExpense {
  date: string;
  category: UzumExpenseCategory;
  amount: number;
  note?: string;
  /**
   * Bu to'lov Uzumning "yechib olish uchun" (`sellerProfit`) summasida
   * ALLAQACHON ayrilgan — masalan, har bir buyurtma uchun mijozga yetkazish.
   * Foyda hisobida ikkinchi marta ayrilmaydi, ammo hisobdagi haqiqiy
   * balansni topish uchun kerak (Uzum uni balansdan ushlab qoladi).
   */
  inPayout?: boolean;
  /**
   * Mijozga YETKAZISH haqi (`logistics-volume`) qaysi buyurtma uchun
   * ushlangani — Uzum buyurtma raqami. Buyurtma pozitsiyasidagi
   * `logisticDeliveryFee` nominal tarif, haqiqiy ushlanma esa shu satr:
   * aksiya paytida Uzum uni 0 qilib yuboradi (2026-yil oktabr), pozitsiyada
   * esa baribir 5 250 turadi. Nol summali satr ham shu sabab saqlanadi.
   */
  deliveryOrderId?: string;
  /**
   * Uzum satrida `shopId` yo'q — sotuvchi darajasidagi to'lov (masalan, yechib
   * olish xizmati haqi). Bunday satr kabinetning HAR BIR do'koni so'rovida
   * qaytadi, shuning uchun sinxron uni faqat bitta do'konga yozadi.
   */
  sellerLevel?: boolean;
}

// ─────────────────────────── Klient shartnomasi ───────────────────────────

/**
 * Qaytgan ro'yxatning to'liqligi — massivning o'ziga sanalmaydigan (enumerable
 * emas) xossa bo'lib yopishtiriladi (`markList` / `listMeta`, http.ts), JSON'ga
 * tushmaydi va oddiy chaqiruvchiga ta'sir qilmaydi.
 *
 * Nega kerak (2026-10-24): klient xatoni yutib bo'sh ro'yxat qaytaradi,
 * `fetchAllPages` esa 200 sahifadan keyin jim to'xtaydi. Tarix yuklash "bu
 * kunlarda sotuv yo'q" bilan "Uzum javob bermadi / javob kesildi"ni ajrata
 * olmay, bo'shliqni "yuklandi" deb belgilab qo'yardi.
 */
export interface UzumListMeta {
  /** Sahifalar chegarasiga yetdi — javob kesilgan, oynani kichraytirib qayta so'rash kerak */
  truncated?: boolean;
  /** So'rov xato bilan tugadi (log matni) — ro'yxat bo'sh yoki chala */
  failed?: string;
}

/**
 * Uzum kabineti bilan ishlash uchun yagona interfeys.
 * Barcha `get*` metodlari xatolikda **bo'sh massiv** qaytaradi (throw qilmaydi) —
 * sinxronizatsiya bosqichi qulab tushmasligi uchun. Ro'yxat chala bo'lsa, unga
 * `UzumListMeta` belgisi yopishtiriladi.
 */
export interface UzumClient {
  /**
   * API kalitni tekshirish (sinxronizatsiyaning `auth` bosqichi).
   * `temporary` — tekshiruv o'tmadi, lekin sabab kalitda emas (aloqa uzilgan,
   * Uzum javob bermayapti yoki so'rovni tarmoq darajasida rad etyapti).
   * `diagnostic` — faqat log uchun: endpoint, HTTP status va Uzum javobi.
   */
  verify(): Promise<{ ok: boolean; message?: string; temporary?: boolean; diagnostic?: string }>;
  getShops(): Promise<UzumShop[]>;
  getProducts(shopId: string): Promise<UzumProduct[]>;
  getStocks(shopId: string): Promise<UzumStock[]>;
  getOrders(shopId: string, from: Date, to: Date): Promise<UzumOrder[]>;
  getReturns(shopId: string, from: Date, to: Date): Promise<UzumReturn[]>;
  getLosses(shopId: string, from: Date, to: Date): Promise<UzumLoss[]>;
  getStorageFees(shopId: string, from: Date, to: Date): Promise<UzumStorageFee[]>;
  /**
   * Sharhlar. Seller API'da sharh endpointi yo'q — live klient ularni uzum.uz
   * ochiq API'sidan mahsulot bo'yicha o'qiydi, shuning uchun mahsulot id'lari
   * beriladi (faqat sharhi bor mahsulotlar).
   */
  getReviews(shopId: string, from: Date, to: Date, productIds?: string[]): Promise<UzumReview[]>;
  /** Uzum omboriga yetkazmalar (FBO nakladnoylar) */
  getInvoices(shopId: string): Promise<UzumInvoice[]>;
  getExpenses(shopId: string, from: Date, to: Date): Promise<UzumExpense[]>;
  replyReview(shopId: string, reviewId: string, text: string): Promise<boolean>;
  /**
   * Shu klient orqali Uzum bu bo'limni 401/403 bilan rad etganmi (mahsulotlar
   * yoki moliyaviy buyurtmalar). Sinxron "kalit faqat do'kon ro'yxatini
   * beryapti" holatini shundan aniqlaydi. Demo klientda yo'q.
   */
  deniedAccess?(area: 'products' | 'orders', shopId: string): boolean;
}

/**
 * `createUzumClient` uchun parametrlar.
 * Majburiy qismi shartnoma bo'yicha: `{ apiKey, apiSecret?, seed?, mode? }`.
 * Qolganlari — ixtiyoriy (standart qiymatlar `env.uzum` dan olinadi).
 */
export interface UzumClientOptions {
  /** Uzum seller kabinetidagi API token (Bearer) */
  apiKey: string;
  /** Ba'zi integratsiyalarda ikkinchi kalit bo'lishi mumkin */
  apiSecret?: string | null;
  /** Demo ma'lumot uchun urug' (berilmasa `apiKey` ishlatiladi) */
  seed?: string;
  /** Rejim (berilmasa `env.uzum.mode`) */
  mode?: UzumMode;
  /** Boshqa base URL (test uchun) */
  baseUrl?: string;
  /** So'rov taymauti, ms */
  timeoutMs?: number;
  /** Qayta urinishlar soni */
  maxRetries?: number;
  /** Sekundiga so'rovlar chegarasi */
  rpsLimit?: number;
  /**
   * Har bir HTTP so'rovdan oldin chaqiriladi (RPS navbatidan keyin). Tarix
   * yuklash so'rovlarni sanaydi va soatlik chegarada xato tashlab to'xtaydi.
   */
  onRequest?: () => void;
  /** Demo ma'lumotda "bugun" nuqtasi (testlarni barqaror qilish uchun) */
  now?: Date;
}
