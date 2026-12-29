import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { BudgetCandidate } from '@savdoiq/shared';
import { api } from '@/lib/api';
import { allocateBudget } from '@/lib/planning';
import { useFormat, useLang } from '@/i18n';
import { useSession } from '@/store/session';
import { Calculator, ChevronDown } from '@/components/icons';

const copy = {
  uz: {
    title: 'Budjetga mos xarid', budget: 'Xarid uchun mablag‘ (so‘m)', spent: 'Xarid', left: 'Qoladi',
    profit: 'Taxminiy foyda', empty: 'Budjetga mos shoshilinch xarid topilmadi.',
    hint: 'Butun do‘kon bo‘yicha avval kritik, so‘ng sarmoyaga nisbatan ko‘proq foyda beradigan tovarlar tanlanadi. Hisob oxirgi 30 kun, hozirgi tannarx va barcha dona sotilishi taxminiga asoslangan. Umumiy xarajatlar kirmaydi.',
    skipped: 'Ma’lumot yetarli bo‘lmagan yoki foydasiz SKU', unit: 'dona', retry: 'Qayta urinish', loading: 'Hisoblanmoqda…',
  },
  ru: {
    title: 'Закупка по бюджету', budget: 'Бюджет (сум)', spent: 'Закупка', left: 'Остаток',
    profit: 'Прогноз прибыли', empty: 'Нет срочных закупок по этому бюджету.',
    hint: 'Сначала критические товары, затем по доходности вложений по всему магазину. Оценка по последним 30 дням и текущей себестоимости при продаже всех единиц, без общих расходов.',
    skipped: 'Без данных или без прибыли', unit: 'шт.', retry: 'Повторить', loading: 'Расчёт…',
  },
  en: {
    title: 'Purchase by budget', budget: 'Budget (UZS)', spent: 'Purchase', left: 'Remaining',
    profit: 'Estimated profit', empty: 'No urgent replenishments fit this budget.',
    hint: 'Prioritizes critical stock, then return on investment across the store. Based on the last 30 days and current costs, assuming every unit sells. Excludes overhead.',
    skipped: 'Insufficient data or no profit', unit: 'units', retry: 'Retry', loading: 'Calculating…',
  },
};

export function Budget({ storeId }: { storeId?: string }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const company = useSession(s => [s.me?.user.id, s.me?.company?.id].join(':'));
  const f = useFormat();
  const t = copy[useLang()];
  const q = useQuery({
    queryKey: ['planner', 'budget', company, storeId],
    queryFn: () => api.get<{ rows: BudgetCandidate[]; skipped: number }>('/planner/budget', { storeId }),
    enabled: open,
  });
  const result = allocateBudget(Number(input), q.data?.rows ?? []);
  return (
    <details className="card group mb-5" onToggle={e => setOpen(e.currentTarget.open)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-display font-semibold text-ink">
        <Calculator className="h-5 w-5 text-brand-ink" />{t.title}
        <ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" />
      </summary>
      <div className="space-y-3 px-4 pb-4">
        <p className="text-xs leading-relaxed text-muted">{t.hint}</p>
        <label className="block text-sm text-ink-soft">{t.budget}
          <input inputMode="numeric" className="mt-1 block w-full max-w-sm rounded-xl border border-line bg-bg px-3 py-2 text-base text-ink"
            value={input ? f.num(Number(input)) : ''} placeholder="10 000 000"
            onChange={e => setInput(e.target.value.replace(/\D/g, '').slice(0, 13))} />
        </label>
        {q.isError ? <button className="btn-outline" onClick={() => void q.refetch()}>{t.retry}</button> :
          q.isLoading ? <p className="text-muted">{t.loading}</p> :
          q.data && Number(input) > 0 && <>
            <div className="grid gap-2 sm:grid-cols-3">
              {[[t.spent, result.spent], [t.left, result.left], [t.profit, result.profit]].map(([key, value]) =>
                <div key={key} className="rounded-xl bg-surface-2 p-3 text-xs text-muted">{key}
                  <p className="tnum mt-1 text-base font-semibold text-ink">{f.money(Number(value))}</p>
                </div>)}
            </div>
            {!result.rows.length && <p className="text-sm text-muted">{t.empty}</p>}
            <div className="max-h-80 divide-y divide-line overflow-auto">
              {result.rows.map(row => <div key={row.skuId} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0"><p className="truncate font-semibold text-ink">{row.title}</p>
                  <span className="text-xs text-muted">{row.sku}</span></div>
                <div className="tnum shrink-0 text-right"><b className="text-brand-ink">{row.qty} {t.unit}</b>
                  <p className="text-xs text-muted">{f.money(row.cost)}</p></div>
              </div>)}
            </div>
            {q.data.skipped > 0 && <p className="text-xs text-muted">{t.skipped} · {q.data.skipped}</p>}
          </>}
      </div>
    </details>
  );
}
