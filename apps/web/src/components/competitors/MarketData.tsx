import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, TrendingUp } from '@/components/icons';
import { api } from '@/lib/api';
import { useSession } from '@/store/session';
import { useView } from '@/lib/view';
import { viewAllowsApi } from '@savdoiq/shared';
import { useFormat, useLang } from '@/i18n';
import { marketColumns, marketLimit, marketSummary, readMarket } from '@/lib/market-snapshots';

const template = marketColumns.join(',') + '\n';
const words = {
  uz: {
    save: 'Tarixga qo‘shish', restore: 'Saqlangan tarix', done: 'Shaxsiy tarixingizga saqlandi.',
    missing: 'Hali saqlangan narxlar yo‘q.', conflict: 'Shu sana va ID uchun boshqa qiymat bor. Tarixni ochib tekshiring.', unavailable: 'Tarixni olish yoki saqlash imkoni bo‘lmadi. Hajm chegarasi 2 MB.',
    title: 'Bozor narxlari va trendlar', open: 'CSV yoki TSV fayl', watch: 'Faylni kuzatish', stop: 'Kuzatishni to‘xtatish',
    hint: 'O‘zingiz olgan kuzatuvlarni bitta faylda saqlang. Har bir tovar ID va sana uchun bir qator. Narx so‘mda, sotuv bir xil uzunlikdagi davr uchun donada. Sotuv, kalit so‘z va o‘rin ixtiyoriy. “Tarixga qo‘shish” bosilgandagina jadval hisobingizga yuboriladi.',
    template: 'Shablonni yuklash', monitoring: 'Bu sahifa ochiq turganda tanlangan fayldagi o‘zgarishlar avtomatik o‘qiladi.',
    invalid: 'Faylni tekshiring. Ko‘pi bilan 2 MB va 15 000 qator. Xato qator', failed: 'Fayl o‘qilmadi. Uni qayta tanlang.',
    item: 'Tovar', price: 'Narx', sales: 'Sotuv', rank: 'Qidiruvdagi o‘rin', date: 'Sana', search: 'Tovar, ID yoki so‘z',
    category: 'Kategoriya bo‘yicha sotuv', note: 'Siz kiritgan kuzatuvlar. Kategoriya farqi oxirgi ikki sanada ham bo‘lgan tovarlar bo‘yicha. Tovarlar o‘zining oldingi yozuvi bilan solishtiriladi.',
    count: 'Narxi tushgan tovarlar', more: 'Yana ko‘rsatish', clear: 'Tozalash', none: 'Mos tovar yo‘q',
  },
  ru: {
    save: 'Добавить в историю', restore: 'История на сервере', done: 'Сохранено в личной истории.',
    missing: 'История пока пуста.', conflict: 'На эту дату и ID уже записано другое значение. Проверьте историю.', unavailable: 'Не удалось открыть или сохранить историю. Лимит 2 МБ.',
    title: 'Рыночные цены и тренды', open: 'Файл CSV или TSV', watch: 'Следить за файлом', stop: 'Остановить',
    hint: 'Все наблюдения в одном файле. Одна строка на дату и ID товара. Цена в сумах, продажи в штуках за равные периоды. Продажи, запрос и позиция необязательны. Данные отправляются в ваш аккаунт только по кнопке «Добавить в историю».',
    template: 'Скачать шаблон', monitoring: 'Пока страница открыта, изменения выбранного файла считываются автоматически.',
    invalid: 'Проверьте файл. До 2 МБ и 15 000 строк. Ошибка в строке', failed: 'Файл недоступен. Выберите его снова.',
    item: 'Товар', price: 'Цена', sales: 'Продажи', rank: 'Позиция в поиске', date: 'Дата', search: 'Товар, ID или запрос',
    category: 'Продажи по категориям', note: 'Только ваши наблюдения. Динамика категорий по общим товарам двух последних дат. Товары сравниваются с предыдущей записью.',
    count: 'Снизилась цена', more: 'Показать ещё', clear: 'Очистить', none: 'Нет совпадений',
  },
  en: {
    save: 'Add to history', restore: 'Saved history', done: 'Saved to your personal history.',
    missing: 'No saved prices yet.', conflict: 'Different values exist for the same date and ID. Review saved history.', unavailable: 'Could not load or save history. Limit 2 MB.',
    title: 'Market prices and trends', open: 'CSV or TSV file', watch: 'Watch file', stop: 'Stop watching',
    hint: 'Use one file for all observations, one row per date and product ID. Price in UZS, sales in units over equal periods. Sales, keyword and rank are optional. Data stays in this browser until you choose “Add to history”.',
    template: 'Download template', monitoring: 'Changes to the selected file are read automatically while this page stays open.',
    invalid: 'Check file size (2 MB) and length (15,000 rows). Invalid line', failed: 'Cannot read file. Choose the file again.',
    item: 'Product', price: 'Price', sales: 'Sales', rank: 'Search rank', date: 'Date', search: 'Product, ID or keyword',
    category: 'Sales by category', note: 'Only observations you provided. Category changes use products on both latest dates. Products compare against their previous record.',
    count: 'Price drops', more: 'Show more', clear: 'Clear', none: 'No matches',
  },
};
type Handle = { getFile(): Promise<File> };
type Picker = (opts: { multiple: false }) => Promise<Handle[]>;
const btn = 'focusable cursor-pointer rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink hover:bg-surface-2';

export function MarketData() {
  const t = words[useLang()];
  const f = useFormat();
  const view = useView();
  const role = useSession(s => s.me?.company?.role);
  const canSave = (role === 'owner' || role === 'manager') && viewAllowsApi(view, 'POST', '/competitors/history');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const [data, setData] = useState<ReturnType<typeof marketSummary>>();
  const [handle, setHandle] = useState<Handle>();
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [count, setCount] = useState(25);
  const sequence = useRef(0);
  const picker = typeof window !== 'undefined' && (window as Window & { showOpenFilePicker?: Picker }).showOpenFilePicker;

  async function history(save: boolean) {
    type History = { rows: ReturnType<typeof readMarket> };
    const current = ++sequence.current;
    setPending(true);
    setNotice('');
    setError('');
    try {
      const result = save && data
        ? await api.post<History>('/competitors/history', { rows: data.products.flatMap(p => p.history) })
        : await api.get<History>('/competitors/history');
      if (current !== sequence.current) return;
      if (!result.rows.length) { setNotice(t.missing); return; }
      setData(marketSummary(result.rows));
      setSearch('');
      if (save) setNotice(t.done);
    } catch (err) {
      if (current === sequence.current) setError((err as { status?: number }).status === 409 ? t.conflict : t.unavailable);
    } finally { setPending(false); }
  }

  async function loadFile(file: File) {
    setNotice('');
    const current = ++sequence.current;
    try {
      if (file.size > marketLimit) throw new Error('1');
      const text = await file.text();
      if (current !== sequence.current) return;
      setData(marketSummary(readMarket(text)));
      setError('');
    } catch (e) {
      if (current !== sequence.current) return;
      setData(undefined);
      setError(e instanceof Error && /^\d+$/.test(e.message) ? t.invalid + ' · ' + e.message : t.failed);
    }
  }
  useEffect(() => {
    if (!handle) return;
    let disposed = false;
    let stamp = '';
    let timeout: number;
    const update = async () => {
      try {
        const file = await handle.getFile();
        if (disposed) return;
        const next = file.lastModified + '/' + file.size;
        if (stamp !== next) { stamp = next; await loadFile(file); }
      } catch {
        if (!disposed) { setError(t.failed); setHandle(undefined); setData(undefined); }
        return;
      }
      if (!disposed) timeout = window.setTimeout(update, 15000);
    };
    void update();
    return () => { disposed = true; window.clearTimeout(timeout); };
  }, [handle, t]);

  async function watch() {
    if (!picker) return;
    try {
      const [picked] = await picker.call(window, { multiple: false });
      if (picked) { setHandle(picked); setError(''); }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(t.failed);
    }
  }
  const results = useMemo(() => data?.products.filter(({ now }) =>
    [now.id, now.product, now.keyword, now.category].some(v => v.toLowerCase().includes(search.trim().toLowerCase()))) ?? [], [data, search]);
  const delta = (n: number | null) => !n ? null :
    <span className="ml-1 whitespace-nowrap text-xs text-muted">({n > 0 ? '+' : ''}{f.num(n)})</span>;

  return <details className="card group mb-5">
    <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-display font-semibold text-ink">
      <TrendingUp className="h-5 w-5 text-brand-ink" />{t.title}<ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" />
    </summary>
    <div className="space-y-3 px-4 pb-4 text-sm text-ink">
      <p className="text-xs leading-relaxed text-muted">{t.hint}</p>
      <code className="block overflow-auto rounded-lg bg-surface-2 p-3 text-xs">{template}2026-01-01,123456,Mouse,PC,99000,15,mouse,3</code>
      <div className="flex flex-wrap items-center gap-2">
        <a className={btn} download="savdoiq-market.csv" href={'data:text/csv;charset=utf-8,' + encodeURIComponent(template)}>{t.template}</a>
        <label className={btn + ' focus-within:ring-2 focus-within:ring-brand'}>{t.open}
          <input type="file" accept=".csv,.tsv" className="sr-only" onChange={e => {
            const file = e.target.files?.[0];
            if (file) { setHandle(undefined); void loadFile(file); }
            e.target.value = '';
          }} />
        </label>
        {picker && <button className={btn} onClick={() => handle ? setHandle(undefined) : void watch()}>{handle ? t.stop : t.watch}</button>}
        {!handle && <button disabled={pending} className={btn} onClick={() => void history(false)}>{t.restore}</button>}
        {canSave && data && !handle && <button disabled={pending} className="btn-primary rounded-lg px-3 py-2 text-xs" onClick={() => void history(true)}>{t.save}</button>}
        {(data || error) && <button className={btn} onClick={() => {
          sequence.current++; setNotice(''); setHandle(undefined); setData(undefined); setSearch(''); setError('');
        }}>{t.clear}</button>}
      </div>
      {notice && <p role="status" className="text-xs text-brand-ink">{notice}</p>}
      {handle && <p className="text-xs text-brand-ink">{t.monitoring}</p>}
      {error && <p role="alert" className="text-danger-ink">{error}</p>}
      {data && <>
        <div className="rounded-xl bg-surface-2 p-3">
          <p className="font-semibold">{t.count} · {data.products.filter(p => (p.priceChange ?? 0) < 0).length}</p>
          {data.trends.length > 0 && <>
            <p className="mb-1 mt-3 text-xs text-muted">{t.category} · {data.latest}</p>
            <div className="flex flex-wrap gap-2">{data.trends.slice(0, 10).map(row =>
              <span key={row.name} className="break-all rounded-lg bg-surface px-2 py-1">{row.name} · {f.num(row.sales)}{delta(row.change)}</span>)}</div>
          </>}
        </div>
        <input type="search" placeholder={t.search} aria-label={t.search} value={search}
          className="w-full max-w-sm rounded-lg border border-line bg-bg px-3 py-2 text-base"
          onChange={e => { setSearch(e.target.value); setCount(25); }} />
        <p className="text-xs text-muted">{t.note}</p>
        {!results.length && <p>{t.none}</p>}
        {results.slice(0, count).map(({ now, history, priceChange, movement, growth }) =>
          <details key={now.id} className="rounded-lg border border-line p-3">
            <summary className="cursor-pointer break-words">
              <b>{now.product}</b> · {now.id} · {now.date}
              <div className="tnum mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                <span>{t.price} · {f.money(now.price)}{delta(priceChange)}</span>
                {now.sales !== null && <span>{t.sales} · {f.num(now.sales)}{delta(growth)}</span>}
                {now.position !== null && <span>{t.rank} · {now.keyword} #{now.position}{movement ? ' ' + (movement > 0 ? '↑' : '↓') + Math.abs(movement) : ''}</span>}
              </div>
            </summary>
            <div className="mt-3 max-h-64 overflow-auto"><table className="tnum w-full whitespace-nowrap text-left text-xs">
              <thead><tr>{[t.date, t.price, t.sales, t.rank].map(col => <th key={col} className="p-2">{col}</th>)}</tr></thead>
              <tbody>{history.map(r => <tr key={r.date} className="border-t border-line">
                <td className="p-2">{r.date}</td><td className="p-2">{f.money(r.price)}</td>
                <td className="p-2">{r.sales ?? '—'}</td><td className="p-2">{r.position ? r.keyword + ' #' + r.position : '—'}</td>
              </tr>)}</tbody>
            </table></div>
          </details>)}
        {results.length > count && <button className={btn} onClick={() => setCount(n => n + 25)}>{t.more}</button>}
      </>}
    </div>
  </details>;
}
