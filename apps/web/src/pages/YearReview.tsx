import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { Tone } from '@/components/ui';
import type { YearReviewResponse } from '@savdoiq/shared';
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  Crown,
  Flame,
  Info,
  MapPin,
  PackageCheck,
  PartyPopper,
  ReceiptText,
  Share2,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Trophy,
} from '@/components/icons';
import { Button, Card, EmptyState, ErrorState, ProductCell, Segmented, Skeleton, toast } from '@/components/ui';
import { StoreSwitcher } from '@/components/filters';
import { registerNamespace, useFormat, useLang, useT } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { dayMonth, monthName, weekdayName } from '@/lib/humanDate';
import { cn } from '@/lib/utils';
import { useSeesMoney } from '@/lib/view';
import { useUi } from '@/store/ui';

/**
 * Yil yakunlari (2026-12-20) — sotuvchining yili bitta sahifada, hikoya
 * kabi: katta raqamlar, oylar, eng yaxshi kun, ketma-ket sotuv, yil yulduzi
 * mahsulot, shaharlar va sotuv vaqtlari. Raqamlar panel bilan bir xil
 * qoidada (server routes/year-review.ts). Ulashish matnida pul yo'q —
 * sotuvchi uni guruhga yoki do'stlariga bemalol yubora olsin.
 */

registerNamespace('year', {
  uz: {
    pageTitle: 'Yil yakunlari',
    eyebrow: 'SavdoIQ · Yil yakunlari',
    heroTitle: 'Yilingiz shunday o‘tdi',
    heroStores: '{stores} uchun',
    range: '{from} — {to}',
    dataFrom: 'Ma’lumot {date}dan beri',
    clamped: 'Tarifingiz tarixi {date}dan — yil boshi hisobga kirmadi',
    back: 'Boshqaruv paneli',
    orders: 'Buyurtma',
    units: 'Sotilgan dona',
    revenue: 'Tushum',
    profit: 'Sof foyda',
    cities: 'Shahar',
    sum: 'so‘m',
    margin: 'marja {v}',
    monthsTitle: 'Oylar bo‘yicha',
    monthsSub: 'Har oy qancha sotdingiz',
    byRevenue: 'Tushum',
    byOrders: 'Buyurtma',
    bestMonth: 'Eng yaxshi oy — {m}',
    bestMonthBody: '{orders} ta buyurtma · {revenue}',
    bestDay: 'Eng yaxshi kun',
    bestDayBody: '{orders} ta buyurtma · {revenue}',
    streak: 'Ketma-ket sotuv',
    streakDays: '{n} kun',
    streakBody: '{from} — {to}: har kuni kamida bitta sotuv',
    active: 'Sotuvli kunlar',
    activeBody: '{n} kundan {active} kunida sotuv bo‘ldi',
    growth: 'O‘sish',
    growthBody: 'Kuniga {a} → {b} buyurtma (birinchi va oxirgi 30 kun)',
    growthFlat: 'Kuniga {a} → {b} buyurtma',
    avgCheck: 'O‘rtacha chek',
    avgCheckBody: '{n} ta xarid',
    buyout: 'Sotib olish',
    buyoutBody: 'Qaytarish {r} · bekor {c} ta',
    starTitle: 'Yil yulduzi',
    starSub: 'Eng ko‘p tushum keltirgan mahsulotlar',
    starUnits: '{n} dona sotildi',
    starShare: 'tushumning {v}',
    citiesTitle: 'Xaridorlaringiz',
    citiesSub: '{n} ta shahardan buyurtma keldi',
    whenTitle: 'Qachon sotasiz',
    whenSub: 'Hafta kunlari va soatlar',
    bestWeekday: 'Eng faol kun — {d}',
    bestHour: 'Eng faol soat — {h}',
    thanks: 'Rahmat, {year}!',
    thanksBody:
      '{orders} ta buyurtma — har biri kimningdir uyiga yetib borgan mahsulot. Kelgusi yilda yangi rekordlar sari!',
    share: 'Ulashish',
    copied: 'Matn nusxalandi',
    copiedBody: 'Telegram yoki Instagram’ga joylashtiring',
    shareText:
      'SavdoIQ · {year} yil yakunlari{stores}: {orders} ta buyurtma, {units} dona, {cities} ta shahar. Eng yaxshi kun — {day}. Ketma-ket {streak} kun sotuv!',
    empty: '{year} yilda hali sotuv yo‘q',
    emptyHint: 'Birinchi buyurtmalar kelgach, yil yakunlari shu yerda chiqadi',
    error: 'Yil yakunlarini yuklab bo‘lmadi',
    days: '{n} kun',
  },
  ru: {
    pageTitle: 'Итоги года',
    eyebrow: 'SavdoIQ · Итоги года',
    heroTitle: 'Так прошёл ваш год',
    heroStores: 'для {stores}',
    range: '{from} — {to}',
    dataFrom: 'Данные с {date}',
    clamped: 'История тарифа — с {date}: начало года не учтено',
    back: 'Панель управления',
    orders: 'Заказов',
    units: 'Продано шт',
    revenue: 'Выручка',
    profit: 'Чистая прибыль',
    cities: 'Городов',
    sum: 'сум',
    margin: 'маржа {v}',
    monthsTitle: 'По месяцам',
    monthsSub: 'Сколько вы продавали каждый месяц',
    byRevenue: 'Выручка',
    byOrders: 'Заказы',
    bestMonth: 'Лучший месяц — {m}',
    bestMonthBody: '{orders} заказов · {revenue}',
    bestDay: 'Лучший день',
    bestDayBody: '{orders} заказов · {revenue}',
    streak: 'Продажи подряд',
    streakDays: '{n} дн.',
    streakBody: '{from} — {to}: каждый день хотя бы одна продажа',
    active: 'Дни с продажами',
    activeBody: 'Продажи были в {active} из {n} дней',
    growth: 'Рост',
    growthBody: '{a} → {b} заказов в день (первые и последние 30 дней)',
    growthFlat: '{a} → {b} заказов в день',
    avgCheck: 'Средний чек',
    avgCheckBody: '{n} покупок',
    buyout: 'Выкуп',
    buyoutBody: 'Возвраты {r} · отмен {c}',
    starTitle: 'Звезда года',
    starSub: 'Товары с наибольшей выручкой',
    starUnits: 'продано {n} шт',
    starShare: '{v} выручки',
    citiesTitle: 'Ваши покупатели',
    citiesSub: 'Заказы из {n} городов',
    whenTitle: 'Когда вы продаёте',
    whenSub: 'Дни недели и часы',
    bestWeekday: 'Самый активный день — {d}',
    bestHour: 'Самый активный час — {h}',
    thanks: 'Спасибо, {year}!',
    thanksBody: '{orders} заказов — каждый из них товар, дошедший до чьего-то дома. В новом году — к новым рекордам!',
    share: 'Поделиться',
    copied: 'Текст скопирован',
    copiedBody: 'Вставьте его в Telegram или Instagram',
    shareText:
      'SavdoIQ · итоги {year} года{stores}: {orders} заказов, {units} шт, {cities} городов. Лучший день — {day}. {streak} дней продаж подряд!',
    empty: 'В {year} году продаж пока нет',
    emptyHint: 'Итоги года появятся здесь после первых заказов',
    error: 'Не удалось загрузить итоги года',
    days: '{n} дн.',
  },
  en: {
    pageTitle: 'Year in review',
    eyebrow: 'SavdoIQ · Year in review',
    heroTitle: 'Here’s how your year went',
    heroStores: 'for {stores}',
    range: '{from} — {to}',
    dataFrom: 'Data since {date}',
    clamped: 'Your plan’s history starts {date} — the start of the year isn’t included',
    back: 'Dashboard',
    orders: 'Orders',
    units: 'Units sold',
    revenue: 'Revenue',
    profit: 'Net profit',
    cities: 'Cities',
    sum: 'UZS',
    margin: 'margin {v}',
    monthsTitle: 'By month',
    monthsSub: 'How much you sold each month',
    byRevenue: 'Revenue',
    byOrders: 'Orders',
    bestMonth: 'Best month — {m}',
    bestMonthBody: '{orders} orders · {revenue}',
    bestDay: 'Best day',
    bestDayBody: '{orders} orders · {revenue}',
    streak: 'Sales streak',
    streakDays: '{n} days',
    streakBody: '{from} — {to}: at least one sale every day',
    active: 'Days with sales',
    activeBody: 'Sales on {active} of {n} days',
    growth: 'Growth',
    growthBody: '{a} → {b} orders a day (first vs last 30 days)',
    growthFlat: '{a} → {b} orders a day',
    avgCheck: 'Average check',
    avgCheckBody: '{n} purchases',
    buyout: 'Buyout',
    buyoutBody: 'Returns {r} · {c} canceled',
    starTitle: 'Star of the year',
    starSub: 'Products that brought the most revenue',
    starUnits: '{n} pcs sold',
    starShare: '{v} of revenue',
    citiesTitle: 'Your buyers',
    citiesSub: 'Orders came from {n} cities',
    whenTitle: 'When you sell',
    whenSub: 'Weekdays and hours',
    bestWeekday: 'Busiest day — {d}',
    bestHour: 'Busiest hour — {h}',
    thanks: 'Thank you, {year}!',
    thanksBody: '{orders} orders — each one a product that reached someone’s home. On to new records next year!',
    share: 'Share',
    copied: 'Text copied',
    copiedBody: 'Paste it into Telegram or Instagram',
    shareText:
      'SavdoIQ · {year} in review{stores}: {orders} orders, {units} pcs, {cities} cities. Best day — {day}. {streak}-day sales streak!',
    empty: 'No sales in {year} yet',
    emptyHint: 'Your year in review will appear here after the first orders',
    error: 'Couldn’t load your year in review',
    days: '{n} days',
  },
});

/** Raqam noldan sanab chiqadi (≈0.9 s); harakatni kamaytirish yoqilgan bo'lsa — darhol */
function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(0);
  const frame = useRef(0);
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || target === 0) {
      setValue(target);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(target * eased);
      if (p < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [target, duration]);
  return value;
}

/** Ekranga kirganda bir marta "o'sadigan" ustunlar uchun */
function useMounted(delay = 60): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setOn(true), delay);
    return () => window.clearTimeout(id);
  }, [delay]);
  return on;
}

function HeroStat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line/70 bg-surface/70 p-3.5 backdrop-blur-sm sm:p-4">
      <p className="eyebrow">{label}</p>
      <p className="tnum mt-1.5 truncate font-display text-[22px] font-extrabold leading-none text-ink sm:text-[28px]">{value}</p>
      {sub ? <p className="mt-1.5 text-xs leading-snug text-muted">{sub}</p> : null}
    </div>
  );
}

function CountNum({ value, format }: { value: number; format: (v: number) => string }) {
  const v = useCountUp(value);
  return <>{format(v)}</>;
}

/** Yorqin plitka: kichik sarlavha, katta raqam, izoh */
function Highlight({
  icon,
  tone,
  label,
  value,
  body,
  className,
}: {
  icon: ReactNode;
  tone: Tone;
  label: string;
  value: ReactNode;
  body?: ReactNode;
  className?: string;
}) {
  return (
    <Card tone={tone} className={cn('p-5', className)}>
      <div className="flex items-center gap-2.5">
        <span className={cn('icon-tile h-9 w-9 rounded-[10px] [&_svg]:h-[18px] [&_svg]:w-[18px]', `tone-${tone}`)} aria-hidden>
          {icon}
        </span>
        <p className="eyebrow-lg font-semibold text-ink-soft">{label}</p>
      </div>
      <p className="tnum mt-3 font-display text-[28px] font-extrabold leading-tight text-ink">{value}</p>
      {body ? <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p> : null}
    </Card>
  );
}

/** Qor parchasi va uchqunlar — bayram bezagi (faqat dekor, ekran o'quvchiga yashirin) */
function HeroDecor() {
  // Rang CSS o'zgaruvchisidan — yorug' va qorong'i mavzuda ham uchqundek ko'rinadi
  const dots = [
    { x: '8%', y: '18%', s: 3, o: 0.6, c: 'brand' },
    { x: '22%', y: '72%', s: 2, o: 0.45, c: 'violet' },
    { x: '48%', y: '12%', s: 2, o: 0.5, c: 'warn' },
    { x: '63%', y: '64%', s: 3, o: 0.4, c: 'brand' },
    { x: '86%', y: '22%', s: 4, o: 0.55, c: 'violet' },
    { x: '92%', y: '78%', s: 2, o: 0.45, c: 'warn' },
    { x: '74%', y: '40%', s: 2, o: 0.35, c: 'brand' },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-violet/20 blur-3xl" />
      <div className="absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-brand/20 blur-3xl" />
      {dots.map((d, i) => (
        <span
          key={i}
          className="absolute rounded-full"
          style={{
            left: d.x,
            top: d.y,
            width: d.s,
            height: d.s,
            opacity: d.o,
            background: `rgb(var(--c-${d.c}))`,
            boxShadow: `0 0 8px rgb(var(--c-${d.c}) / 0.7)`,
          }}
        />
      ))}
      <Sparkles className="absolute right-6 top-6 h-6 w-6 text-warn/70" />
      <Star className="absolute bottom-8 right-[18%] h-4 w-4 text-brand/60" />
    </div>
  );
}

function MonthsChart({ data, mode }: { data: YearReviewResponse; mode: 'revenue' | 'orders' }) {
  const f = useFormat();
  const lang = useLang();
  const mounted = useMounted();
  const values = data.months.map((m) => (mode === 'revenue' ? m.revenue : m.orders));
  const max = Math.max(1, ...values);
  const best = data.bestMonth?.month;
  return (
    <div className="flex h-48 items-end gap-1.5 sm:gap-2.5">
      {data.months.map((m, i) => {
        const v = values[i] ?? 0;
        const isBest = m.month === best;
        const h = v > 0 ? Math.max(4, (v / max) * 100) : 0;
        return (
          <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
            {isBest ? <Crown className="h-4 w-4 shrink-0 text-warn" aria-hidden /> : null}
            <div className="relative flex w-full flex-1 items-end">
              <div className="absolute inset-x-0 bottom-0 h-full rounded-t-md bg-surface-2/60" />
              <div
                className={cn(
                  'relative w-full rounded-t-md transition-[height] duration-700 ease-spring',
                  isBest ? 'bg-gradient-to-t from-warn/80 to-warn' : 'bg-gradient-to-t from-brand/50 to-brand/90',
                )}
                style={{ height: mounted ? `${h}%` : 0, transitionDelay: `${i * 45}ms` }}
                title={`${monthName(i, lang)}: ${mode === 'revenue' ? f.money(v) : f.num(v)}`}
              />
            </div>
            <span className={cn('text-2xs', isBest ? 'font-semibold text-warn-ink' : 'text-muted')}>
              {f.monthShort(`${m.month}-01`)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function YearReview() {
  const t = useT('year');
  const f = useFormat();
  const lang = useLang();
  const money = useSeesMoney();
  const storeId = useUi((s) => s.storeId);
  const [mode, setMode] = useState<'revenue' | 'orders'>('revenue');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['year-review', storeId],
    queryFn: () => api.get<YearReviewResponse>('/dashboard/year', { storeId: storeId === 'all' ? undefined : storeId }),
    staleTime: 5 * 60_000,
  });

  // Kartada faqat ixcham son ("1,4 mlrd"), valyuta izohda — telefonda kesilmasin
  const compactOf = (v: number) => f.compact(v);

  const derived = useMemo(() => {
    if (!data) return null;
    const totalDays =
      Math.round((Date.parse(`${data.to}T00:00:00Z`) - Date.parse(`${(data.dataFrom ?? data.from)}T00:00:00Z`)) / 86_400_000) + 1;
    const wMax = Math.max(...data.weekdays);
    const bestWeekday = wMax > 0 ? data.weekdays.indexOf(wMax) : -1;
    const hMax = Math.max(...data.hours);
    const bestHour = hMax > 0 ? data.hours.indexOf(hMax) : -1;
    return { totalDays: Math.max(1, totalDays), wMax, bestWeekday, hMax, bestHour };
  }, [data]);

  const share = async () => {
    if (!data) return;
    const text = t('shareText', {
      year: data.year,
      stores: data.stores.length === 1 ? ` (${data.stores[0]})` : '',
      orders: f.num(data.totals.orders),
      units: f.num(data.totals.units),
      cities: f.num(data.citiesCount),
      day: data.bestDay ? dayMonth(data.bestDay.date, lang) : '—',
      streak: f.num(data.longestStreak?.days ?? 0),
    });
    const url = 'https://savdoiq.uz';
    try {
      if (navigator.share) {
        await navigator.share({ title: t('pageTitle'), text, url });
        return;
      }
    } catch (e) {
      // Foydalanuvchi oynani yopdi — xato emas
      if ((e as Error)?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      toast.success(t('copied'), t('copiedBody'));
    } catch {
      toast.info(text);
    }
  };

  const back = (
    <Link
      to="/dashboard"
      className="focusable mb-3 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-muted hover:text-ink"
    >
      <ArrowLeft className="h-4 w-4" />
      {t('back')}
    </Link>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {back}
        <Skeleton className="h-72 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (isError || !data || !derived) {
    return (
      <div className="space-y-4">
        {back}
        <Card>
          <ErrorState
            message={error instanceof ApiError ? error.message : t('error')}
            onRetry={() => void refetch()}
          />
        </Card>
      </div>
    );
  }

  const { totals } = data;
  const storesLabel = data.stores.length > 0 && data.stores.length <= 2 ? data.stores.join(', ') : null;

  if (totals.orders === 0) {
    return (
      <div className="space-y-4">
        {back}
        <Card>
          <EmptyState
            icon={<CalendarDays className="h-6 w-6" />}
            title={t('empty', { year: data.year })}
            hint={t('emptyHint')}
          />
        </Card>
      </div>
    );
  }

  const growthUp = (data.growth?.pct ?? 0) >= 0;
  const heroFourth =
    money && totals.netProfit !== null
      ? {
          label: t('profit'),
          value: <CountNum value={totals.netProfit} format={compactOf} />,
          sub: [t('sum'), totals.margin !== null ? t('margin', { v: f.pct(totals.margin) }) : null].filter(Boolean).join(' · '),
        }
      : { label: t('cities'), value: <CountNum value={data.citiesCount} format={(v) => f.num(v)} />, sub: undefined };

  return (
    <div className="space-y-4 xl:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {back}
        {/* Kompyuterda do'kon tanlagichi yuqori panelda — bu yerda faqat telefonda (FilterBar kabi) */}
        <StoreSwitcher className="sm:hidden" />
      </div>

      {/* ── Hero ── */}
      <section className="hero-card tone-brand relative overflow-hidden p-6 sm:p-8">
        <HeroDecor />
        <div className="relative">
          <p className="eyebrow text-brand-ink">{t('eyebrow')}</p>
          <h1 className="mt-2 bg-gradient-to-br from-brand via-brand to-violet bg-clip-text font-title text-[64px] font-bold leading-none tracking-tight text-transparent sm:text-[96px]">
            {data.year}
          </h1>
          <p className="mt-3 font-display text-lg font-bold text-ink sm:text-xl">{t('heroTitle')}</p>
          {storesLabel ? <p className="mt-0.5 text-sm text-muted">{t('heroStores', { stores: storesLabel })}</p> : null}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="meta-chip">
              <CalendarDays className="h-3.5 w-3.5" />
              {t('range', { from: dayMonth(data.from, lang), to: dayMonth(data.to, lang) })}
            </span>
            {data.clamped ? (
              <span className="meta-chip" title={t('clamped', { date: dayMonth(data.from, lang) })}>
                <Info className="h-3.5 w-3.5" />
                {t('clamped', { date: dayMonth(data.from, lang) })}
              </span>
            ) : data.dataFrom && data.dataFrom > data.from ? (
              <span className="meta-chip">
                <Info className="h-3.5 w-3.5" />
                {t('dataFrom', { date: dayMonth(data.dataFrom, lang) })}
              </span>
            ) : null}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <HeroStat label={t('orders')} value={<CountNum value={totals.orders} format={(v) => f.num(v)} />} />
            <HeroStat label={t('units')} value={<CountNum value={totals.units} format={(v) => f.num(v)} />} />
            <HeroStat label={t('revenue')} value={<CountNum value={totals.revenue} format={compactOf} />} sub={t('sum')} />
            <HeroStat label={heroFourth.label} value={heroFourth.value} sub={heroFourth.sub} />
          </div>
        </div>
      </section>

      {/* ── Oylar ── */}
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="section-title">{t('monthsTitle')}</h2>
            <p className="mt-0.5 text-sm text-muted">{t('monthsSub')}</p>
          </div>
          <Segmented<'revenue' | 'orders'>
            size="sm"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'revenue', label: t('byRevenue') },
              { value: 'orders', label: t('byOrders') },
            ]}
          />
        </div>
        <div className="mt-5">
          <MonthsChart data={data} mode={mode} />
        </div>
        {data.bestMonth ? (
          <div className="well mt-4 flex items-center gap-3 p-3">
            <span className="icon-tile tone-warn h-9 w-9 rounded-[10px] [&_svg]:h-[18px] [&_svg]:w-[18px]" aria-hidden>
              <Trophy />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">
                {t('bestMonth', { m: monthName(Number(data.bestMonth.month.slice(5, 7)) - 1, lang) })}
              </p>
              <p className="tnum text-xs text-muted">
                {t('bestMonthBody', { orders: f.num(data.bestMonth.orders), revenue: f.money(data.bestMonth.revenue) })}
              </p>
            </div>
          </div>
        ) : null}
      </Card>

      {/* ── Eng yaxshi lahzalar ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 xl:gap-5">
        {data.bestDay ? (
          <Highlight
            icon={<Trophy />}
            tone="warn"
            label={t('bestDay')}
            value={dayMonth(data.bestDay.date, lang)}
            body={t('bestDayBody', { orders: f.num(data.bestDay.orders), revenue: f.money(data.bestDay.revenue) })}
          />
        ) : null}
        {data.longestStreak ? (
          <Highlight
            icon={<Flame />}
            tone="danger"
            label={t('streak')}
            value={t('streakDays', { n: f.num(data.longestStreak.days) })}
            body={t('streakBody', {
              from: dayMonth(data.longestStreak.from, lang),
              to: dayMonth(data.longestStreak.to, lang),
            })}
          />
        ) : null}
        {data.growth && data.growth.pct !== null ? (
          <Highlight
            icon={growthUp ? <TrendingUp /> : <TrendingDown />}
            tone={growthUp ? 'brand' : 'muted'}
            label={t('growth')}
            value={`${growthUp ? '+' : ''}${f.pct(data.growth.pct)}`}
            body={t('growthBody', { a: f.dec(data.growth.firstAvg, 1), b: f.dec(data.growth.lastAvg, 1) })}
          />
        ) : (
          <Highlight
            icon={<CalendarDays />}
            tone="info"
            label={t('active')}
            value={t('days', { n: f.num(data.activeDays) })}
            body={t('activeBody', { n: f.num(derived.totalDays), active: f.num(data.activeDays) })}
          />
        )}
        <Highlight
          icon={<ReceiptText />}
          tone="info"
          label={t('avgCheck')}
          value={f.money(totals.avgCheck)}
          body={t('avgCheckBody', { n: f.num(totals.checks) })}
        />
        <Highlight
          icon={<PackageCheck />}
          tone="violet"
          label={t('buyout')}
          value={f.pct(totals.buyoutRate)}
          body={t('buyoutBody', { r: f.pct(totals.returnsRate), c: f.num(totals.canceled) })}
        />
        {data.growth && data.growth.pct !== null ? (
          <Highlight
            icon={<CalendarDays />}
            tone="info"
            label={t('active')}
            value={t('days', { n: f.num(data.activeDays) })}
            body={t('activeBody', { n: f.num(derived.totalDays), active: f.num(data.activeDays) })}
          />
        ) : null}
      </div>

      {/* ── Yil yulduzi va shaharlar ── */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:gap-5">
        {data.topProducts.length > 0 ? (
          <Card className="p-5">
            <div className="flex items-start gap-3">
              <span className="icon-tile tone-warn h-9 w-9 rounded-[10px] [&_svg]:h-[18px] [&_svg]:w-[18px]" aria-hidden>
                <Star />
              </span>
              <div className="min-w-0">
                <h2 className="section-title">{t('starTitle')}</h2>
                <p className="mt-0.5 text-sm text-muted">{t('starSub')}</p>
              </div>
            </div>
            {(() => {
              const [first, ...rest] = data.topProducts;
              if (!first) return null;
              const top = Math.max(1, first.revenue);
              return (
                <>
                  <div className="mt-4 rounded-2xl border border-warn/30 bg-gradient-to-br from-warn/10 via-transparent to-transparent p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-warn-ink">
                      <Crown className="h-4 w-4" />
                      #1
                    </div>
                    <div className="mt-2">
                      <ProductCell
                        title={first.title}
                        name={first.title}
                        subtitle={first.sku ?? undefined}
                        imageUrl={first.imageUrl}
                        size={56}
                        lines={2}
                      />
                    </div>
                    <div className="tnum mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <span className="font-display text-xl font-extrabold text-ink">{f.money(first.revenue)}</span>
                      <span className="text-xs text-muted">{t('starUnits', { n: f.num(first.units) })}</span>
                      <span className="text-xs text-muted">{t('starShare', { v: f.pct(first.share) })}</span>
                    </div>
                  </div>
                  <ol className="mt-3 space-y-2.5">
                    {rest.map((p, i) => (
                      <li key={p.productId} className="flex items-center gap-3">
                        <span className="tnum w-5 shrink-0 text-center text-xs font-bold text-muted">{i + 2}</span>
                        <div className="min-w-0 flex-1">
                          <ProductCell title={p.title} name={p.title} subtitle={p.sku ?? undefined} imageUrl={p.imageUrl} size={36} />
                          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-3">
                            <div className="h-full rounded-full bg-brand/70" style={{ width: `${(p.revenue / top) * 100}%` }} />
                          </div>
                        </div>
                        <span className="tnum shrink-0 text-xs font-semibold text-ink-soft">{f.pct(p.share)}</span>
                      </li>
                    ))}
                  </ol>
                </>
              );
            })()}
          </Card>
        ) : null}

        <Card className="p-5">
          <div className="flex items-start gap-3">
            <span className="icon-tile tone-info h-9 w-9 rounded-[10px] [&_svg]:h-[18px] [&_svg]:w-[18px]" aria-hidden>
              <MapPin />
            </span>
            <div className="min-w-0">
              <h2 className="section-title">{t('citiesTitle')}</h2>
              <p className="mt-0.5 text-sm text-muted">{t('citiesSub', { n: f.num(data.citiesCount) })}</p>
            </div>
          </div>
          <ul className="mt-4 space-y-3">
            {data.cities.map((c, i) => {
              const top = Math.max(1, data.cities[0]?.orders ?? 1);
              return (
                <li key={c.name}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="tnum w-4 shrink-0 text-xs font-bold text-muted">{i + 1}</span>
                      <span className="truncate font-medium text-ink">{c.name}</span>
                    </span>
                    <span className="tnum shrink-0 text-xs font-semibold text-ink-soft">{f.num(c.orders)}</span>
                  </div>
                  <div className="ml-6 mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
                    <div
                      className="h-full origin-left animate-grow-x rounded-full bg-info/80"
                      style={{ width: `${(c.orders / top) * 100}%`, animationDelay: `${i * 90}ms` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Qachon sotasiz */}
          <div className="mt-6 border-t border-line pt-5">
            <div className="flex items-start gap-3">
              <span className="icon-tile tone-violet h-9 w-9 rounded-[10px] [&_svg]:h-[18px] [&_svg]:w-[18px]" aria-hidden>
                <Clock />
              </span>
              <div className="min-w-0">
                <h2 className="section-title">{t('whenTitle')}</h2>
                <p className="mt-0.5 text-sm text-muted">{t('whenSub')}</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {data.weekdays.map((v, i) => {
                const best = i === derived.bestWeekday;
                const h = derived.wMax > 0 ? Math.max(8, (v / derived.wMax) * 100) : 0;
                return (
                  <div key={i} className="flex flex-col items-center gap-1.5">
                    <div className="flex h-20 w-full items-end overflow-hidden rounded-md bg-surface-2/60">
                      <div
                        className={cn('w-full rounded-md', best ? 'bg-violet' : 'bg-violet/40')}
                        style={{ height: `${h}%` }}
                      />
                    </div>
                    <span className={cn('text-2xs', best ? 'font-semibold text-violet-ink' : 'text-muted')}>
                      {weekdayName(i, lang, true)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-4">
              <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}>
                {data.hours.map((v, h) => {
                  const a = derived.hMax > 0 ? v / derived.hMax : 0;
                  return (
                    <div
                      key={h}
                      className={cn('h-6 rounded-[4px]', h === derived.bestHour && 'ring-2 ring-violet/70')}
                      style={{ background: `rgb(var(--c-violet) / ${0.08 + a * 0.85})` }}
                      title={`${String(h).padStart(2, '0')}:00 — ${f.num(v)}`}
                    />
                  );
                })}
              </div>
              <div className="tnum mt-1.5 flex justify-between text-2xs text-muted">
                <span>00</span>
                <span>06</span>
                <span>12</span>
                <span>18</span>
                <span>23</span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
              {derived.bestWeekday >= 0 ? (
                <span>{t('bestWeekday', { d: weekdayName(derived.bestWeekday, lang) })}</span>
              ) : null}
              {derived.bestHour >= 0 ? (
                <span>
                  {t('bestHour', {
                    h: `${String(derived.bestHour).padStart(2, '0')}:00–${String((derived.bestHour + 1) % 24).padStart(2, '0')}:00`,
                  })}
                </span>
              ) : null}
            </div>
          </div>
        </Card>
      </div>

      {/* ── Yakun ── */}
      <section className="hero-card tone-violet relative overflow-hidden p-6 text-center sm:p-8">
        <HeroDecor />
        <div className="relative mx-auto max-w-xl">
          <span className="icon-tile tone-violet mx-auto h-14 w-14 rounded-2xl [&_svg]:h-7 [&_svg]:w-7" aria-hidden>
            <PartyPopper />
          </span>
          <h2 className="mt-4 font-title text-2xl font-bold text-ink sm:text-3xl">{t('thanks', { year: data.year })}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">
            {t('thanksBody', { orders: f.num(totals.orders) })}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Button icon={<Share2 className="h-4 w-4" />} onClick={() => void share()}>
              {t('share')}
            </Button>
            <Link to="/dashboard">
              <Button variant="outline">{t('back')}</Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
