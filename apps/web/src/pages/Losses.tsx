import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Boxes, CalendarRange, Coins, Download, FileText, Hash, Info, PackageX, ShieldCheck } from '@/components/icons';
import type { LossRow, LossesResponse } from '@savdoiq/shared';
import { registerNamespace, useFormat, useT } from '@/i18n';
import { api } from '@/lib/api';
import { usePeriodQuery } from '@/store/ui';
import { cn, downloadBlob } from '@/lib/utils';
import { FilterBar } from '@/components/filters';
import { ProductTitleCell } from '@/components/sales/ProductTitleCell';
import { DataFreshness } from '@/components/trust/DataFreshness';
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
  Segmented,
  Select,
  StatCard,
  StatGrid,
  toast,
  type Column,
  type Tone,
} from '@/components/ui';
import { BalanceTab } from '@/components/losses/BalanceTab';
import { ClaimDraftModal } from '@/components/losses/ClaimDraftModal';
import { ClaimHistory } from '@/components/losses/ClaimHistory';
import { CompensationsTab } from '@/components/losses/CompensationsTab';
import { LOSS_KIND_TONE, LOSS_STATUS_TONE, LossDetailModal } from '@/components/losses/LossDetailModal';
import '@/components/losses/texts';

registerNamespace('losses', {
  uz: {
    'status.utilized': 'Utilizatsiya qilingan',
    'status.defective': 'Brak',
    'excluded': 'Da’voga kirmaydi',
    'search': 'Mahsulot, SKU yoki shtrix-kod',
    'barcode': 'Shtrix-kod',
    'unitPrice': 'Bir donaga',
    'excludedHint': 'Utilizatsiya va brak kompensatsiya summasiga kirmaydi.',

    title: 'Yo‘qotilgan tovarlar',
    subtitle: 'Uzum omborida hisobda yo‘q tovar, brak va kompensatsiyalar',
    'tab.losses': 'Yo‘qotishlar hisoboti',
    'tab.comp': 'Kompensatsiyalar hisoboti',
    'kpi.skus': 'Yo‘qotishli SKU',
    'kpi.skusHint': 'Kamida bitta yo‘qotish qayd etilgan',
    'kpi.qty': 'Yo‘qotishlar soni',
    'kpi.qtyHint': 'Jami dona',
    'kpi.amount': 'Qaytarish summasi',
    'kpi.amountHint': 'Uzum formulasi: sotuv narxi − komissiya',
    'kpi.compensated': 'Kompensatsiya olingan',
    'kpi.compHint': 'Qaytarish summasining {pct} qismi',
    'filter.scheme': 'Sxema',
    'filter.status': 'Holat',
    'scheme.all': 'Barchasi',
    'status.all': 'Barcha holatlar',
    'status.open': 'Ochiq',
    'status.claimed': 'Da’vo yuborilgan',
    'status.compensated': 'Kompensatsiya',
    'status.rejected': 'Rad etilgan',
    'type.lost': 'Yo‘qolgan',
    'type.damaged': 'Shikastlangan',
    'type.not_delivered': 'Yetkazilmagan',
    'col.product': 'Mahsulot',
    'col.type': 'Tur',
    'col.scheme': 'Sxema',
    'col.qty': 'Dona',
    'col.amount': 'Summa',
    'col.compensated': 'Kompensatsiya',
    'col.status': 'Holat',
    'col.date': 'Sana',
    'table.title': 'Yo‘qotishlar ro‘yxati',
    'table.pageTotal': 'Sahifadagi jami',
    'btn.claim': 'So‘rov tayyorlash',
    'btn.claimN': 'So‘rov tayyorlash ({n})',
    'btn.copy': 'Nusxa olish',
    'btn.copied': 'Nusxalandi',
    'btn.close': 'Yopish',
    'sel.count': '{n} ta qator tanlandi',
    'sel.clear': 'Tanlovni bekor qilish',
    'claim.title': 'Uzum’ga da’vo',
    'claim.descSelected': 'Tanlangan {n} ta yozuv asosida tayyorlandi',
    'claim.descAll': 'Davrdagi barcha ochiq yo‘qotishlar asosida tayyorlandi',
    'claim.hint':
      'Rasmiy hujjatlar (Uzum Word shablonida) — yuqoridagi ZIP’da. Bu matn — qo‘llab-quvvatlash chatiga dalillar bilan yozish uchun. Ko‘rib chiqish 60 kungacha davom etadi; minimal summa 500 000 so‘m.',
    'claim.support': 'Uzum qo‘llab-quvvatlash',
    'claim.empty': 'Da’vo uchun mos yozuv topilmadi',
    'claim.copiedToast': 'Da’vo matni nusxalandi',
    'claim.copyFailed': 'Nusxa olishning iloji bo‘lmadi',
    'comp.received': 'Olingan kompensatsiya',
    'comp.receivedHint': '{n} ta yozuv bo‘yicha to‘landi',
    'comp.pending': 'Kutilayotgan',
    'comp.pendingHint': '{n} ta yozuv ko‘rib chiqilmoqda',
    'comp.rejected': 'Rad etilgan',
    'comp.rejectedHint': '{n} ta yozuv rad etildi',
    'comp.rate': 'Qoplanish darajasi',
    'comp.rateHint': 'Olingan kompensatsiyaning talab qilingan summaga nisbati',
    'comp.receivedTable': 'Olingan kompensatsiyalar',
    'comp.receivedTableSub': 'Uzum to‘lab bergan yo‘qotishlar tarixi',
    'comp.pendingTable': 'Kutilayotgan kompensatsiyalar',
    'comp.pendingTableSub': 'Da’vo yuborilgan yoki hali rasmiylashtirilmagan yozuvlar',
    'comp.emptyReceived': 'Kompensatsiya hali olinmagan',
    'comp.emptyReceivedHint': 'Da’vo yuborilgandan so‘ng to‘lovlar shu yerda ko‘rinadi',
    'comp.emptyPending': 'Kutilayotgan yozuv yo‘q',
    'comp.emptyPendingHint': 'Barcha yo‘qotishlar yakunlangan',
    'empty.title': 'Yo‘qotishlar topilmadi',
    'empty.hint': 'Tanlangan davr va filtrlar bo‘yicha yo‘qotish qayd etilmagan — bu yaxshi belgi',
    'export.failed': 'Excel faylini yuklab bo‘lmadi',
  },
  ru: {
    'status.utilized': 'Утилизировано',
    'status.defective': 'Брак',
    'excluded': 'Без компенсации',
    'search': 'Товар, SKU или штрих-код',
    'barcode': 'Штрих-код',
    'unitPrice': 'За единицу',
    'excludedHint': 'Утилизация и брак не включены в компенсацию.',

    title: 'Потерянные товары',
    subtitle: 'Товар, которого нет в учёте на складе Uzum, брак и компенсации',
    'tab.losses': 'Отчёт по потерям',
    'tab.comp': 'Отчёт по компенсациям',
    'kpi.skus': 'SKU с потерями',
    'kpi.skusHint': 'Есть хотя бы одна потеря',
    'kpi.qty': 'Количество потерь',
    'kpi.qtyHint': 'Всего штук',
    'kpi.amount': 'Сумма к возврату',
    'kpi.amountHint': 'Формула Uzum: цена продажи − комиссия',
    'kpi.compensated': 'Получено компенсаций',
    'kpi.compHint': '{pct} от суммы требований',
    'filter.scheme': 'Схема',
    'filter.status': 'Статус',
    'scheme.all': 'Все',
    'status.all': 'Все статусы',
    'status.open': 'Открыто',
    'status.claimed': 'Претензия отправлена',
    'status.compensated': 'Компенсировано',
    'status.rejected': 'Отклонено',
    'type.lost': 'Утеряно',
    'type.damaged': 'Повреждено',
    'type.not_delivered': 'Не доставлено',
    'col.product': 'Товар',
    'col.type': 'Тип',
    'col.scheme': 'Схема',
    'col.qty': 'Шт.',
    'col.amount': 'Сумма',
    'col.compensated': 'Компенсация',
    'col.status': 'Статус',
    'col.date': 'Дата',
    'table.title': 'Список потерь',
    'table.pageTotal': 'Итого на странице',
    'btn.claim': 'Подготовить претензию',
    'btn.claimN': 'Подготовить претензию ({n})',
    'btn.copy': 'Копировать',
    'btn.copied': 'Скопировано',
    'btn.close': 'Закрыть',
    'sel.count': 'Выбрано строк: {n}',
    'sel.clear': 'Снять выделение',
    'claim.title': 'Претензия в Uzum',
    'claim.descSelected': 'Подготовлено по {n} выбранным записям',
    'claim.descAll': 'Подготовлено по всем открытым потерям за период',
    'claim.hint':
      'Официальные документы (в шаблоне Word от Uzum) — в ZIP выше. Этот текст — для чата поддержки, с обоснованием. Рассмотрение занимает до 60 дней; минимальная сумма — 500 000 сум.',
    'claim.support': 'Поддержка Uzum',
    'claim.empty': 'Подходящих записей для претензии не найдено',
    'claim.copiedToast': 'Текст претензии скопирован',
    'claim.copyFailed': 'Не удалось скопировать',
    'comp.received': 'Получено компенсаций',
    'comp.receivedHint': 'Выплачено по {n} записям',
    'comp.pending': 'Ожидается',
    'comp.pendingHint': '{n} записей на рассмотрении',
    'comp.rejected': 'Отклонено',
    'comp.rejectedHint': 'Отклонено записей: {n}',
    'comp.rate': 'Уровень возмещения',
    'comp.rateHint': 'Отношение полученной компенсации к заявленной сумме',
    'comp.receivedTable': 'Полученные компенсации',
    'comp.receivedTableSub': 'История выплат Uzum по потерям',
    'comp.pendingTable': 'Ожидаемые компенсации',
    'comp.pendingTableSub': 'Записи с отправленной претензией или ещё не оформленные',
    'comp.emptyReceived': 'Компенсации ещё не получены',
    'comp.emptyReceivedHint': 'После отправки претензии выплаты появятся здесь',
    'comp.emptyPending': 'Нет ожидающих записей',
    'comp.emptyPendingHint': 'Все потери закрыты',
    'empty.title': 'Потери не найдены',
    'empty.hint': 'За выбранный период и фильтры потерь не зафиксировано — это хороший знак',
    'export.failed': 'Не удалось скачать файл Excel',
  },
  en: {
    'status.utilized': 'Disposed',
    'status.defective': 'Defective',
    'excluded': 'Excluded',
    'search': 'Product, SKU or barcode',
    'barcode': 'Barcode',
    'unitPrice': 'Per unit',
    'excludedHint': 'Disposed and defective units are excluded from compensation.',

    title: 'Lost items',
    subtitle: 'Items unaccounted for at the Uzum warehouse, defects and compensations',
    'tab.losses': 'Losses report',
    'tab.comp': 'Compensations report',
    'kpi.skus': 'SKUs with losses',
    'kpi.skusHint': 'At least one loss recorded',
    'kpi.qty': 'Lost units',
    'kpi.qtyHint': 'Units in total',
    'kpi.amount': 'Claimable amount',
    'kpi.amountHint': 'Uzum formula: sale price − commission',
    'kpi.compensated': 'Compensated',
    'kpi.compHint': '{pct} of the claimable amount',
    'filter.scheme': 'Scheme',
    'filter.status': 'Status',
    'scheme.all': 'All',
    'status.all': 'All statuses',
    'status.open': 'Open',
    'status.claimed': 'Claim sent',
    'status.compensated': 'Compensated',
    'status.rejected': 'Rejected',
    'type.lost': 'Lost',
    'type.damaged': 'Damaged',
    'type.not_delivered': 'Not delivered',
    'col.product': 'Product',
    'col.type': 'Type',
    'col.scheme': 'Scheme',
    'col.qty': 'Units',
    'col.amount': 'Amount',
    'col.compensated': 'Compensation',
    'col.status': 'Status',
    'col.date': 'Date',
    'table.title': 'Loss records',
    'table.pageTotal': 'Page total',
    'btn.claim': 'Prepare a claim',
    'btn.claimN': 'Prepare a claim ({n})',
    'btn.copy': 'Copy',
    'btn.copied': 'Copied',
    'btn.close': 'Close',
    'sel.count': '{n} rows selected',
    'sel.clear': 'Clear selection',
    'claim.title': 'Claim to Uzum',
    'claim.descSelected': 'Prepared from {n} selected records',
    'claim.descAll': 'Prepared from every open loss in the period',
    'claim.hint':
      'The official documents (in Uzum’s Word template) are in the ZIP above. This text is for the support chat, with the evidence. Review takes up to 60 days; the minimum amount is 500,000 UZS.',
    'claim.support': 'Uzum support',
    'claim.empty': 'No records match this claim',
    'claim.copiedToast': 'Claim text copied',
    'claim.copyFailed': 'Copying failed',
    'comp.received': 'Compensation received',
    'comp.receivedHint': 'Paid out for {n} records',
    'comp.pending': 'Pending',
    'comp.pendingHint': '{n} records under review',
    'comp.rejected': 'Rejected',
    'comp.rejectedHint': '{n} records rejected',
    'comp.rate': 'Recovery rate',
    'comp.rateHint': 'Compensation received versus the amount claimed',
    'comp.receivedTable': 'Received compensations',
    'comp.receivedTableSub': 'History of payouts from Uzum',
    'comp.pendingTable': 'Pending compensations',
    'comp.pendingTableSub': 'Records with a claim sent or not filed yet',
    'comp.emptyReceived': 'No compensation yet',
    'comp.emptyReceivedHint': 'Payouts appear here once a claim is filed',
    'comp.emptyPending': 'Nothing pending',
    'comp.emptyPendingHint': 'Every loss has been settled',
    'empty.title': 'No losses found',
    'empty.hint': 'Nothing was lost for the selected period and filters — that is a good sign',
    'export.failed': 'Could not download the Excel file',
  },
});

type Tab = 'losses' | 'balance' | 'comp';
type SchemeFilter = 'all' | 'FBO' | 'FBS';
type StatusFilter = 'all' | LossRow['status'];

const TYPE_TONE: Record<LossRow['type'], Tone> = {
  lost: 'danger',
  damaged: 'warn',
  not_delivered: 'info',
};

const STATUSES: StatusFilter[] = ['all', 'open', 'claimed', 'compensated', 'rejected', 'utilized', 'defective'];
const selectable = (r: LossRow) => r.status === 'open';

export default function Losses() {
  const t = useT('losses');
  const f = useFormat();
  const q = usePeriodQuery();

  const [tab, setTab] = useState<Tab>('losses');
  const [scheme, setScheme] = useState<SchemeFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  useEffect(() => {
    setSelected([]);
    setClaimOpen(false);
    setPage(1);
  }, [q.storeId, q.from, q.to, tab, search]);
  const [claimOpen, setClaimOpen] = useState(false);
  const [detail, setDetail] = useState<LossRow | null>(null);
  const [exporting, setExporting] = useState(false);

  const query = useMemo(
    () => ({
      ...q,
      page,
      pageSize: tab === 'comp' ? 500 : 25,
      search: tab === 'losses' ? search.trim() || undefined : undefined,
      comp: tab === 'comp' ? '1' : undefined,
      scheme: scheme === 'all' ? undefined : scheme,
      status: tab !== 'losses' || status === 'all' ? undefined : status,
    }),
    [q, page, scheme, status, tab, search],
  );

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['warehouse-losses', query],
    queryFn: () => api.get<LossesResponse>('/warehouse/losses', query),
  });

  /** Server filtrni qo'llamagan bo'lsa ham natija bir xil bo'lishi uchun mahalliy filtr */
  const rows = useMemo(() => {
    const items = data?.rows.items ?? [];
    return items.filter(
      (r) => (scheme === 'all' || r.scheme === scheme) && (tab !== 'losses' || status === 'all' || r.status === status),
    );
  }, [data, scheme, status, tab]);

  const totals = data?.totals ?? { skuCount: 0, qty: 0, amount: 0, compensated: 0 };
  const coverPct = totals.amount > 0 ? (totals.compensated / totals.amount) * 100 : 0;

  const candidates = rows.filter(selectable);
  const allSelected = candidates.length > 0 && candidates.every(r => selected.includes(r.id));
  const toggleAll = () => setSelected(cur => allSelected
    ? cur.filter(id => !candidates.some(r => r.id === id)) : [...new Set([...cur, ...candidates.map(r => r.id)])]);
  const toggleOne = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
    setSelected([]);
  };

  const onExport = async () => {
    setExporting(true);
    try {
      const blob = await api.blob('/export/losses', query);
      downloadBlob(blob, `losses-${q.from}_${q.to}.xlsx`);
    } catch {
      toast.error(t('export.failed'));
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<LossRow>[] = useMemo(
    () => [
      {
        key: 'select',
        width: 44,
        header: <RowCheck checked={allSelected} onChange={toggleAll} />,
        render: (r) => selectable(r) ? <RowCheck checked={selected.includes(r.id)} onChange={() => toggleOne(r.id)} /> : null,
      },
      {
        key: 'product',
        header: t('col.product'),
        render: (r) => (
          <ProductTitleCell
            title={r.title ?? r.sku ?? '—'}
            subtitle={[r.status === 'utilized' && r.note, r.sku, r.uzumSkuId && 'ID ' + r.uzumSkuId].filter(Boolean).join(' · ')}
            imageUrl={r.imageUrl}
            maxWidth={210}
            minWidth={140}
          />
        ),
        sortable: true,
        sortValue: (r) => r.title ?? r.sku ?? '',
      },
      {
        key: 'type',
        header: t('col.type'),
        /*
          Tur va sxema bitta katakda (ustma-ust): alohida "Sxema" ustuni bilan
          jadval 1366px ga sig'masdan, "Holat" ustuni ekrandan chiqardi.
        */
        render: (r) => (
          <div className="flex flex-col items-start gap-1">
            {r.status === 'utilized' ? (
              <Badge tone="muted">{t('status.utilized')}</Badge>
            ) : r.kind ? (
              <Badge tone={LOSS_KIND_TONE[r.kind]} className="whitespace-nowrap">
                {t(`kind.${r.kind}`)}
              </Badge>
            ) : (
              <Badge tone={TYPE_TONE[r.type]} className="whitespace-nowrap">
                {t(`type.${r.type}`)}
              </Badge>
            )}
            <Badge tone={r.scheme === 'FBO' ? 'violet' : 'info'} className="px-2 py-0 text-2xs">
              {r.scheme}
            </Badge>
          </div>
        ),
        sortValue: (r) => r.kind ?? r.type,
      },
      {
        key: 'barcode',
        header: t('barcode'),
        render: r => <span className="tnum text-xs">{r.barcode || '—'}</span>,
        hideOnMobile: true,
      },
      {
        key: 'unitPrice',
        header: t('unitPrice'),
        align: 'right',
        render: r => r.unitPrice ? <span className="tnum whitespace-nowrap">{f.money(r.unitPrice)}</span> : '—',
        hideOnMobile: true,
      },
      {
        key: 'qty',
        header: t('col.qty'),
        align: 'right',
        render: (r) => <span className="tnum">{f.num(r.qty)}</span>,
        sortable: true,
        sortValue: (r) => r.qty,
      },
      {
        key: 'amount',
        header: t('col.amount'),
        align: 'right',
        render: (r) => <span className="tnum font-medium text-ink">{f.money(r.amount)}</span>,
        sortable: true,
        sortValue: (r) => r.amount,
      },
      {
        key: 'compensated',
        header: t('col.compensated'),
        align: 'right',
        render: (r) => (
          <span className={cn('tnum', r.compensated > 0 ? 'font-semibold text-brand-ink' : 'text-muted')}>
            {r.compensated > 0 ? f.money(r.compensated) : '—'}
          </span>
        ),
        sortable: true,
        sortValue: (r) => r.compensated,
      },
      {
        key: 'status',
        header: t('col.status'),
        // nowrap: "Da'vo yuborilgan" ikki qatorga sinib, nishon cho'zilib qolardi
        render: (r) => (
          <Badge tone={LOSS_STATUS_TONE[r.status]} dot className="whitespace-nowrap">
            {t(`status.${r.status}`)}
          </Badge>
        ),
        sortValue: (r) => r.status,
      },
      {
        key: 'date',
        header: t('col.date'),
        align: 'right',
        hideOnMobile: true,
        render: (r) => <span className="tnum text-muted">{f.date(r.happenedAt)}</span>,
        sortable: true,
        sortValue: (r) => r.happenedAt,
      },
    ],
    [t, f, selected, allSelected, rows],
  );

  const pageQty = rows.reduce((s, r) => s + r.qty, 0);
  const pageAmount = rows.reduce((s, r) => s + r.amount, 0);
  const pageComp = rows.reduce((s, r) => s + r.compensated, 0);

  return (
    <>
      <PageHeader
        icon={<PackageX className="h-5 w-5" />}
        title={t('title')}
        description={t('subtitle')}
        badge={<PreviewBadge feature="losses_report" />}
        meta={
          <>
            {/* Tovar balansi butun davr bo'yicha — davr chipi faqat yo'qotish/kompensatsiya tablarida */}
            {tab !== 'balance' ? (
              <span className="meta-chip tnum">
                <CalendarRange className="h-3.5 w-3.5" />
                {f.date(q.from)} — {f.date(q.to)}
              </span>
            ) : null}
            <DataFreshness />
          </>
        }
        actions={
          tab === 'balance' ? undefined : (
            <>
              <Button
                variant="outline"
                icon={<Download className="h-4 w-4" />}
                loading={exporting}
                onClick={onExport}
              >
                Excel
              </Button>
              {tab === 'losses' && <Button icon={<FileText className="h-4 w-4" />}
                disabled={!selected.length && !candidates.length} onClick={() => setClaimOpen(true)}>
                {selected.length ? t('btn.claimN', { n: selected.length }) : t('btn.claim')}
              </Button>}
            </>
          )
        }
      >
        <Select className="h-10 py-0 sm:hidden" aria-label={t('title')} value={tab}
          onChange={e => setTab(e.target.value as Tab)}>
          {(['losses', 'balance', 'comp'] as const).map(k => <option key={k} value={k}>{t('tab.' + k)}</option>)}
        </Select>
        <div className="hidden sm:block">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'losses', label: t('tab.losses') },
            { value: 'balance', label: t('tab.balance') },
            { value: 'comp', label: t('tab.comp') },
          ]}
        />
        </div>
      </PageHeader>

      <FilterBar>
        {tab !== 'balance' ? (
          <Segmented<SchemeFilter>
            size="sm"
            value={scheme}
            onChange={resetPage(setScheme)}
            options={[
              { value: 'all', label: t('scheme.all') },
              { value: 'FBO', label: 'FBO' },
              { value: 'FBS', label: 'FBS' },
            ]}
          />
        ) : null}
        {tab === 'losses' ? (
          <Select
            className="h-10 w-auto py-0"
            value={status}
            onChange={(e) => resetPage(setStatus)(e.target.value as StatusFilter)}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`status.${s}`)}
              </option>
            ))}
          </Select>
        ) : null}
        {tab === 'losses' && <input value={search} type="search" placeholder={t('search')} aria-label={t('search')}
          onChange={e => setSearch(e.target.value)} className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm text-ink" />}
        {selected.length ? (
          <div className="flex items-center gap-2">
            <Badge tone="brand">{t('sel.count', { n: selected.length })}</Badge>
            <button
              type="button"
              onClick={() => setSelected([])}
              className="text-xs font-medium text-muted transition-colors hover:text-ink"
            >
              {t('sel.clear')}
            </button>
          </div>
        ) : null}
      </FilterBar>

      <PlanGate feature="losses_report">
        <div className="space-y-5">
          {tab !== 'losses' ? null : (
            <StatGrid>
              <StatCard
                label={t('kpi.skus')}
                value={f.num(totals.skuCount)}
                hint={t('kpi.skusHint')}
                icon={<Boxes className="h-5 w-5" />}
                tone="info"
                loading={isLoading}
              />
              <StatCard
                label={t('kpi.qty')}
                value={f.num(totals.qty)}
                hint={t('kpi.qtyHint')}
                icon={<Hash className="h-5 w-5" />}
                tone="warn"
                loading={isLoading}
              />
              <StatCard
                label={t('kpi.amount')}
                value={f.money(totals.amount)}
                hint={t('kpi.amountHint')}
                icon={<Coins className="h-5 w-5" />}
                tone="danger"
                loading={isLoading}
              />
              <StatCard
                label={t('kpi.compensated')}
                value={f.money(totals.compensated)}
                hint={t('kpi.compHint', { pct: f.pct(coverPct) })}
                icon={<ShieldCheck className="h-5 w-5" />}
                tone="brand"
                loading={isLoading}
              />
            </StatGrid>
          )}

          {isError ? (
            <Card>
              <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => refetch()} />
            </Card>
          ) : tab === 'balance' ? (
            <BalanceTab balance={data?.balance} loading={isLoading} />
          ) : tab === 'comp' ? (
            <>
              <ClaimHistory storeId={q.storeId} scheme={query.scheme} />
              <CompensationsTab rows={rows} loading={isLoading} claims={data?.claims} />
            </>
          ) : (
            <>
              {data && (data.utilizedQty ?? 0) > 0 ? (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
                  <Badge tone="warn">{t('status.utilized')} · {data.utilizedQty}</Badge>
                  <span className="text-muted">{t('excludedHint')}</span>
                  <button className="ml-auto font-medium text-brand-ink" onClick={() => resetPage(setStatus)(status === 'utilized' ? 'all' : 'utilized')}>
                    {status === 'utilized' ? t('status.all') : t('status.utilized')}
                  </button>
                </div>
              ) : null}
              {data && data.open.amount > 0 ? (
                <ClaimMinimum amount={data.open.amount} min={data.balance.rules.minClaim} />
              ) : null}
              <Card>
                <CardHeader
                  icon={<PackageX className="h-4 w-4" />}
                  title={t('table.title')}
                  subtitle={t('table.note')}
                  actions={
                    <span className="meta-chip tnum">
                      {f.num(data?.rows.total ?? 0)} {t('common.rows')}
                    </span>
                  }
                />
                <div className="mt-4">
                  <DataTable
                    columns={columns}
                    rows={rows}
                    rowKey={(r) => r.id}
                    loading={isLoading}
                    onRowClick={setDetail}
                    empty={<EmptyState icon={<PackageX className="h-6 w-6" />} title={t('empty.title')} hint={t('empty.hint')} />}
                    pagination={
                      data
                        ? {
                            page: data.rows.page,
                            pages: data.rows.pages,
                            total: data.rows.total,
                            pageSize: data.rows.pageSize,
                            onPage: (p) => setPage(p),
                          }
                        : undefined
                    }
                    footer={
                      rows.length ? (
                        <>
                          <td className="px-5 py-3 eyebrow-lg" colSpan={5}>
                            {t('table.pageTotal')}
                          </td>
                          <td className="tnum px-5 py-3 text-right">{f.num(pageQty)}</td>
                          {/* nowrap: summa "so'm" bilan ikki qatorga sinmasin */}
                          <td className="tnum whitespace-nowrap px-5 py-3 text-right">{f.money(pageAmount)}</td>
                          <td className="tnum whitespace-nowrap px-5 py-3 text-right text-brand-ink">{f.money(pageComp)}</td>
                          <td className="px-5 py-3" colSpan={2} />
                        </>
                      ) : undefined
                    }
                  />
                </div>
              </Card>
            </>
          )}
        </div>
      </PlanGate>

      <ClaimDraftModal open={claimOpen} onClose={() => setClaimOpen(false)} ids={selected} query={query} />
      <LossDetailModal row={detail} onClose={() => setDetail(null)} />
    </>
  );
}

/**
 * Uzum kompensatsiyaga da'voni faqat ma'lum summadan boshlab qabul qiladi
 * (qo'llanma 6.8). Sotuvchi bekorga da'vo yozmasligi uchun shu yerning o'zida
 * aytiladi: hozir yuborsa bo'ladimi yoki yana qancha yig'ilishi kerak.
 */
function ClaimMinimum({ amount, min }: { amount: number; min: number }) {
  const t = useT('losses');
  const f = useFormat();
  const enough = amount >= min;
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-2xl border p-4',
        enough ? 'border-brand/30 bg-brand/5' : 'border-warn/30 bg-warn/5',
      )}
    >
      <Info className={cn('mt-0.5 h-4 w-4 shrink-0', enough ? 'text-brand-ink' : 'text-warn-ink')} />
      <p className="text-sm leading-relaxed text-ink-soft">
        {enough
          ? t('min.ok', { amount: f.money(amount), min: f.money(min) })
          : t('min.below', { amount: f.money(amount), min: f.money(min), left: f.money(min - amount) })}
      </p>
    </div>
  );
}

/** Jadval qatorini tanlash uchun katakcha */
function RowCheck({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      className="h-4 w-4 cursor-pointer rounded border-line bg-surface-2 accent-brand"
    />
  );
}
