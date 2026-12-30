import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, parseISODate, toBusinessDate, toISODate, type DebtForecast, type PayoutCalendarResponse } from '@savdoiq/shared';
import { useFormat, useLang } from '@/i18n';
import { api } from '@/lib/api';
import { cashForecast } from '@/lib/planning';
import { useCanFetch } from '@/lib/view';
import { useFeature, useSession } from '@/store/session';
import { CalendarClock, ChevronDown, Plus, X } from '@/components/icons';

const words = {
  uz: {
    save: 'Rejani saqlash', saved: 'Reja saqlandi', failed: 'Saqlanmadi. Qayta urinib ko‘ring.',
    conflict: 'Reja boshqa oynada o‘zgargan. Yangi nusxani olish uchun sahifani yangilang.',
    duplicate: 'Shu sana va summadagi qarz yoki qo‘shimcha to‘lov bor. Ikki marta hisoblanmaganini tekshiring.',
    title: 'Pul oqimi · 30 kun', opening: 'Hozir qo‘ldagi pul (so‘m)', add: 'Rejadagi xarajat', remove: 'Olib tashlash',
    date: 'Sana', incoming: 'Uzumdan', debt: 'Qarzlar', extra: 'Reja', balance: 'Qoldiq', missing: 'Pul yetishmaydi',
    hint: 'Bugundan boshlab kun oxiridagi qoldiq. Uzum jadvalidagi sof tushum va sizga ko‘rinadigan qarzlar olinadi. Kechikkan to‘lovlar bugunga yoziladi. Yangi sotuvlar hisobga olinmaydi. Faqat qo‘shimcha xarajatlar hisobingizda saqlanadi. Qo‘ldagi pulni har safar kiriting.',
    noDebts: 'Qarzlar ulanmagan. Majburiy to‘lovlarni qo‘lda kiriting.', noDate: 'Jadvalsiz qarzlar kirmadi',
    fx: 'Taxminiy valyuta kursi ishlatildi.', retry: 'Qarzlarni qayta yuklash', total: 'Davr oxirida', low: 'Eng kam qoldiq', empty: 'Rejada to‘lov yo‘q.',
  },
  ru: {
    save: 'Сохранить план', saved: 'План сохранён', failed: 'Не удалось сохранить. Попробуйте снова.',
    conflict: 'План изменён в другом окне. Обновите страницу, чтобы получить новую версию.',
    duplicate: 'Уже есть платёж с такой датой и суммой. Проверьте, нет ли двойного учёта.',
    title: 'Денежный поток · 30 дней', opening: 'Деньги на руках (сум)', add: 'Плановый расход', remove: 'Убрать',
    date: 'Дата', incoming: 'От Uzum', debt: 'Долги', extra: 'План', balance: 'Остаток', missing: 'Нехватка денег',
    hint: 'Остаток на конец дня с сегодняшнего дня. Учтены выплаты Uzum за вычетом комиссии и доступные долги. Просрочки отнесены на сегодня. Новые продажи не включены. Сохраняются только дополнительные расходы. Остаток вводится заново.',
    noDebts: 'Долги не подключены. Введите платежи вручную.', noDate: 'Исключены долги без графика',
    fx: 'Применён примерный курс.', retry: 'Обновить долги', total: 'В конце периода', low: 'Минимум', empty: 'Нет платежей.',
  },
  en: {
    save: 'Save plan', saved: 'Plan saved', failed: 'Could not save. Try again.',
    conflict: 'The plan changed in another tab. Refresh to load the current version.',
    duplicate: 'Another payment has the same date and amount. Check for double counting.',
    title: 'Cash flow · 30 days', opening: 'Available cash (UZS)', add: 'Planned expense', remove: 'Remove',
    date: 'Date', incoming: 'From Uzum', debt: 'Debts', extra: 'Plan', balance: 'Balance', missing: 'Shortfall',
    hint: 'End-of-day balances starting today. Includes scheduled net Uzum payouts and visible debts. Overdue payments count today. Excludes future sales. Only planned expenses are saved to your account. Enter the opening balance each time.',
    noDebts: 'Debts unavailable. Enter obligations manually.', noDate: 'Excluded debts without a schedule',
    fx: 'Estimated exchange rate used.', retry: 'Reload debts', total: 'Closing balance', low: 'Lowest balance', empty: 'No payments planned.',
  },
};
const field = 'rounded-lg border border-line bg-bg px-2.5 py-2 text-base text-ink min-w-0';
const digits = (v: string) => v.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13);

type Plan = { version: number; rows: { date: string; value: string }[] };

export function CashForecast({ plan }: Pick<PayoutCalendarResponse, 'plan'>) {
  const f = useFormat();
  const t = words[useLang()];
  const [open, setOpen] = useState(false);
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
    <details className="card group mt-5" onToggle={e => setOpen(e.currentTarget.open)}>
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
