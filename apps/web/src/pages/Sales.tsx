import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  CalendarRange,
  Clock,
  Coins,
  Download,
  Inbox,
  MapPin,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Truck,
} from '@/components/icons';
import type { DeliveryType, OrderRow, OrderStatus, SalesAnalyticsResponse } from '@savdoiq/shared';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  PlanGate,
  PreviewBadge,
  ProductCell,
  Segmented,
  Select,
  Skeleton,
  StatCard,
  StatGrid,
  toast,
  type Column,
} from '@/components/ui';
import { BarsChart, ChartCard, DonutChart } from '@/components/charts';
import { FilterBar } from '@/components/filters';
import { SkuSearchInput } from '@/components/products/SkuSearchInput';
import { DataFreshness } from '@/components/trust/DataFreshness';
import {
  DELIVERY_TYPES,
  DeliveryBadge,
  ORDER_STATUSES,
  OrderStatusBadge,
  SelfPurchaseBadge,
} from '@/components/sales/OrderBadges';
import { OrderDrawer } from '@/components/sales/OrderDrawer';
import { useDebounced } from '@/components/sales/useDebounced';
import { registerNamespace, useFormat, useT } from '@/i18n';
import { ApiError, api } from '@/lib/api';
import { CHART_COLORS } from '@/lib/theme';
import { cn, downloadBlob } from '@/lib/utils';
import { useCanFetch, useSeesMoney } from '@/lib/view';
import { usePeriodQuery } from '@/store/ui';

/** Pulsiz ko'rinish shablonida ko'rsatilmaydigan buyurtma ustunlari (server ularni null qiladi) */
const MONEY_COLUMNS = new Set(['purchasePrice', 'payout', 'netProfit', 'margin']);

registerNamespace('sales', {
  uz: {
    title: 'Sotuv tahlili',
    subtitle: 'Buyurtmalar, soatlik faollik va har bir sotuvning foydasi',
    'kpi.orders': 'Jami buyurtmalar',
    'kpi.revenue': 'Tushum',
    'kpi.profit': 'Buyurtmalar foydasi',
    'kpi.avgCheck': 'O‘rtacha chek',
    'kpi.ordersHint': 'Uzum kabi: xariddagi har bir mahsulot alohida',
    'kpi.ordersExcluded': 'Bekor qilingan {c} ta va qaytarilgan {r} ta kirmaydi',
    'kpi.ordersSelf': 'shundan o‘z xaridi {n} ta',
    'kpi.selfExcluded': 'o‘z xaridlari ({n} ta) kirmaydi',
    'kpi.revenueHint': 'Bekor va qaytarilganlarsiz, butun davr',
    'kpi.profitHint': 'Komissiya, yetkazish, tannarx va soliq ayirilgan. Omborga logistika va reklama kirmaydi',
    'kpi.avgCheckHint': 'Tushum / xaridlar (cheklar) soni',
    'hourly.title': 'Buyurtmalarning soatlik tahlili',
    'hourly.subtitle': 'Kun davomida faollik — reklama va narx o‘zgarishlarini rejalashtirish uchun',
    'hourly.orders': 'Buyurtmalar',
    'hourly.revenue': 'Tushum',
    'hourly.peakOrders': 'Eng ko‘p buyurtma: {hour} da — {value} ta',
    'hourly.peakRevenue': 'Eng ko‘p tushum: {hour} da — {value}',
    'hourly.empty': 'Bu davrda buyurtma bo‘lmagan',
    'delivery.title': 'Yetkazish turlari',
    'delivery.subtitle': 'Buyurtmalar soni bo‘yicha',
    'delivery.total': 'Buyurtma',
    'city.title': 'Shaharlar bo‘yicha top 10',
    'city.subtitle': 'Tushum miqdori bo‘yicha eng yirik shaharlar',
    'city.revenue': 'Tushum',
    'city.none': 'Shahar ma’lumoti kelmadi',
    'city.noneHint':
      'Uzumning ochiq API’si FBO buyurtmalarida xaridor shahrini bermaydi — u faqat o‘zingiz yetkazadigan (FBS/DBS) buyurtmalarda bo‘ladi.',
    'weekday.title': 'Hafta kunlari',
    'weekday.subtitle': 'Buyurtmalar taqsimoti',
    'weekday.orders': 'Buyurtmalar',
    'table.title': 'Buyurtmalar',
    'table.hint': 'Barcha summalar so‘mda. Tafsilot uchun qatorga bosing',
    'table.empty': 'Buyurtma topilmadi',
    'table.emptyHint': 'Filtrlarni o‘zgartiring yoki boshqa davrni tanlang',
    'col.product': 'Mahsulot',
    'col.id': 'ID',
    'col.status': 'Holat',
    'col.type': 'Turi',
    'col.date': 'Sana',
    'col.purchasePrice': 'Xarid narxi',
    'col.sellPrice': 'Sotish narxi',
    'col.revenue': 'Tushum',
    'col.commission': 'Komissiya',
    'col.logistics': 'Logistika',
    'col.payout': 'To‘lovga',
    'col.netProfit': 'Sof foyda',
    'col.margin': 'Marja',
    'filter.allStatuses': 'Barcha holatlar',
    'filter.allTypes': 'Barcha turlar',
    'export.ok': 'Excel fayl yuklab olindi',
    'export.fail': 'Eksport qilishda xatolik',
    'wd.0': 'Yakshanba',
    'wd.1': 'Dushanba',
    'wd.2': 'Seshanba',
    'wd.3': 'Chorshanba',
    'wd.4': 'Payshanba',
    'wd.5': 'Juma',
    'wd.6': 'Shanba',
  },
  ru: {
    title: 'Аналитика продаж',
    subtitle: 'Заказы, почасовая активность и прибыль каждой продажи',
    'kpi.orders': 'Всего заказов',
    'kpi.revenue': 'Выручка',
    'kpi.profit': 'Прибыль по заказам',
    'kpi.avgCheck': 'Средний чек',
    'kpi.ordersHint': 'Как в Uzum: каждый товар в покупке отдельно',
    'kpi.ordersExcluded': 'Без отменённых ({c}) и возвращённых ({r})',
    'kpi.ordersSelf': 'из них самовыкуп: {n}',
    'kpi.selfExcluded': 'без самовыкупов ({n})',
    'kpi.revenueHint': 'Без отменённых и возвратов, весь период',
    'kpi.profitHint': 'За вычетом комиссии, доставки, себестоимости и налога. Логистика на склад и реклама не входят',
    'kpi.avgCheckHint': 'Выручка / число покупок (чеков)',
    'hourly.title': 'Почасовой анализ заказов',
    'hourly.subtitle': 'Активность в течение дня — для планирования рекламы и цен',
    'hourly.orders': 'Заказы',
    'hourly.revenue': 'Выручка',
    'hourly.peakOrders': 'Больше всего заказов: в {hour} — {value} шт',
    'hourly.peakRevenue': 'Больше всего выручки: в {hour} — {value}',
    'hourly.empty': 'За этот период заказов не было',
    'delivery.title': 'Типы доставки',
    'delivery.subtitle': 'По количеству заказов',
    'delivery.total': 'Заказов',
    'city.title': 'Топ-10 городов',
    'city.subtitle': 'Крупнейшие города по выручке',
    'city.revenue': 'Выручка',
    'city.none': 'Данных о городе нет',
    'city.noneHint':
      'Открытый API Uzum не передаёт город покупателя по FBO-заказам — он есть только для заказов, которые вы доставляете сами (FBS/DBS).',
    'weekday.title': 'Дни недели',
    'weekday.subtitle': 'Распределение заказов',
    'weekday.orders': 'Заказы',
    'table.title': 'Заказы',
    'table.hint': 'Все суммы в сумах. Нажмите на строку для деталей',
    'table.empty': 'Заказы не найдены',
    'table.emptyHint': 'Измените фильтры или выберите другой период',
    'col.product': 'Товар',
    'col.id': 'ID',
    'col.status': 'Статус',
    'col.type': 'Тип',
    'col.date': 'Дата',
    'col.purchasePrice': 'Закупка',
    'col.sellPrice': 'Цена продажи',
    'col.revenue': 'Выручка',
    'col.commission': 'Комиссия',
    'col.logistics': 'Логистика',
    'col.payout': 'К выплате',
    'col.netProfit': 'Чистая прибыль',
    'col.margin': 'Маржа',
    'filter.allStatuses': 'Все статусы',
    'filter.allTypes': 'Все типы',
    'export.ok': 'Excel-файл скачан',
    'export.fail': 'Ошибка при экспорте',
    'wd.0': 'Воскресенье',
    'wd.1': 'Понедельник',
    'wd.2': 'Вторник',
    'wd.3': 'Среда',
    'wd.4': 'Четверг',
    'wd.5': 'Пятница',
    'wd.6': 'Суббота',
  },
  en: {
    title: 'Sales analytics',
    subtitle: 'Orders, hourly activity and the profit behind every sale',
    'kpi.orders': 'Total orders',
    'kpi.revenue': 'Revenue',
    'kpi.profit': 'Profit on orders',
    'kpi.avgCheck': 'Average check',
    'kpi.ordersHint': 'Like Uzum: each product in a purchase counts',
    'kpi.ordersExcluded': 'Excludes {c} cancelled and {r} returned',
    'kpi.ordersSelf': 'incl. {n} self-purchases',
    'kpi.selfExcluded': 'excludes {n} self-purchases',
    'kpi.revenueHint': 'Excludes cancelled and returned, whole period',
    'kpi.profitHint': 'Net of commission, delivery, cost and tax. Inbound logistics and ads are not included',
    'kpi.avgCheckHint': 'Revenue / number of purchases (checks)',
    'hourly.title': 'Hourly order analysis',
    'hourly.subtitle': 'Activity through the day — plan ads and pricing around it',
    'hourly.orders': 'Orders',
    'hourly.revenue': 'Revenue',
    'hourly.peakOrders': 'Most orders: at {hour} — {value} pcs',
    'hourly.peakRevenue': 'Highest revenue: at {hour} — {value}',
    'hourly.empty': 'No orders in this period',
    'delivery.title': 'Delivery types',
    'delivery.subtitle': 'By order count',
    'delivery.total': 'Orders',
    'city.title': 'Top 10 cities',
    'city.subtitle': 'Largest cities by revenue',
    'city.revenue': 'Revenue',
    'city.none': 'No city data',
    'city.noneHint':
      'The public Uzum API does not return the buyer city for FBO orders — it is only present on orders you deliver yourself (FBS/DBS).',
    'weekday.title': 'Weekdays',
    'weekday.subtitle': 'Order distribution',
    'weekday.orders': 'Orders',
    'table.title': 'Orders',
    'table.hint': 'All amounts in UZS. Click a row for details',
    'table.empty': 'No orders found',
    'table.emptyHint': 'Change the filters or pick another period',
    'col.product': 'Product',
    'col.id': 'ID',
    'col.status': 'Status',
    'col.type': 'Type',
    'col.date': 'Date',
    'col.purchasePrice': 'Cost',
    'col.sellPrice': 'Sell price',
    'col.revenue': 'Revenue',
    'col.commission': 'Commission',
    'col.logistics': 'Logistics',
    'col.payout': 'Payout',
    'col.netProfit': 'Net profit',
    'col.margin': 'Margin',
    'filter.allStatuses': 'All statuses',
    'filter.allTypes': 'All types',
    'export.ok': 'Excel file downloaded',
    'export.fail': 'Export failed',
    'wd.0': 'Sunday',
    'wd.1': 'Monday',
    'wd.2': 'Tuesday',
    'wd.3': 'Wednesday',
    'wd.4': 'Thursday',
    'wd.5': 'Friday',
    'wd.6': 'Saturday',
  },
});

/**
 * `/sales/orders/:id` to'liq tafsilot qaytaradi, lekin chekmaga faqat
 * buyurtmaning o'zi kerak — qolgan maydonlarni tiplashtirmaymiz.
 */
type OrderDetailPayload = { order: OrderRow };

const PAGE_SIZE = 25;
/** Dushanbadan boshlab ko'rsatamiz (JS getDay: 0 = yakshanba) */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

// Rang ma'nosi butun saytda bir xil: binafsha — Uzum (FBO = Uzum ombori), firuza — sotuvchining o'zi
const DELIVERY_COLOR: Record<DeliveryType, string> = {
  FBO: CHART_COLORS.violet,
  FBS: CHART_COLORS.brand,
  DBS: CHART_COLORS.info,
};

export default function Sales() {
  const t = useT('sales');
  const tc = useT('common');
  const tm = useT('salesMeta');
  const f = useFormat();
  const q = usePeriodQuery();

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [type, setType] = useState<DeliveryType | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounced(searchInput);
  const [metric, setMetric] = useState<'orders' | 'revenue'>('orders');
  const [selected, setSelected] = useState<OrderRow | null>(null);
  const [exporting, setExporting] = useState(false);
  // Excel'da tannarx, foyda va to'lov bor — pulsiz ko'rinish shablonida tugma yo'q (server ham 403)
  const canExport = useCanFetch('/export/sales');
  // Pulsiz shablonda (Marketolog) server bu maydonlarni null qiladi — karta va ustunlar chizilmaydi
  const money = useSeesMoney();

  /**
   * Telegramdagi "Buyurtmani ko'rish" tugmasi `/sales?order=<raqam>` ga olib
   * keladi. Buyurtma joriy davrga yoki joriy sahifaga tushmasligi mumkin,
   * shuning uchun uni alohida so'rov bilan olamiz — davrdan mustaqil.
   */
  const [params, setParams] = useSearchParams();
  const deepOrderId = params.get('order');

  const clearDeepLink = useCallback(() => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('order');
        return next;
      },
      { replace: true },
    );
  }, [setParams]);

  const deepOrder = useQuery({
    queryKey: ['sales-order', deepOrderId],
    queryFn: () => api.get<OrderDetailPayload>(`/sales/orders/${encodeURIComponent(deepOrderId ?? '')}`),
    enabled: Boolean(deepOrderId),
  });

  useEffect(() => {
    if (!deepOrderId || !deepOrder.data) return;
    setSelected(deepOrder.data.order);
    clearDeepLink();
  }, [deepOrderId, deepOrder.data, clearDeepLink]);

  useEffect(() => {
    const err = deepOrder.error;
    if (!err) return;
    /*
     * Faqat serverning aniq javobida havolani tozalaymiz. Tarmoq uzilishida
     * (mobil internetda odatiy hol) `?order=` saqlanib qoladi — sahifani
     * yangilash yetarli bo'ladi.
     */
    // 402 — tarif yopiq (masalan, obuna tugagan): Telegramdagi buyurtma havolasi shu yerga olib keladi
    if (err instanceof ApiError && (err.status === 404 || err.status === 403 || err.isPlanLimit)) {
      toast.error(err.message);
      clearDeepLink();
    } else {
      toast.error(tc('common.error'));
    }
  }, [deepOrder.error, clearDeepLink, tc]);

  const query = {
    ...q,
    page,
    pageSize: PAGE_SIZE,
    status: status || undefined,
    type: type || undefined,
    search: search || undefined,
  };

  useEffect(() => {
    setPage(1);
  }, [status, type, search, q.from, q.to, q.storeId]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['sales', query],
    queryFn: () => api.get<SalesAnalyticsResponse>('/sales', query),
    placeholderData: keepPreviousData,
  });

  const items = data?.orders.items ?? [];

  // ── KPI ────────────────────────────────────────────────────────────────
  /**
   * Barcha raqamlar serverdan — davr bo'yicha va bir xil to'plamdan.
   * O'rtacha chek amaldagi (bekor qilinmagan) buyurtmalarga bo'linadi,
   * shunda u Uzum kabinetidagi chek bilan mos keladi.
   */
  const kpi = useMemo(() => {
    const revenue = data?.revenue ?? 0;
    const profit = data?.netProfit ?? 0;
    const ordersActive = data?.ordersActive ?? 0;
    // O'z xaridlari sonda bor, tushumda yo'q — o'rtacha chek ularsiz
    const ordersSelf = data?.ordersSelf ?? 0;
    // Chek — xarid bo'yicha (bitta xaridda bir nechta mahsulot bo'lishi mumkin), o'z xaridlarisiz
    const checks = data?.checks ?? 0;
    return {
      // Faqat tirik buyurtmalar: bekor qilingani va qaytarilgani sanoqdan chiqadi
      orders: ordersActive,
      excluded: { canceled: data?.ordersCanceled ?? 0, returned: data?.ordersReturned ?? 0 },
      revenue,
      profit,
      marginPct: revenue > 0 ? (profit / revenue) * 100 : 0,
      avgCheck: checks > 0 ? revenue / checks : 0,
      self: ordersSelf,
    };
  }, [data]);

  // ── Soatlik ────────────────────────────────────────────────────────────
  const hourData = useMemo(() => {
    const map = new Map((data?.hourly ?? []).map((h) => [h.hour, h]));
    return Array.from({ length: 24 }, (_, hour) => ({
      hour: `${String(hour).padStart(2, '0')}`,
      orders: map.get(hour)?.orders ?? 0,
      revenue: map.get(hour)?.revenue ?? 0,
    }));
  }, [data]);

  const peak = useMemo(() => {
    let best = hourData[0];
    for (const row of hourData) if (row[metric] > (best?.[metric] ?? 0)) best = row;
    return best && best[metric] > 0 ? best : null;
  }, [hourData, metric]);

  // ── Yon panel ma'lumotlari ─────────────────────────────────────────────
  const deliveryData = useMemo(
    () =>
      (data?.byDeliveryType ?? []).map((d) => ({
        name: d.type,
        value: d.orders,
        color: DELIVERY_COLOR[d.type] ?? CHART_COLORS.slate,
      })),
    [data],
  );

  const cityData = useMemo(() => {
    const rows = [...(data?.byCity ?? [])].sort((a, b) => b.revenue - a.revenue).slice(0, 10);
    /*
     * FBO buyurtmalarida Uzum xaridor shahrini bermaydi va hammasi bitta
     * "noma'lum" qatoriga yig'iladi. Bitta ustunli "top 10" — grafik emas,
     * shuning uchun bunday holatda sababni yozib, bo'sh holat ko'rsatamiz.
     */
    const meaningful = rows.some((c) => !/noma|неизв|unknown/i.test(c.city));
    if (!meaningful) return [];
    return rows.map((c) => ({ city: c.city, revenue: c.revenue, orders: c.orders }));
  }, [data]);

  const weekdayData = useMemo(() => {
    const map = new Map((data?.byWeekday ?? []).map((w) => [w.weekday, w]));
    return WEEK_ORDER.map((wd) => ({
      day: t(`wd.${wd}`).slice(0, 3),
      orders: map.get(wd)?.orders ?? 0,
      revenue: map.get(wd)?.revenue ?? 0,
    }));
  }, [data, t]);

  const deliveryTotal = deliveryData.reduce((s, d) => s + d.value, 0);

  // ── Excel ──────────────────────────────────────────────────────────────
  async function onExport() {
    setExporting(true);
    try {
      const blob = await api.blob('/export/sales', query);
      downloadBlob(blob, `sales-${q.from}_${q.to}.xlsx`);
      toast.success(t('export.ok'));
    } catch {
      toast.error(t('export.fail'));
    } finally {
      setExporting(false);
    }
  }

  // ── Jadval ustunlari ───────────────────────────────────────────────────
  const columns = useMemo<Column<OrderRow>[]>(() => {
    const all: Column<OrderRow>[] = [
      {
        key: 'product',
        header: t('col.product'),
        width: 260,
        render: (row) => <ProductCell title={row.title} subtitle={row.sku ?? '—'} imageUrl={row.imageUrl} />,
        sortValue: (row) => row.title,
        sortable: true,
      },
      {
        key: 'id',
        header: t('col.id'),
        hideOnMobile: true,
        // nowrap: "UZ-2-03056" ikki qatorga sinib, har bir qatorni ikki baravar baland qilardi
        render: (row) => (
          <span className="tnum whitespace-nowrap text-xs text-muted">{row.uzumOrderId ?? row.id.slice(0, 8)}</span>
        ),
      },
      {
        key: 'status',
        header: t('col.status'),
        render: (row) => (
          <span className="inline-flex flex-wrap items-center gap-1">
            <OrderStatusBadge status={row.status} />
            {row.selfPurchase ? <SelfPurchaseBadge /> : null}
          </span>
        ),
        sortValue: (row) => row.status,
        sortable: true,
      },
      {
        key: 'type',
        header: t('col.type'),
        hideOnMobile: true,
        render: (row) => <DeliveryBadge type={row.deliveryType} />,
        sortValue: (row) => row.deliveryType,
        sortable: true,
      },
      {
        key: 'date',
        header: t('col.date'),
        hideOnMobile: true,
        // Telefondagi kartada ham ko'rinsin
        mobile: 'field',
        render: (row) => <span className="tnum whitespace-nowrap text-xs">{f.dateTime(row.orderedAt)}</span>,
        sortValue: (row) => row.orderedAt,
        sortable: true,
      },
      {
        key: 'purchasePrice',
        header: t('col.purchasePrice'),
        align: 'right',
        hideOnMobile: true,
        render: (row) => f.num(row.purchasePrice),
        sortValue: (row) => row.purchasePrice,
        sortable: true,
      },
      {
        key: 'sellPrice',
        header: t('col.sellPrice'),
        align: 'right',
        hideOnMobile: true,
        render: (row) => f.num(row.sellPrice),
        sortValue: (row) => row.sellPrice,
        sortable: true,
      },
      {
        key: 'revenue',
        header: t('col.revenue'),
        align: 'right',
        render: (row) => <span className="font-medium text-ink">{f.num(row.revenue)}</span>,
        sortValue: (row) => row.revenue,
        sortable: true,
      },
      {
        key: 'commission',
        header: t('col.commission'),
        align: 'right',
        hideOnMobile: true,
        render: (row) => f.num(row.commission),
        sortValue: (row) => row.commission,
        sortable: true,
      },
      {
        key: 'logistics',
        header: t('col.logistics'),
        align: 'right',
        hideOnMobile: true,
        render: (row) => f.num(row.logistics),
        sortValue: (row) => row.logistics,
        sortable: true,
      },
      {
        key: 'payout',
        header: t('col.payout'),
        align: 'right',
        hideOnMobile: true,
        render: (row) => f.num(row.payout),
        sortValue: (row) => row.payout,
        sortable: true,
      },
      {
        key: 'netProfit',
        header: t('col.netProfit'),
        align: 'right',
        // Foyda — sotuvchining puli (firuza), zarar — qizil
        render: (row) => (
          <span className={cn('font-semibold', row.netProfit < 0 ? 'text-danger-ink' : 'text-brand-ink')}>
            {f.num(row.netProfit)}
          </span>
        ),
        sortValue: (row) => row.netProfit,
        sortable: true,
      },
      {
        key: 'margin',
        header: t('col.margin'),
        align: 'right',
        render: (row) => (
          <span className={row.margin < 0 ? 'text-danger-ink' : 'text-ink-soft'}>{f.pct(row.margin)}</span>
        ),
        sortValue: (row) => row.margin,
        sortable: true,
      },
    ];
    return money ? all : all.filter((c) => !MONEY_COLUMNS.has(c.key));
  }, [t, f, money]);

  return (
    <>
      <PageHeader
        icon={<TrendingUp className="h-5 w-5" />}
        title={t('title')}
        description={t('subtitle')}
        badge={<PreviewBadge feature="sales_analytics" />}
        meta={
          <>
            <span className="meta-chip tnum">
              <CalendarRange className="h-3.5 w-3.5" />
              {f.date(data?.period.from ?? q.from)} — {f.date(data?.period.to ?? q.to)}
            </span>
            <DataFreshness />
          </>
        }
        actions={
          canExport ? (
            <Button
              variant="outline"
              icon={<Download className="h-4 w-4" />}
              loading={exporting}
              onClick={onExport}
            >
              {tc('btn.export')}
            </Button>
          ) : undefined
        }
      />

      <FilterBar>
        {/*
          Buyurtma raqami yoki ichidagi tovar — tovar umumiy qoida bilan (nom,
          SKU kodi, shtrix-kod, Uzum ID, havola); server qidiradi (routes/sales.ts)
        */}
        <SkuSearchInput orders value={searchInput} onChange={setSearchInput} className="w-full sm:w-72" />
        <Select
          className="h-10 w-full py-0 sm:w-44"
          value={status}
          onChange={(e) => setStatus(e.target.value as OrderStatus | '')}
        >
          <option value="">{t('filter.allStatuses')}</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {tm(`status.${s}`)}
            </option>
          ))}
        </Select>
        <Select
          className="h-10 w-full py-0 sm:w-36"
          value={type}
          onChange={(e) => setType(e.target.value as DeliveryType | '')}
        >
          <option value="">{t('filter.allTypes')}</option>
          {DELIVERY_TYPES.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
      </FilterBar>

      <PlanGate feature="sales_analytics">
        {isError ? (
          <Card>
            <ErrorState
              message={error instanceof Error ? error.message : tc('common.error')}
              onRetry={() => void refetch()}
              retryLabel={tc('btn.retry')}
            />
          </Card>
        ) : (
          <div className="space-y-5">
            {/*
              Ohanglar butun saytda bir xil ma'noda: buyurtma ko'rsatkichlari
              (soni, o'rtacha chek) — ko'k, sotuvchining puli (tushum, foyda) —
              firuza, zarar — qizil. Ilgari o'rtacha chek binafsha edi, binafsha
              esa "Uzum ulushi"; foyda kartochkasida esa yuk mashinasi turardi.
            */}
            <StatGrid>
              <StatCard
                label={t('kpi.orders')}
                value={f.num(kpi.orders)}
                hint={[
                  t('kpi.ordersHint'),
                  kpi.excluded.canceled + kpi.excluded.returned > 0
                    ? t('kpi.ordersExcluded', { c: f.num(kpi.excluded.canceled), r: f.num(kpi.excluded.returned) })
                    : null,
                  kpi.self > 0 ? t('kpi.ordersSelf', { n: f.num(kpi.self) }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                icon={<ShoppingBag className="h-5 w-5" />}
                tone="info"
                loading={isLoading}
              />
              <StatCard
                label={t('kpi.revenue')}
                value={f.money(kpi.revenue)}
                hint={
                  kpi.self > 0
                    ? `${t('kpi.revenueHint')} · ${t('kpi.selfExcluded', { n: f.num(kpi.self) })}`
                    : t('kpi.revenueHint')
                }
                icon={<TrendingUp className="h-5 w-5" />}
                tone="brand"
                loading={isLoading}
              />
              {money ? (
                <StatCard
                  label={t('kpi.profit')}
                  value={f.money(kpi.profit)}
                  hint={t('kpi.profitHint')}
                  icon={<Coins className="h-5 w-5" />}
                  tone={kpi.profit < 0 ? 'danger' : 'brand'}
                  loading={isLoading}
                  footer={`${tc('common.margin')}: ${f.pct(kpi.marginPct)}`}
                />
              ) : null}
              <StatCard
                label={t('kpi.avgCheck')}
                value={f.money(kpi.avgCheck)}
                hint={t('kpi.avgCheckHint')}
                icon={<Receipt className="h-5 w-5" />}
                tone="info"
                loading={isLoading}
              />
            </StatGrid>

            <div className="grid gap-4 xl:grid-cols-3">
              <ChartCard
                className="xl:col-span-2"
                title={t('hourly.title')}
                subtitle={t('hourly.subtitle')}
                icon={<Clock />}
                actions={
                  <Segmented
                    size="sm"
                    value={metric}
                    onChange={setMetric}
                    options={[
                      { value: 'orders', label: t('hourly.orders') },
                      { value: 'revenue', label: t('hourly.revenue') },
                    ]}
                  />
                }
              >
                {isLoading ? (
                  <Skeleton className="h-[280px] w-full" />
                ) : (
                  <>
                    <BarsChart
                      data={hourData}
                      xKey="hour"
                      height={280}
                      // Ranglar KPI bilan bir xil: buyurtmalar — ko'k, tushum — firuza
                      series={[
                        {
                          key: metric,
                          name: metric === 'orders' ? t('hourly.orders') : t('hourly.revenue'),
                          color: metric === 'orders' ? CHART_COLORS.info : CHART_COLORS.brand,
                          money: metric === 'revenue',
                        },
                      ]}
                    />
                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5">
                      <Clock className="h-4 w-4 shrink-0 text-brand" />
                      <p className="text-sm text-ink-soft">
                        {peak
                          ? metric === 'orders'
                            ? t('hourly.peakOrders', { hour: `${peak.hour}:00`, value: f.num(peak.orders) })
                            : t('hourly.peakRevenue', { hour: `${peak.hour}:00`, value: f.money(peak.revenue) })
                          : t('hourly.empty')}
                      </p>
                    </div>
                  </>
                )}
              </ChartCard>

              {/* Yetkazish — logistika: ko'k ohang (Oylik hisobotdagi kartochka bilan bir xil) */}
              <ChartCard
                title={t('delivery.title')}
                subtitle={t('delivery.subtitle')}
                icon={<Truck />}
                tone="info"
                legend={deliveryData.map((d) => ({
                  name: d.name,
                  color: d.color,
                  value: f.num(d.value),
                }))}
              >
                {isLoading ? (
                  <Skeleton className="h-[260px] w-full" />
                ) : deliveryData.length ? (
                  <DonutChart
                    data={deliveryData}
                    money={false}
                    center={
                      <div>
                        <p className="tnum font-display text-2xl font-extrabold tracking-tight text-ink">{f.num(deliveryTotal)}</p>
                        <p className="text-xs text-muted">{t('delivery.total')}</p>
                      </div>
                    }
                  />
                ) : (
                  <EmptyState icon={<Truck className="h-6 w-6" />} title={tc('common.noData')} />
                )}
              </ChartCard>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              <ChartCard className="xl:col-span-2" title={t('city.title')} subtitle={t('city.subtitle')} icon={<MapPin />}>
                {isLoading ? (
                  <Skeleton className="h-[320px] w-full" />
                ) : cityData.length ? (
                  <BarsChart
                    data={cityData}
                    xKey="city"
                    horizontal
                    height={320}
                    series={[{ key: 'revenue', name: t('city.revenue'), color: CHART_COLORS.brand, money: true }]}
                  />
                ) : (
                  <EmptyState
                    icon={<MapPin className="h-6 w-6" />}
                    title={t('city.none')}
                    hint={t('city.noneHint')}
                  />
                )}
              </ChartCard>

              <ChartCard title={t('weekday.title')} subtitle={t('weekday.subtitle')} icon={<CalendarDays />}>
                {isLoading ? (
                  <Skeleton className="h-[320px] w-full" />
                ) : (
                  <BarsChart
                    data={weekdayData}
                    xKey="day"
                    height={320}
                    // Ilgari binafsha edi — binafsha faqat "Uzum ulushi"; buyurtmalar soni — ko'k
                    series={[{ key: 'orders', name: t('weekday.orders'), color: CHART_COLORS.info }]}
                  />
                )}
              </ChartCard>
            </div>

            <Card>
              <CardHeader
                icon={<ShoppingBag className="h-4 w-4" />}
                title={t('table.title')}
                subtitle={t('table.hint')}
                actions={<Badge tone="muted">{f.num(data?.orders.total ?? 0)}</Badge>}
              />
              <div className="mt-4">
                <DataTable
                  columns={columns}
                  rows={items}
                  rowKey={(row) => row.id}
                  loading={isLoading}
                  onRowClick={setSelected}
                  density="compact"
                  empty={
                    <EmptyState
                      icon={<Inbox className="h-6 w-6" />}
                      title={t('table.empty')}
                      hint={t('table.emptyHint')}
                    />
                  }
                  pagination={{
                    page: data?.orders.page ?? 1,
                    pages: data?.orders.pages ?? 1,
                    total: data?.orders.total ?? 0,
                    pageSize: PAGE_SIZE,
                    onPage: setPage,
                  }}
                />
              </div>
            </Card>
          </div>
        )}
      </PlanGate>

      <OrderDrawer order={selected} onClose={() => setSelected(null)} />
    </>
  );
}
