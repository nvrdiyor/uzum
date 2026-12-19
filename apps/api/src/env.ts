import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * `.env` ni yuqoriga qarab qidiradi — manba (`src`) va yig'ilgan (`dist`) holatda
 * bir xil ishlashi uchun (apps/bot/src/lib/env.ts bilan bir xil mantiq).
 */
function loadEnv(): void {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 7; i += 1) {
    const candidate = path.join(dir, '.env');
    if (fs.existsSync(candidate)) {
      dotenv.config({ path: candidate });
      break;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  dotenv.config();
}

loadEnv();

const bool = (v: string | undefined, def = false): boolean => {
  if (v === undefined) return def;
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
};

const num = (v: string | undefined, def: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
};

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: num(process.env.API_PORT ?? process.env.PORT, 4000),
  host: process.env.API_HOST ?? '0.0.0.0',

  /** Sayt manzili (CORS + Telegram login uchun domain) */
  webUrl: process.env.WEB_URL ?? 'http://localhost:5173',

  /**
   * Web Push (telefonga tepadan chiqadigan bildirishnoma) — VAPID kalitlari.
   * Yaratish: `npx web-push generate-vapid-keys`. Bo'lmasa push o'chiq turadi.
   */
  push: {
    publicKey: (process.env.VAPID_PUBLIC_KEY ?? '').trim(),
    privateKey: (process.env.VAPID_PRIVATE_KEY ?? '').trim(),
    /** Push xizmatlari muammo bo'lsa bog'lanish uchun: https:// yoki mailto: */
    subject: (process.env.VAPID_SUBJECT ?? '').trim(),
  },
  apiUrl: process.env.API_URL ?? 'http://localhost:4000',

  databaseUrl: process.env.DATABASE_URL ?? 'file:./prisma/dev.db',

  /** 32+ belgidan iborat maxfiy kalit — sessiya tokenlari uchun */
  sessionSecret: process.env.SESSION_SECRET ?? 'dev-session-secret-change-me-please-32ch',
  /** 32 bayt hex (64 belgi) — API kalitlarni AES-256-GCM bilan shifrlash uchun */
  encryptionKey: process.env.ENCRYPTION_KEY ?? '',

  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN ?? '',
    botUsername: process.env.TELEGRAM_BOT_USERNAME ?? 'savdoiq_bot',
    adminIds: (process.env.TELEGRAM_ADMIN_IDS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  },

  /**
   * Administrator login/parol bilan kirishi (Telegramsiz).
   * Parol xesh ko'rinishida saqlanadi: ADMIN_PASSWORD_HASH (scrypt$salt$hash).
   * Qulaylik uchun ADMIN_PASSWORD ham qabul qilinadi — u ishga tushganda xeshlanadi.
   */
  admin: {
    username: (process.env.ADMIN_USERNAME ?? '').trim(),
    passwordHash: (process.env.ADMIN_PASSWORD_HASH ?? '').trim(),
    password: process.env.ADMIN_PASSWORD ?? '',
    /** Admin hisobi uchun barqaror telegramId (Telegram bilan to'qnashmasligi uchun manfiy) */
    telegramId: process.env.ADMIN_TELEGRAM_ID ?? '-1',
  },

  /**
   * Ishlab chiqarishda "Demo rejimda kirish" faqat shu bayroq bilan ochiladi
   * (va faqat UZUM_MODE=demo bo'lganda). Ilgari UZUM_MODE=demo ning o'zi yetarli
   * edi — setup-server.sh esa aynan shuni yozadi, ya'ni haqiqiy sayt ham demo
   * kirishni ochib qo'yardi.
   */
  demoLogin: bool(process.env.DEMO_LOGIN, false),

  uzum: {
    baseUrl: process.env.UZUM_API_BASE ?? 'https://api-seller.uzum.uz/api/seller-openapi',
    /** demo — real API'siz ishlash (namunaviy ma'lumot generatsiya qilinadi) */
    mode: (process.env.UZUM_MODE ?? 'demo') as 'demo' | 'live',
    timeoutMs: num(process.env.UZUM_TIMEOUT_MS, 30_000),
    maxRetries: num(process.env.UZUM_MAX_RETRIES, 3),
    rpsLimit: num(process.env.UZUM_RPS, 3),
  },

  sync: {
    /** Ishchi jarayon API bilan birga ishga tushsinmi */
    inProcessWorker: bool(process.env.SYNC_IN_PROCESS, true),
    pollMs: num(process.env.SYNC_POLL_MS, 3_000),
    concurrency: num(process.env.SYNC_CONCURRENCY, 2),
    /*
     * Tarix yuklash (backfill, services/sync.ts) Uzum'ga oddiy sinxrondan ancha
     * sekin murojaat qiladi: 2026-10-11 da Uzum server manzilimizni to'sib
     * qo'ygan, shuning uchun fondagi ish hech qachon yuk cho'qqisini yaratmasligi kerak.
     */
    /** Tarix yuklash: sekundiga so'rovlar (oddiy sinxron — UZUM_RPS, standart 3) */
    backfillRps: num(process.env.SYNC_BACKFILL_RPS, 1),
    /** Tarix yuklash: barcha jarayonlar bo'yicha soatiga ko'pi bilan shuncha so'rov */
    backfillHourlyCap: num(process.env.SYNC_BACKFILL_HOURLY_CAP, 1_200),
    /** Tarix yuklash yurmaydigan soatlar (Toshkent vaqti, "boshi-oxiri"); tungi sinxron jadvali bilan bir xil */
    backfillQuietHours: process.env.SYNC_BACKFILL_QUIET_HOURS ?? '0-9',
  },

  billing: {
    paymeMerchantId: process.env.PAYME_MERCHANT_ID ?? '',
    paymeKey: process.env.PAYME_KEY ?? '',
    clickMerchantId: process.env.CLICK_MERCHANT_ID ?? '',
    clickServiceId: process.env.CLICK_SERVICE_ID ?? '',
    clickSecret: process.env.CLICK_SECRET ?? '',
    /** Qo'lda to'lov uchun karta ma'lumotlari (botda ko'rsatiladi) */
    manualCard: process.env.MANUAL_CARD ?? '',
    manualCardOwner: process.env.MANUAL_CARD_OWNER ?? '',
  },

  rateLimit: {
    windowMs: num(process.env.RATE_WINDOW_MS, 60_000),
    max: num(process.env.RATE_MAX, 300),
  },

  logLevel: process.env.LOG_LEVEL ?? 'info',
  trustProxy: bool(process.env.TRUST_PROXY, false),
} as const;

export function assertProdConfig(): string[] {
  const problems: string[] = [];
  if (!env.isProd) return problems;
  if (env.sessionSecret.length < 32) problems.push('SESSION_SECRET kamida 32 belgi bo‘lishi kerak');
  if (!/^[0-9a-fA-F]{64}$/.test(env.encryptionKey))
    problems.push('ENCRYPTION_KEY 64 ta hex belgidan iborat bo‘lishi kerak (32 bayt)');
  if (!env.telegram.botToken) problems.push('TELEGRAM_BOT_TOKEN kiritilmagan');
  return problems;
}
