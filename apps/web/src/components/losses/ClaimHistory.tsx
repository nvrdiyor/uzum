import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ClaimApplication } from '@savdoiq/shared';
import { ChevronDown, Download, RefreshCw, Trash2 } from '@/components/icons';
import { Badge, Button, Card, ErrorState, Input, Skeleton, toast } from '@/components/ui';
import { registerNamespace, useFormat, useT } from '@/i18n';
import { api } from '@/lib/api';
import { downloadBlob } from '@/lib/utils';
import { useSession } from '@/store/session';

registerNamespace('claimHistory', {
  uz: {
    title: 'Arizalar tarixi', refresh: 'Yangilash', count: 'Arizalar', requested: 'Da’vo summasi',
    received: 'To‘langan', coverage: 'Qoplangan', pieces: '{n} dona', draft: 'Qoralama',
    open: 'Ochiq', closed: 'Yopilgan', send: 'Yuborildi deb belgilash', close: 'Arizani yopish',
    closeHint: 'To‘lanmagan qoldiq bo‘yicha kutishni tugatib, arizani yopasizmi?',
    remove: 'Qoralamani o‘chirish', confirm: 'Qoralama o‘chirilsinmi? Yo‘qotishlar ro‘yxatda qoladi.',
    ticket: 'Murojaat №', save: 'Saqlash', saved: 'Ariza yangilandi', code: 'Shtrix-kod',
    product: 'Mahsulot / SKU', qty: 'Dona', total: 'Summa', paid: 'To‘langan dona',
    hint: 'Barcha davrlar. Qoralamalar da’vo summasiga kirmaydi. ZIP joriy rekvizitlar bilan yuklanadi.',
    empty: 'Da’vo hujjatlarini tayyorlaganingizda ariza shu yerda ko‘rinadi.',
  },
  ru: {
    title: 'История заявлений', refresh: 'Обновить', count: 'Заявления', requested: 'Заявлено',
    received: 'Выплачено', coverage: 'Покрыто', pieces: '{n} шт.', draft: 'Черновик',
    open: 'Открыто', closed: 'Закрыто', send: 'Отметить отправленным', close: 'Закрыть заявление',
    closeHint: 'Завершить ожидание невыплаченного остатка и закрыть заявление?',
    remove: 'Удалить черновик', confirm: 'Удалить черновик? Потери останутся в списке.',
    ticket: 'Обращение №', save: 'Сохранить', saved: 'Заявление обновлено', code: 'Штрихкод',
    product: 'Товар / SKU', qty: 'Кол-во', total: 'Сумма', paid: 'Оплачено, шт.',
    hint: 'Все периоды. Черновики не входят в сумму. Для ZIP используются текущие реквизиты.',
    empty: 'Подготовленные заявления появятся здесь.',
  },
  en: {
    title: 'Claim history', refresh: 'Refresh', count: 'Applications', requested: 'Claimed',
    received: 'Paid', coverage: 'Covered', pieces: '{n} pcs', draft: 'Draft',
    open: 'Open', closed: 'Closed', send: 'Mark as submitted', close: 'Close claim',
    closeHint: 'Stop waiting for any outstanding payment and close the claim?',
    remove: 'Delete draft', confirm: 'Delete this draft? Loss records will be retained.',
    ticket: 'Ticket #', save: 'Save', saved: 'Claim updated', code: 'Barcode',
    product: 'Product / SKU', qty: 'Quantity', total: 'Amount', paid: 'Paid units',
    hint: 'All periods. Totals exclude drafts. ZIP files use current company details.',
    empty: 'Claims you prepare will appear here.',
  },
});

const path = '/warehouse/losses/applications';
const totals = (items: ClaimApplication['items']) => items.reduce((s, i) => ({
  total: s.total + i.qty * i.unitPrice, qty: s.qty + i.qty,
  paid: s.paid + i.paidQty * i.unitPrice, units: s.units + i.paidQty,
}), { total: 0, qty: 0, paid: 0, units: 0 });

export function ClaimHistory({ storeId, scheme }: { storeId?: string; scheme?: string }) {
  const company = useSession(s => s.me?.company);
  const enabled = company?.role === 'owner' || company?.role === 'manager';
  const t = useT('claimHistory');
  const qc = useQueryClient();
  const f = useFormat();
  const { data = [], isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['claim-applications', company?.id, storeId, scheme],
    queryFn: () => api.get<ClaimApplication[]>(path, { storeId, scheme }), enabled,
  });
  if (!enabled) return null;
  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (isError) return <ErrorState onRetry={() => refetch()} />;
  const { total, qty, paid, units } = totals(data.filter(a => a.status !== 'draft')
    .flatMap(a => a.items.filter(i => (!storeId || i.storeId === storeId) && (!scheme || i.scheme === scheme))));
  return <Card className="min-w-0 space-y-4 p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-bold text-ink">{t('title')}</h2><p className="text-xs text-muted">{t('hint')}</p></div>
      <Button size="sm" variant="outline" icon={<RefreshCw className="h-4 w-4" />} loading={isFetching}
        onClick={() => { void refetch(); void qc.invalidateQueries({ queryKey: ['warehouse-losses'] }); }}>{t('refresh')}</Button>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        [t('count'), f.num(data.length)], [t('requested'), f.money(total), t('pieces', { n: qty })],
        [t('received'), f.money(paid), t('pieces', { n: units })], [t('coverage'), f.pct(total ? paid / total * 100 : 0)],
      ].map(([label, value, note], idx) => <div key={label} className="rounded-xl border border-line bg-surface p-3">
        <div className="mb-1 text-xs text-muted">{label}</div>
        <div className={'tnum text-lg font-bold ' + ['text-ink','text-warn-ink','text-brand-ink','text-ink'][idx]}>{value}</div>
        {note && <span className="text-xs text-muted">{note}</span>}
      </div>)}
    </div>
    {data.length ? data.map(app => <Application key={app.number} app={app} />)
      : <p className="py-4 text-center text-sm text-muted">{t('empty')}</p>}
  </Card>;
}

function Application({ app }: { app: ClaimApplication }) {
  const t = useT('claimHistory');
  const f = useFormat();
  const [expanded, setExpanded] = useState(false);
  const { total, qty, paid, units } = totals(app.items);
  const url = path + '/' + app.number;
  const download = useMutation({
    mutationFn: () => api.download(url + '/download'),
    onSuccess: ({ blob, headers }) => downloadBlob(blob, headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1]
      ?? 'poteryanie_tovari_' + app.date.slice(2).replace(/-/g, '') + '-' + String(app.number).padStart(3, '0') + '.zip'),
    onError: e => toast.error(e.message),
  });
  return <article className="min-w-0 overflow-hidden rounded-xl border border-line">
    <div className="flex items-center gap-2 p-3">
      <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left text-sm">
        <ChevronDown className={'h-4 w-4 shrink-0 ' + (expanded ? 'rotate-180' : '')} />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2 font-semibold">
            <Badge tone={app.status === 'open' ? 'warn' : app.status === 'closed' ? 'brand' : 'info'}>{t(app.status)}</Badge>
            № {app.number} · {f.date(app.date)} · {[...new Set(app.items.map(i => i.scheme + ' · ' + i.storeTitle))].join(', ')}
            {app.ticket && <span className="break-all text-muted">#{app.ticket}</span>}
          </span>
          <span className="tnum mt-1 block text-xs text-muted">{f.money(total)} ({t('pieces', { n: qty })}) · {t('received')} {f.money(paid)} ({t('pieces', { n: units })})</span>
        </span>
      </button>
      <Button size="sm" variant="outline" loading={download.isPending} onClick={() => download.mutate()}
        icon={<Download className="h-4 w-4" />}>ZIP</Button>
    </div>
    {expanded && <ApplicationEditor key={app.revision} app={app} />}
  </article>;
}

function ApplicationEditor({ app }: { app: ClaimApplication }) {
  const t = useT('claimHistory');
  const f = useFormat();
  const qc = useQueryClient();
  const [ticket, setTicket] = useState(app.ticket);
  const [values, setValues] = useState(app.items.map(i => String(i.paidQty)));
  const draft = app.status === 'draft';
  const closed = app.status === 'closed';
  const url = path + '/' + app.number;
  const update = useMutation({
    mutationFn: async (action: 'save' | 'send' | 'close' | 'remove') => {
      if (action === 'remove') return api.del(url);
      if (action === 'send') return api.post('/warehouse/losses/claim-bulk', { number: app.number });
      return api.patch(url, { revision: app.revision, ticket, close: action === 'close',
        paid: app.items.map((item, index) => ({ id: item.id, qty: Number(values[index]) })) });
    },
    onSuccess: () => toast.success(t('saved')),
    onError: e => toast.error(e.message),
    onSettled: async () => {
      await Promise.all(['claim-applications','warehouse-losses','losses-claim-draft'].map(key =>
        qc.invalidateQueries({ queryKey: [key] })));
    },
  });
  const invalid = values.some((v, index) => !/^\d+$/.test(v) || Number(v) > app.items[index].qty);
  return <fieldset disabled={update.isPending} className="min-w-0 border-t border-line">
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="text-xs text-muted"><tr>{['product','code','qty','total','paid'].map(k =>
          <th key={k} className="px-3 py-2 font-medium">{t(k)}</th>)}</tr></thead>
        <tbody>{app.items.map((item, idx) => <tr className="border-t border-line" key={item.id}>
          <td className="max-w-xs break-words px-3 py-2">{item.name}
            <div className="text-xs text-muted">{item.code} · ID {item.sku} · {item.storeTitle}</div>
          </td>
          <td className="px-3 font-mono text-xs">{item.barcode}</td>
          <td className="tnum px-3">{item.qty}</td>
          <td className="tnum whitespace-nowrap px-3 font-semibold text-warn-ink">{f.money(item.qty * item.unitPrice)}</td>
          <td className="px-3">{app.status === 'open'
            ? <Input className="h-9 w-20" type="number" min="0" max={item.qty} value={values[idx]}
                aria-label={item.code + ' · ' + t('paid')} onChange={e => {
                  const next = [...values]; next[idx] = e.target.value; setValues(next);
                }} />
            : item.paidQty}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {!closed && <div className="flex flex-wrap items-center gap-2 border-t border-line p-3">
      <Input className="h-9 max-w-48" maxLength={100} aria-label={t('ticket')} placeholder={t('ticket')}
        value={ticket} onChange={e => setTicket(e.target.value)} />
      <Button size="sm" variant="outline" onClick={() => update.mutate('save')} disabled={invalid}>{t('save')}</Button>
      {draft ? <>
        <Button size="sm" disabled={ticket !== app.ticket} onClick={() => update.mutate('send')}>{t('send')}</Button>
        <Button size="sm" variant="ghost" className="ml-auto text-danger-ink" onClick={() => {
          if (window.confirm(t('confirm'))) update.mutate('remove');
        }} icon={<Trash2 className="h-4 w-4" />}>{t('remove')}</Button>
      </> : <Button size="sm" disabled={invalid} onClick={() => {
        if (window.confirm(t('closeHint'))) update.mutate('close');
      }}>{t('close')}</Button>}
    </div>}
  </fieldset>;
}
