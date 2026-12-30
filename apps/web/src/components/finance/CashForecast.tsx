import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, parseISODate, toBusinessDate, toISODate, type DebtForecast, type PayoutCalendarResponse } from '@savdoiq/shared';
import { useFormat, useLang } from '@/i18n';
import { api } from '@/lib/api';
import { cashLabels } from './cashLabels';
import { cashForecast } from '@/lib/planning';
import { useCanFetch } from '@/lib/view';
import { useFeature, useSession } from '@/store/session';
import { CalendarClock, ChevronDown, Plus, X } from '@/components/icons';

const field = 'rounded-lg border border-line bg-bg px-2.5 py-2 text-base text-ink min-w-0';
const digits = (v: string) => v.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13);

type Plan = { version: number; rows: { date: string; value: string }[] };

export function CashForecast({ plan }: Pick<PayoutCalendarResponse, 'plan'>) {
  const f = useFormat();
  const t = cashLabels[useLang()];
  const [open, setOpen] = useState(false);
  const details = useRef<HTMLDetailsElement>(null);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash !== '#cash' || !details.current) return;
    details.current.open = true;
    const frame = requestAnimationFrame(() => details.current?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  const [cash, setCash] = useState('');
  const client = useQueryClient();
  const [draft, setDraft] = useState<Plan>();
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<'saved' | 'failed' | 'conflict'>();
  const canRead = useCanFetch('/debts/forecast');
  const access = useFeature('debts');
  const enabled = canRead && access === 'full';
  const scope = useSession(s => [s.me?.user.id, s.me?.company?.id].join(':'));
  const today = toBusinessDate(new Date());
  const end = toISODate(addDays(parseISODate(today), 29));
  const planKey = ['payout', 'planned', scope, today];
  const saved = useQuery({
    queryKey: planKey, enabled: open,
    queryFn: () => api.get<Plan>('/payout/planned'),
    refetchOnWindowFocus: false,
  });
  const extras = draft?.rows ?? saved.data?.rows ?? [];
  function setExtras(rows: Plan['rows']) {
    setStatus(undefined);
    setDraft({ version: draft?.version ?? saved.data?.version ?? 0, rows });
  }
  async function save() {
    if (!draft || saving) return;
    setSaving(true);
    try {
      const result = await api.put<Plan>('/payout/planned', draft);
      client.setQueryData(planKey, result);
      setDraft(undefined);
      setStatus('saved');
    } catch (e) {
      setStatus((e as { status?: number }).status === 409 ? 'conflict' : 'failed');
    } finally { setSaving(false); }
  }
  const debts = useQuery({
    queryKey: ['debts', 'forecast', scope, today], enabled: enabled && open,
    queryFn: () => api.get<DebtForecast>('/debts/forecast'),
  });
  const { balance, low, shortage, rows } = cashForecast(today, Number(cash), plan, enabled ? debts.data?.rows ?? [] : [],
    extras.map(e => ({ date: e.date, amount: Number(e.value) })));
  const duplicate = extras.some((e, i) => Number(e.value) > 0 &&
    (extras.some((other, j) => j < i && e.date === other.date && Number(other.value) === Number(e.value)) ||
      (enabled && debts.data?.rows.some(d => d.date === e.date && d.amount === Number(e.value)))));
  const invalid = extras.some(e => e.date < today || e.date > end || !Number(e.value));
  return (
    <details id="cash" ref={details} className="card group mt-5 scroll-mt-24" onToggle={e => setOpen(e.currentTarget.open)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-display font-semibold text-ink">
        <CalendarClock className="h-5 w-5 text-brand-ink" />{t.title}
        <ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" />
      </summary>
      <div className="space-y-3 px-4 pb-4 text-sm text-ink">
        <p className="text-xs leading-relaxed text-muted">{t.hint}</p>
        {!enabled && <p className="text-warn-ink">{t.noDebts}</p>}
        {enabled && !!debts.data?.withoutSchedule && <p className="text-warn-ink">{t.noDate} · {debts.data.withoutSchedule}</p>}
        {enabled && debts.data?.approximateRate && <p className="text-warn-ink">{t.fx}</p>}
        <label className="block">{t.opening}
          <input inputMode="numeric" placeholder="0" className={field + ' mt-1 block w-full max-w-xs'}
            value={cash ? f.num(Number(cash)) : ''} onChange={e => setCash(digits(e.target.value))} />
        </label>
        {saved.isError && <button className="btn-outline" onClick={() => void saved.refetch()}>{t.retry}</button>}
        <fieldset disabled={saving || !saved.data} className="min-w-0 space-y-2 disabled:opacity-60">
        {extras.map((entry, i) => <div key={i} className="flex max-w-lg gap-1">
          <input type="date" aria-label={t.date} min={today} max={end} required value={entry.date} className={field + ' w-[46%] invalid:border-danger'}
            onChange={e => setExtras(extras.map((v, j) => i === j ? { ...v, date: e.target.value } : v))} />
          <input inputMode="numeric" aria-label={t.add} placeholder="UZS" value={entry.value ? f.num(Number(entry.value)) : ''}
            className={field + ' flex-1'} onChange={e => setExtras(extras.map((v, j) => i === j ? { ...v, value: digits(e.target.value) } : v))} />
          <button className="focusable rounded-lg p-2 text-muted" aria-label={t.remove}
            onClick={() => setExtras(extras.filter((_, j) => i !== j))}><X className="h-4 w-4" /></button>
        </div>)}
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={extras.length >= 100} className="flex items-center gap-1 py-1 font-medium text-brand-ink"
          onClick={() => setExtras([...extras, { date: today, value: '' }])}><Plus className="h-4 w-4" />{t.add}</button>
          {draft && <button className="btn-primary rounded-lg px-3 py-2 text-xs" disabled={invalid} onClick={() => void save()}>{t.save}</button>}
          {status && <span role="status" className={status === 'saved' ? 'text-brand-ink' : 'text-danger-ink'}>{t[status]}</span>}
        </div>
        </fieldset>
        {duplicate && <p role="alert" className="text-warn-ink">{t.duplicate}</p>}
        {enabled && debts.isError ? <button className="btn-outline" onClick={() => void debts.refetch()}>{t.retry}</button> :
          enabled && !debts.data ? <div className="h-12 animate-pulse rounded-xl bg-surface-2" /> :
          saved.data && !invalid && cash !== '' && <>
            <div className="grid gap-2 sm:grid-cols-2">
              {([ [t.total, balance], [t.low, low] ] as const).map(([label, n]) =>
                <div key={label} className="rounded-xl bg-surface-2 p-3 text-xs text-muted">{label}
                  <p className={'tnum mt-1 text-base font-semibold ' + (n < 0 ? 'text-danger-ink' : 'text-ink')}>{f.money(n)}</p>
                </div>)}
            </div>
            {shortage && <p role="status" className="rounded-lg bg-danger/10 p-3 font-medium text-danger-ink">
              {f.date(shortage.date)} · {t.missing} · {f.money(-shortage.balance)}
            </p>}
            {!rows.length ? <p>{t.empty}</p> : <div className="max-h-80 overflow-auto">
              <table className="tnum w-full whitespace-nowrap text-right text-xs">
                <thead className="sticky top-0 bg-surface text-muted"><tr>
                  {[t.date, t.incoming, t.debt, t.extra, t.balance].map(s => <th key={s} className="px-2 py-2 first:text-left">{s}</th>)}
                </tr></thead>
                <tbody>{rows.map(d => <tr key={d.date} className="border-t border-line">
                  <td className="p-2 text-left">{f.date(d.date)}</td>
                  {[d.incoming, d.debts, d.planned].map((n, i) => <td key={i} className="p-2">{n ? f.num(n) : '—'}</td>)}
                  <td className={d.balance < 0 ? 'p-2 text-danger-ink' : 'p-2'}>{f.num(d.balance)}</td>
                </tr>)}</tbody>
              </table>
            </div>}
          </>}
      </div>
    </details>
  );
}
