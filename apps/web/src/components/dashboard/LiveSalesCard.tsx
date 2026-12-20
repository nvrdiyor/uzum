import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { isRecordDay, liveDeltaPct, type LiveSaleRow, type LiveSalesResponse } from '@savdoiq/shared';
import { ArrowRight, Trophy, Undo2, XCircle } from '@/components/icons';
import { Card, ErrorState, ProductCell, Skeleton } from '@/components/ui';
import { registerNamespace, useFormat, useLang, useT } from '@/i18n';
import { api } from '@/lib/api';
import { dayMonth, relativeTime, timeHM } from '@/lib/humanDate';
import { cn } from '@/lib/utils';
import { useCanOpen } from '@/lib/view';
import { useUi } from '@/store/ui';

/**
 * Jonli sotuv (2026-12-20) — "bugun hozirgacha nima bo'ldi" bir qarashda:
 * bugungi buyurtma va tushum kechaning AYNAN shu vaqtigacha bo'lgani bilan
 * solishtirilib (kun o'rtasida butun kecha bilan solishtirish doim "kam"
 * ko'rsatardi), soatlik ustunlar, rekord kunga qancha qolgani va oxirgi
 * xaridlar tasmasi. Davr tanlagichiga bog'liq emas — har doim bugun.
 *
 * Ma'lumot sinxron bilan keladi; karta har daqiqada so'raladi va "N daqiqa
 * oldin" yozuvlari o'z-o'zidan yangilanadi.
 */

registerNamespace('live', {
  uz: {
    title: 'Bugun',
    live: 'jonli',
    synced: 'Yangilandi {t}',
    orders: 'buyurtma',
    revenue: 'tushum',
    units: '{n} dona',
    vsYesterday: 'kechagi shu vaqtga nisbatan',
    sameAsYesterday: 'kechagi shu vaqt bilan teng',
    yesterdayWas: 'Kecha shu vaqtgacha: {n} ta · butun kun {total} ta',
    lastWeek: 'O‘tgan hafta shu kuni shu vaqtgacha: {n} ta',
    firstToday: 'Kecha shu vaqtgacha sotuv bo‘lmagan',
    hours: 'Soatlar bo‘yicha',
    hoursToday: 'bugun',
    hoursYesterday: 'kecha',
    record: 'Rekord: {n} ta · {date}',
    recordLeft: 'Rekordgacha {n} ta qoldi',
    recordToday: 'Rekord kun! Bugun {n} ta — eng yaxshi natija',
    recordFirst: 'Birinchi sotuvlar — yaxshi boshlanish!',
    recent: 'Oxirgi xaridlar',
    noRecent: 'Hali xarid yo‘q — birinchi sotuv shu yerda chiqadi',
    more: '+{n} mahsulot',
    self: 'o‘z xaridim',
    canceled: 'bekor',
    returned: 'qaytdi',
    all: 'Barcha sotuvlar',
    empty: 'Bugun hali sotuv yo‘q',
    emptyHint: 'Yangi buyurtma kelishi bilan shu yerda ko‘rinadi',
    error: 'Bugungi sotuvni yuklab bo‘lmadi',
  },
  ru: {
    title: 'Сегодня',
    live: 'онлайн',
    synced: 'Обновлено {t}',
    orders: 'заказов',
    revenue: 'выручка',
    units: '{n} шт',
    vsYesterday: 'к этому же времени вчера',
    sameAsYesterday: 'как вчера к этому времени',
    yesterdayWas: 'Вчера к этому времени: {n} · за весь день {total}',
    lastWeek: 'Неделю назад к этому времени: {n}',
    firstToday: 'Вчера к этому времени продаж не было',
    hours: 'По часам',
    hoursToday: 'сегодня',
    hoursYesterday: 'вчера',
    record: 'Рекорд: {n} · {date}',
    recordLeft: 'До рекорда осталось {n}',
    recordToday: 'Рекордный день! Сегодня {n} — лучший результат',
    recordFirst: 'Первые продажи — отличное начало!',
    recent: 'Последние покупки',
    noRecent: 'Покупок пока нет — первая продажа появится здесь',
    more: '+{n} товар.',
    self: 'моя покупка',
    canceled: 'отмена',
    returned: 'возврат',
    all: 'Все продажи',
    empty: 'Сегодня продаж пока нет',
    emptyHint: 'Новый заказ появится здесь сразу после синхронизации',
    error: 'Не удалось загрузить продажи за сегодня',
  },
  en: {
    title: 'Today',
    live: 'live',
    synced: 'Updated {t}',
    orders: 'orders',
    revenue: 'revenue',
    units: '{n} pcs',
    vsYesterday: 'vs. yesterday at this time',
    sameAsYesterday: 'same as yesterday at this time',
    yesterdayWas: 'Yesterday by now: {n} · whole day {total}',
    lastWeek: 'Same day last week by now: {n}',
    firstToday: 'No sales yesterday by this time',
    hours: 'By hour',
    hoursToday: 'today',
    hoursYesterday: 'yesterday',
    record: 'Record: {n} · {date}',
    recordLeft: '{n} more to the record',
    recordToday: 'Record day! {n} today — your best ever',
    recordFirst: 'First sales — great start!',
    recent: 'Latest purchases',
    noRecent: 'No purchases yet — the first sale will show up here',
    more: '+{n} more',
    self: 'own purchase',
    canceled: 'canceled',
    returned: 'returned',
    all: 'All sales',
    empty: 'No sales yet today',
    emptyHint: 'New orders appear here right after sync',
    error: 'Couldn’t load today’s sales',
  },
});

export const LIVE_QUERY_KEY = 'dashboard-live';

export function useLiveSales() {
  const storeId = useUi((s) => s.storeId);
  return useQuery({
    queryKey: [LIVE_QUERY_KEY, storeId],
    queryFn: () => api.get<LiveSalesResponse>('/dashboard/live', { storeId: storeId === 'all' ? undefined : storeId }),
    // Sinxron yangi sotuv olib kelganda karta o'zi yangilansin
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}

/** "N daqiqa oldin" yozuvlari uchun soat — har 30 soniyada qayta chiziladi */
function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function PulseDot() {
  return (
    <span className="relative inline-flex h-2.5 w-2.5" aria-hidden>
      <span className="absolute inset-0 animate-ping rounded-full bg-brand/60" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand" />
    </span>
  );
}

/** 24 soatlik ustunlar: bugun — to'q, kecha — orqada xira; hozirgi soat belgilanadi */
function HourBars({ today, yesterday, nowHour }: { today: number[]; yesterday: number[]; nowHour: number }) {
  const max = Math.max(1, ...today, ...yesterday);
  return (
    <div className="flex h-16 items-end gap-[3px]" role="img" aria-hidden>
      {today.map((v, h) => {
        const y = yesterday[h] ?? 0;
        const future = h > nowHour;
        return (
          <div key={h} className="relative flex h-full min-w-0 flex-1 items-end">
            {/* Kecha — xira orqa ustun */}
            <div
              className="absolute inset-x-0 bottom-0 rounded-t-[3px] bg-ink/10"
              style={{ height: `${(y / max) * 100}%` }}
            />
            <div
              className={cn(
                'relative w-full rounded-t-[3px] transition-[height] duration-500 ease-spring',
                h === nowHour ? 'bg-brand' : 'bg-brand/70',
                future && 'opacity-0',
              )}
              style={{ height: v > 0 ? `${Math.max(6, (v / max) * 100)}%` : 0 }}
            />
            {h === nowHour ? <span className="absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-brand" /> : null}
          </div>
        );
      })}
    </div>
  );
}

function FeedRow({ row, now }: { row: LiveSaleRow; now: Date }) {
  const t = useT('live');
  const f = useFormat();
  const lang = useLang();
  const gone = row.status !== 'live';
  /*
   * Vaqt o'ngda, summa ostida: tor ekranda nom va SKU kesilsa ham "qachon"
   * ko'rinib turadi — tasmaning asosiy savoli shu.
   */
  const extra =
    row.status === 'canceled' ? (
      <span className="inline-flex items-center gap-0.5 text-danger-ink">
        <XCircle className="h-3 w-3" />
        {t('canceled')}
      </span>
    ) : row.status === 'returned' ? (
      <span className="inline-flex items-center gap-0.5 text-warn-ink">
        <Undo2 className="h-3 w-3" />
        {t('returned')}
      </span>
    ) : row.selfPurchase ? (
      <span className="text-violet-ink">{t('self')}</span>
    ) : row.more > 0 ? (
      t('more', { n: row.more })
    ) : (
      t('units', { n: f.num(row.units) })
    );
  return (
    <li>
      <Link
        to={`/sales?order=${encodeURIComponent(row.id)}`}
        className="focusable -mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-surface-2"
      >
        <div className={cn('min-w-0 flex-1', gone && 'opacity-60')}>
          <ProductCell
            title={row.title}
            name={row.title}
            imageUrl={row.imageUrl}
            size={40}
            subtitle={
              <>
                {row.sku ? `${row.sku} · ` : null}
                {extra}
              </>
            }
          />
        </div>
        <div className="shrink-0 text-right">
          <p className={cn('tnum whitespace-nowrap text-sm font-semibold text-ink', gone && 'text-muted line-through')}>
            {f.money(row.amount)}
          </p>
          <p className="tnum mt-0.5 whitespace-nowrap text-2xs text-muted">{relativeTime(row.orderedAt, now, lang)}</p>
        </div>
      </Link>
    </li>
  );
}

export function LiveSalesCard({ className }: { className?: string }) {
  const t = useT('live');
  const f = useFormat();
  const lang = useLang();
  const canOpen = useCanOpen();
  const now = useNow();
  const { data, isLoading, isError, refetch } = useLiveSales();

  const nowHour = useMemo(() => Number(timeHM(now).slice(0, 2)), [now]);

  if (isLoading) {
    return (
      <Card className={cn('p-5', className)}>
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-12 w-48" />
            <Skeleton className="h-16 w-full" />
          </div>
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        </div>
      </Card>
    );
  }
  if (isError || !data) {
    return (
      <Card className={className}>
        <ErrorState message={t('error')} onRetry={() => void refetch()} />
      </Card>
    );
  }

  const { today, yesterdaySameTime: ySame, lastWeekSameTime: wSame, record } = data;
  const delta = liveDeltaPct(today.orders, ySame.orders);
  // Rekord yo'q (tarixda sotuv yo'q) va bugun sotuv bor — birinchi sotuvlar ham bayram
  const recordDay = isRecordDay(today.orders, record);
  const toRecord = record ? Math.max(0, record.orders - today.orders) : 0;
  const recordPct = record && record.orders > 0 ? Math.min(100, (today.orders / record.orders) * 100) : 0;

  return (
    <Card className={cn('overflow-hidden', recordDay && 'tone-warn card-accent', className)}>
      <div className="grid grid-cols-1 lg:grid-cols-2">
        {/* ── Chap: bugungi raqamlar ── */}
        <div className="min-w-0 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PulseDot />
              <h3 className="section-title">{t('title')}</h3>
              <span className="chip bg-brand/10 px-2 py-0.5 text-2xs font-semibold uppercase tracking-wide text-brand-ink">
                {t('live')}
              </span>
            </div>
            {data.syncedAt ? (
              <span className="text-xs text-muted">{t('synced', { t: relativeTime(data.syncedAt, now, lang) })}</span>
            ) : null}
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-2">
            <div>
              <p className="tnum font-title text-[40px] font-bold leading-none tracking-tight text-ink">{f.num(today.orders)}</p>
              <p className="mt-1.5 text-xs text-muted">
                {t('orders')} · {t('units', { n: f.num(today.units) })}
              </p>
            </div>
            <div className="min-w-0">
              <p className="tnum font-display text-xl font-bold leading-none text-ink">{f.money(today.revenue)}</p>
              <p className="mt-1.5 text-xs text-muted">{t('revenue')}</p>
            </div>
          </div>

          {/* Kechaning shu vaqti bilan */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            {delta === null ? (
              <span className="text-muted">{t('firstToday')}</span>
            ) : (
              <>
                <span
                  className={cn(
                    'chip tnum font-semibold',
                    delta > 0 ? 'bg-brand/10 text-brand-ink' : delta < 0 ? 'bg-danger/10 text-danger-ink' : 'bg-surface-2 text-muted',
                  )}
                >
                  {delta > 0 ? '▲' : delta < 0 ? '▼' : '='} {Math.abs(delta)}%
                </span>
                <span className="text-muted">{delta === 0 ? t('sameAsYesterday') : t('vsYesterday')}</span>
              </>
            )}
          </div>
          <p className="mt-1.5 text-xs text-muted">
            {t('yesterdayWas', { n: f.num(ySame.orders), total: f.num(data.yesterdayTotal.orders) })}
          </p>
          <p className="mt-0.5 text-xs text-muted">{t('lastWeek', { n: f.num(wSame.orders) })}</p>

          {/* Soatlar */}
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-2xs text-muted">
              <span className="eyebrow">{t('hours')}</span>
              <span className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-brand/70" />
                  {t('hoursToday')}
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-ink/15" />
                  {t('hoursYesterday')}
                </span>
              </span>
            </div>
            <HourBars today={data.hourly} yesterday={data.hourlyYesterday} nowHour={nowHour} />
            <div className="tnum mt-2 flex justify-between text-2xs text-muted">
              <span>00</span>
              <span>06</span>
              <span>12</span>
              <span>18</span>
              <span>23</span>
            </div>
          </div>

          {/* Rekord */}
          <div className="well mt-4 p-3">
            {recordDay ? (
              <p className="flex items-center gap-2 text-sm font-semibold text-warn-ink">
                <Trophy className="h-4 w-4 shrink-0" />
                {record ? t('recordToday', { n: f.num(today.orders) }) : t('recordFirst')}
              </p>
            ) : record ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-ink-soft">
                    <Trophy className="h-3.5 w-3.5 text-warn-ink" />
                    {t('record', { n: f.num(record.orders), date: dayMonth(record.date, lang) })}
                  </span>
                  <span className="text-muted">{t('recordLeft', { n: f.num(toRecord) })}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <div
                    className="h-full origin-left animate-grow-x rounded-full bg-warn"
                    style={{ width: `${recordPct}%` }}
                  />
                </div>
              </>
            ) : (
              <p className="text-xs text-muted">{t('emptyHint')}</p>
            )}
          </div>
        </div>

        {/* ── O'ng: oxirgi xaridlar ── */}
        <div className="min-w-0 border-t border-line p-5 lg:border-l lg:border-t-0">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="eyebrow">{t('recent')}</p>
            {canOpen('/sales') ? (
              <Link
                to="/sales"
                className="focusable inline-flex items-center gap-1 rounded-lg text-xs font-semibold text-brand-ink hover:opacity-80"
              >
                {t('all')}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </div>
          {data.recent.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">{t('noRecent')}</p>
          ) : (
            <ul className="space-y-0.5">
              {data.recent.map((row) => (
                <FeedRow key={row.id} row={row} now={now} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}
