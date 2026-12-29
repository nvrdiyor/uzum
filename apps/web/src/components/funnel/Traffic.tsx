import { useState } from 'react';
import { pct, type FunnelResponse } from '@savdoiq/shared';
import { useSeesMoney } from '@/lib/view';
import { adReturn, readTraffic, trafficColumns } from '@/lib/traffic-import';
import { useFormat, useLang } from '@/i18n';
import { ChevronDown, Filter } from '@/components/icons';

const labels = {
  uz: {
    template: 'CSV shablon', upload: 'CSV yoki TSV yuklash', bad: 'Shablon bo‘yicha tanlangan do‘kon va davrga mos bitta qator kiriting.',
    spend: 'Reklama xarajati (so‘m)', attributed: 'Reklama orqali tushum (so‘m)',
    roas: 'Faqat bir kampaniya va davrga tegishli summalarni kiriting. ROAS reklama tushumining xarajatga nisbatidir. Bu hisob sof foydani o‘zgartirmaydi.',
    title: 'Ko‘rsatishdan buyurtmagacha', fields: ['Ko‘rsatishlar', 'Kartochka ochildi', 'Savatga qo‘shildi', 'Buyurtmalar'],
    intro: 'Tanlangan do‘kon va davr uchun Uzum Analitikadagi uchta sonni kiriting. Buyurtmalar SavdoIQ’dan olinadi. Sonlar faqat shu brauzerda saqlanadi.',
    hint: 'Foiz oldingi bosqichga nisbatan. Bir xaridor bir necha amal bajarishi mumkin. 100% dan oshsa, davr va o‘lchov birligini tekshiring.',
    saved: 'Saqlandi', save: 'Saqlash', reset: 'Tozalash', error: 'Brauzerda saqlab bo‘lmadi.',
  },
  ru: {
    template: 'Шаблон CSV', upload: 'Загрузить CSV или TSV', bad: 'Нужна одна строка по шаблону для выбранного магазина и периода.',
    spend: 'Расход на рекламу (сум)', attributed: 'Выручка от рекламы (сум)',
    roas: 'Укажите суммы одной кампании за один период. ROAS равен выручке от рекламы, делённой на расход. Чистая прибыль не изменится.',
    title: 'От показов до заказа', fields: ['Показы', 'Открытия', 'В корзину', 'Заказы'],
    intro: 'Введите три значения из аналитики Uzum по выбранному магазину и периоду. Заказы берём из SavdoIQ. Данные сохраняются только в этом браузере.',
    hint: 'Проценты от предыдущего этапа. Покупатель может выполнить несколько действий. Если значение выше 100%, проверьте период и единицы.',
    saved: 'Сохранено', save: 'Сохранить', reset: 'Очистить', error: 'Не удалось сохранить в браузере.',
  },
  en: {
    template: 'CSV template', upload: 'Import CSV or TSV', bad: 'Use the template with one matching row for this store and period.',
    spend: 'Ad spend (UZS)', attributed: 'Ad-attributed revenue (UZS)',
    roas: 'Enter figures for the same campaign and period. ROAS is attributed revenue divided by ad spend. This does not change profit.',
    title: 'From impressions to orders', fields: ['Impressions', 'Product opens', 'Added to cart', 'Orders'],
    intro: 'Enter three Uzum Analytics counts for the selected store and period. Orders come from SavdoIQ. Values are saved only in this browser.',
    hint: 'Percentages use the previous step. One buyer may take several actions. Check dates and units if a value exceeds 100%.',
    saved: 'Saved', save: 'Save', reset: 'Clear', error: 'Unable to save in this browser.',
  },
};

function values(key: string): string[] {
  try {
    const counts: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Array.isArray(counts) && [3, 5].includes(counts.length) && counts.every((v,i) => typeof v === 'string' && ((v === '') || /^\d{1,12}$/.test(v)))) return counts;
  } catch { /* private mode */ }
  return ['', '', ''];
}

export function Traffic({ storageKey, data, shop }: { storageKey: string; data: FunnelResponse; shop: string }) {
  const t = labels[useLang()];
  const f = useFormat();
  const money = useSeesMoney();
  const [counts, setCounts] = useState(() => values(storageKey).slice(0, 3));
  const [ads, setAds] = useState(() => [...values(storageKey).slice(3), '', ''].slice(0, 2));
  const roas = adReturn(ads[0]!, ads[1]!);
  const template = trafficColumns + '\n' + [data.period.from, data.period.to, shop, '', '', '', '', ''].join(',') + '\n';
  async function upload(file: File) {
    try {
      if (file.size > 250000) throw Error();
      const fields = readTraffic(await file.text(), data.period, shop);
      setCounts(fields.slice(0, 3));
      if (money) setAds(fields.slice(3));
      setStatus(undefined);
    } catch { setStatus('bad'); }
  }
  const [status, setStatus] = useState<'saved' | 'error' | 'bad'>();
  function save(clear: boolean) {
    try {
      if (clear) {
        setCounts(['', '', '']);
        setAds(['', '']);
        localStorage.removeItem(storageKey);
        setStatus(undefined);
      } else {
        localStorage.setItem(storageKey, JSON.stringify(money ? [...counts, ...ads] : counts));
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
      <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-brand-ink">
        <a download="savdoiq-funnel.csv" href={'data:text/csv;charset=utf-8,' + encodeURIComponent(template)}>{t.template}</a>
        <label className="cursor-pointer rounded-lg border border-line px-3 py-2 focus-within:ring-2">{t.upload}
          <input className="sr-only" type="file" accept=".csv,.tsv" onChange={e => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = '';
          }} />
        </label>
      </div>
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
      {money && <details className="rounded-xl border border-line p-3">
        <summary className="cursor-pointer font-semibold">ROAS · {roas === null ? '—' : f.num(roas, 2) + '×'}</summary>
        <p className="my-2 text-xs text-muted">{t.roas}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {[t.spend, t.attributed].map((label, i) => <label key={label} className="min-w-0 text-xs">{label}
            <input inputMode="numeric" className="mt-1 w-full rounded-lg border border-line bg-bg px-2 py-2 text-base"
              value={ads[i] ? f.num(Number(ads[i])) : ''} onChange={event => {
                setStatus(undefined);
                setAds(ads.map((n, k) => i === k ? event.target.value.replace(/\D/g, '').slice(0, 12) : n));
              }} />
          </label>)}
        </div>
      </details>}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={counts.includes('') && !(money && counts.every(n => !n) && roas !== null)} className="btn-primary rounded-lg px-3 py-2 text-xs" onClick={() => save(false)}>{t.save}</button>
        <button className="focusable px-2 py-1 text-xs text-muted" onClick={() => save(true)}>{t.reset}</button>
        {status && <span role="status" className="text-xs">{t[status]}</span>}
      </div>
    </div>
  </details>;
}
