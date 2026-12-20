/**
 * Odam o'qiydigan sana va vaqt (2026-12-20): "12-dekabr", "Oktabr 2026",
 * "5 daqiqa oldin", "kecha, 18:40". Jonli sotuv kartasi va Yil yakunlari uchun.
 *
 * Oy nomlari qo'lda: `Intl` o'zbek tilida brauzerga qarab har xil (ba'zan
 * "M12" yoki inglizcha) chiqaradi. Vaqt doim Toshkent bo'yicha — savdo kuni
 * ham shu (shared BUSINESS_TZ_OFFSET_MS), telefon boshqa mintaqada bo'lsa ham.
 */
import type { Lang } from '@savdoiq/shared';

const TZ = 'Asia/Tashkent';

const MONTHS: Record<Lang, { nom: string[]; gen: string[] }> = {
  uz: {
    nom: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
    gen: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  },
  ru: {
    nom: ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
    gen: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  },
  en: {
    nom: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    gen: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
};

/** Dushanbadan boshlab */
const WEEKDAYS: Record<Lang, string[]> = {
  uz: ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'],
  ru: ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
};

const WEEKDAYS_SHORT: Record<Lang, string[]> = {
  uz: ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'],
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
};

const cap = (s: string): string => (s ? s[0]!.toLocaleUpperCase() + s.slice(1) : s);

/** "Oktabr" / "Октябрь" / "October" — oy nomi bosh harf bilan */
export function monthName(monthIndex: number, lang: Lang): string {
  return cap((MONTHS[lang] ?? MONTHS.uz).nom[monthIndex] ?? '');
}

/** "YYYY-MM" → "Oktabr 2026" */
export function monthYear(ym: string, lang: Lang): string {
  return `${monthName(Number(ym.slice(5, 7)) - 1, lang)} ${ym.slice(0, 4)}`;
}

/** "YYYY-MM-DD" → "12-dekabr" / "12 декабря" / "December 12" */
export function dayMonth(iso: string, lang: Lang): string {
  const day = Number(iso.slice(8, 10));
  const m = Number(iso.slice(5, 7)) - 1;
  const names = MONTHS[lang] ?? MONTHS.uz;
  if (lang === 'en') return `${names.gen[m]} ${day}`;
  if (lang === 'ru') return `${day} ${names.gen[m]}`;
  return `${day}-${names.gen[m]}`;
}

/** Hafta kuni nomi, 0 — dushanba */
export function weekdayName(index: number, lang: Lang, short = false): string {
  return ((short ? WEEKDAYS_SHORT : WEEKDAYS)[lang] ?? WEEKDAYS.uz)[index] ?? '';
}

/** ISO vaqt → "14:02" (Toshkent) */
export function timeHM(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ }).format(d);
}

/** ISO vaqtning Toshkentdagi sanasi (YYYY-MM-DD) */
export function tashkentDate(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return new Date(d.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);
}

const REL: Record<Lang, { now: string; min: string; yesterday: string }> = {
  uz: { now: 'hozirgina', min: '{n} daqiqa oldin', yesterday: 'kecha' },
  ru: { now: 'только что', min: '{n} мин назад', yesterday: 'вчера' },
  en: { now: 'just now', min: '{n} min ago', yesterday: 'yesterday' },
};

/**
 * Tasma uchun vaqt: bir daqiqadan yangi — "hozirgina", bir soatgacha —
 * "N daqiqa oldin", bugun — "14:02", kecha — "kecha, 18:40", undan eski —
 * "12-dekabr, 18:40".
 */
export function relativeTime(iso: string, now: Date, lang: Lang): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const r = REL[lang] ?? REL.uz;
  const diffMin = Math.floor((now.getTime() - d.getTime()) / 60_000);
  if (diffMin < 1) return r.now;
  if (diffMin < 60) return r.min.replace('{n}', String(diffMin));
  const day = tashkentDate(d);
  const today = tashkentDate(now);
  if (day === today) return timeHM(d);
  const yesterday = tashkentDate(new Date(now.getTime() - 86_400_000));
  if (day === yesterday) return `${r.yesterday}, ${timeHM(d)}`;
  return `${dayMonth(day, lang)}, ${timeHM(d)}`;
}
