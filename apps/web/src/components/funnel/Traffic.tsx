import { useState } from 'react';
import { pct, type FunnelResponse } from '@savdoiq/shared';
import { useFormat, useLang } from '@/i18n';
import { ChevronDown, Filter } from '@/components/icons';

const labels = {
  uz: {
    title: 'Ko‘rsatishdan buyurtmagacha', fields: ['Ko‘rsatishlar', 'Kartochka ochildi', 'Savatga qo‘shildi', 'Buyurtmalar'],
    intro: 'Tanlangan do‘kon va davr uchun Uzum Analitikadagi uchta sonni kiriting. Buyurtmalar SavdoIQ’dan olinadi. Sonlar faqat shu brauzerda saqlanadi.',
    hint: 'Foiz oldingi bosqichga nisbatan. Bir xaridor bir necha amal bajarishi mumkin. 100% dan oshsa, davr va o‘lchov birligini tekshiring.',
    saved: 'Saqlandi', save: 'Saqlash', reset: 'Tozalash', error: 'Brauzerda saqlab bo‘lmadi.',
  },
  ru: {
    title: 'От показов до заказа', fields: ['Показы', 'Открытия', 'В корзину', 'Заказы'],
    intro: 'Введите три значения из аналитики Uzum по выбранному магазину и периоду. Заказы берём из SavdoIQ. Данные сохраняются только в этом браузере.',
    hint: 'Проценты от предыдущего этапа. Покупатель может выполнить несколько действий. Если значение выше 100%, проверьте период и единицы.',
    saved: 'Сохранено', save: 'Сохранить', reset: 'Очистить', error: 'Не удалось сохранить в браузере.',
  },
  en: {
    title: 'From impressions to orders', fields: ['Impressions', 'Product opens', 'Added to cart', 'Orders'],
    intro: 'Enter three Uzum Analytics counts for the selected store and period. Orders come from SavdoIQ. Values are saved only in this browser.',
    hint: 'Percentages use the previous step. One buyer may take several actions. Check dates and units if a value exceeds 100%.',
    saved: 'Saved', save: 'Save', reset: 'Clear', error: 'Unable to save in this browser.',
  },
};

function values(key: string): string[] {
  try {
    const counts: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Array.isArray(counts) && counts.length === 3 && counts.every(v => typeof v === 'string' && /^\d{1,12}$/.test(v))) return counts;
  } catch { /* private mode */ }
  return ['', '', ''];
}

export function Traffic({ storageKey, data }: { storageKey: string; data: FunnelResponse }) {
  const t = labels[useLang()];
  const f = useFormat();
  const [counts, setCounts] = useState(() => values(storageKey));
  const [status, setStatus] = useState<'saved' | 'error'>();
  function save(clear: boolean) {
    try {
      if (clear) {
        setCounts(['', '', '']);
        localStorage.removeItem(storageKey);
        setStatus(undefined);
      } else {
        localStorage.setItem(storageKey, JSON.stringify(counts));
        setStatus('saved');
      }
    } catch { setStatus('error'); }
  }
  return <details className="card group mb-5">
    <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-display font-semibold text-ink">
      <Filter className="h-5 w-5 text-brand-ink" />{t.title}<ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" />
    </summary>
    <div className="space-y-3 px-4 pb-4 text-sm text-ink">
      <p className="text-xs leading-relaxed text-muted">{t.intro}</p>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[...counts, String(data.totals.orders)].map((value, i) => {
          const base = Number(counts[i - 1]);
          const rate = base > 0 && value !== '' ? pct(Number(value), base) : null;
          return <label key={i} className="min-w-0 rounded-xl bg-surface-2 p-3">
            <span className="block text-xs font-medium">{t.fields[i]}</span>
            {i === 3 ? <b className="tnum my-1 block py-2 text-base">{f.num(Number(value))}</b> :
              <input className="tnum my-1 w-full rounded-lg border border-line bg-surface px-2 py-2 text-base" placeholder="—"
                inputMode="numeric" aria-label={t.fields[i]} value={value ? f.num(Number(value)) : ''}
                onChange={e => { setStatus(undefined); setCounts(counts.map((n, k) => i === k ? e.target.value.replace(/\D/g, '').slice(0, 12) : n)); }} />}
            {rate !== null && <span className={rate > 100 ? 'text-warn-ink' : 'text-brand-ink'}>{f.pct(rate, 2)}</span>}
          </label>;
        })}
      </div>
      <p className="text-xs leading-relaxed text-muted">{t.hint}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={counts.includes('')} className="btn-primary rounded-lg px-3 py-2 text-xs" onClick={() => save(false)}>{t.save}</button>
        <button className="focusable px-2 py-1 text-xs text-muted" onClick={() => save(true)}>{t.reset}</button>
        {status && <span role="status" className="text-xs">{t[status]}</span>}
      </div>
    </div>
  </details>;
}
