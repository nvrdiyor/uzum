import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { pct, presetPeriod, type BatchListResponse, type BatchProfitListResponse, type BudgetCandidate, type DashboardResponse, type ProductProfitResponse } from '@savdoiq/shared';
import { useCanFetch } from '@/lib/view';
import { api } from '@/lib/api';
import { useFeature, useSession } from '@/store/session';
import { usePeriodQuery } from '@/store/ui';
import { useFormat, useLang } from '@/i18n';
import { allocateBudget } from '@/lib/planning';
import { clean, explicitTopic, questionBudget, questionPeriod, questionTopic, type Topic } from '@/lib/shop-questions';
import { ArrowRight, Bot, Send } from '@/components/icons';

const words = {
  uz: {
    warming: 'Qwen yuklanmoqda. Tayyor savollar ishlaydi.', fallback: 'Javob SavdoIQ qoidalari asosida tayyorlanadi.',
    ai: 'SavdoIQ AI · mahalliy', local: 'Hisobot', thinking: 'Savol tahlil qilinmoqda…',
    info: 'Erkin savolni serverimizdagi Qwen tahlil qiladi. Raqamlar SavdoIQ hisobotlaridan olinadi. Maxfiy kalit yoki mijoz ma’lumotlarini yozmang.',
    batch: 'Qaysi partiyam hali o‘zini oqlamadi?', outstanding: 'Sarmoya qoplanishiga qolgan summa · barcha do‘konlar', paid: 'Barcha bog‘langan partiyalarda sarmoya qoplangan.',
    unmatched: 'Bog‘lanmagan partiyalarni tekshiring.', report: 'Hisobotni ochish', choose: 'Bir nechta mahsulot mos keldi. To‘liq SKU kodini kiriting.',
    stop: 'Reklama xarajati foydani tugatgan. Stavkani tekshiring.', revise: 'Reklamasiz ham zarar bor. Narx va tannarxni tekshiring.',
    limit: 'Reklama uchun zararsizlik chegarasi', noAttribution: 'Reklamadan kelgan savdo alohida ko‘rsatilmagan. ROAS hisoblanmadi.',
    ask: 'Savol yozing', send: 'Yuborish',
    hint: 'Savolingiz brauzerda tahlil qilinadi. Javoblar tanlangan davr hisobotidan. Budjet va qoldiq uchun joriy ma’lumot ishlatiladi.',
    examples: ['Bugungi hisobot', 'Nega foyda kamaydi?', 'Reklama xarajati', 'Qaysi mahsulot zarar keltiryapti?', 'Eng foydali mahsulot', 'Qoldiq', '10 mln budjet'],
    profit: 'Sof foyda', sales: 'Tushum', margin: 'Marja', orders: 'Buyurtma', ads: 'Reklama', loss: 'Zarardagi mahsulotlar',
    best: 'Eng foydali mahsulotlar', stock: 'Tushumi yuqori tovarlarning qoldig‘i', days: 'kun', units: 'dona',
    budget: 'Budjetni so‘mda yozing. Masalan, 10 mln budjet.', spent: 'Xarid rejasi', left: 'Qoldiq',
    empty: 'Mos natija topilmadi.', denied: 'Bu hisobot uchun ruxsat yo‘q.', error: 'Hisobotni olib bo‘lmadi. Qayta urinib ko‘ring.',
    help: 'Savolni tushunmadim. Yuqoridagi savollardan birini tanlang.', before: 'Oldingi davr foydasi', cost: 'Tannarxsiz mahsulotlar reytingga kirmadi.',
  },
  ru: {
    warming: 'Qwen загружается. Примеры вопросов уже доступны.', fallback: 'Ответы формируются по правилам SavdoIQ.',
    ai: 'SavdoIQ AI · локально', local: 'Отчёт', thinking: 'Анализируем вопрос…',
    info: 'Вопрос обрабатывает Qwen на нашем сервере. Цифры берутся из отчётов SavdoIQ. Не вводите ключи и данные клиентов.',
    batch: 'Какие партии ещё не окупились?', outstanding: 'Осталось до окупаемости · все магазины', paid: 'Все привязанные партии окупились.',
    unmatched: 'Проверьте непривязанные партии.', report: 'Открыть отчёт', choose: 'Найдено несколько товаров. Уточните полный SKU.',
    stop: 'Реклама поглотила прибыль. Проверьте ставку.', revise: 'Убыток и без рекламы. Проверьте цену и себестоимость.',
    limit: 'Порог безубыточности рекламы', noAttribution: 'Нет данных о продажах из рекламы. ROAS не рассчитан.',
    ask: 'Задайте вопрос', send: 'Отправить',
    hint: 'Вопрос анализируется в браузере. Ответы за выбранный период. Бюджет и остатки по текущим данным.',
    examples: ['Сегодня', 'Почему упала прибыль?', 'Реклама', 'Убыточные товары', 'Лучшие товары', 'Остатки', 'Бюджет 10 млн'],
    profit: 'Чистая прибыль', sales: 'Выручка', margin: 'Маржа', orders: 'Заказы', ads: 'Реклама', loss: 'Убыточные товары',
    best: 'Прибыльные товары', stock: 'Остатки лидеров по выручке', days: 'дн.', units: 'шт.',
    budget: 'Укажите бюджет в сумах, например «Бюджет 10 млн».', spent: 'Закупка', left: 'Остаток',
    empty: 'Нет подходящих данных.', denied: 'Нет доступа к отчёту.', error: 'Не удалось загрузить отчёт. Повторите попытку.',
    help: 'Вопрос не распознан. Выберите один из примеров.', before: 'Прибыль прошлого периода', cost: 'Товары без себестоимости исключены.',
  },
  en: {
    warming: 'Qwen is loading. Suggested questions already work.', fallback: 'Using the built-in SavdoIQ rules.',
    ai: 'SavdoIQ AI · local', local: 'Report', thinking: 'Analyzing your question…',
    info: 'Qwen processes questions on our server. Figures come from SavdoIQ reports. Do not enter keys or customer details.',
    batch: 'Which batches have not paid back yet?', outstanding: 'Remaining to pay back · all stores', paid: 'All linked batches have paid back.',
    unmatched: 'Check unlinked batches.', report: 'Open report', choose: 'Several products match. Enter the full SKU.',
    stop: 'Ads erased the profit. Review the ad rate.', revise: 'Loss even before ads. Check the price and unit cost.',
    limit: 'Break-even ad rate', noAttribution: 'No ad-attributed sales available. ROAS was not calculated.',
    ask: 'Ask a question', send: 'Send',
    hint: 'Questions are analyzed in this browser. Answers use the selected report period. Budget and stock use current data.',
    examples: ['Today', 'Why did profit fall?', 'Ad spend', 'Losing products', 'Best sellers', 'Stock', 'Budget 10 million'],
    profit: 'Net profit', sales: 'Revenue', margin: 'Margin', orders: 'Orders', ads: 'Ad spend', loss: 'Loss-making products',
    best: 'Highest product profit', stock: 'Stock for revenue leaders', days: 'days', units: 'units',
    budget: 'Include a budget in UZS, for example “Budget 10 million”.', spent: 'Planned spend', left: 'Remaining',
    empty: 'No matching data.', denied: 'Report unavailable for your access level.', error: 'Could not load report. Try again.',
    help: 'I didn’t recognize that question. Try one of the examples.', before: 'Previous profit', cost: 'Products without costs are excluded.',
  },
};

type Entry = { question: string; answer: string; topic: Topic | null; model: boolean; link?: string };

export default function ShopAssistant({ data }: { data: DashboardResponse }) {
  const lang = useLang();
  const t = words[lang];
  const f = useFormat();
  const q = usePeriodQuery();
  const client = useQueryClient();
  const account = useSession(s => [s.me?.user.id, s.me?.company?.id].join(':'));
  const canBudget = useCanFetch('/planner/budget');
  const canProducts = useCanFetch('/products/profit');
  const planner = useFeature('planner');
  const products = useFeature('unit_economics');
  const pilot = useSession(s => s.me?.localAssistant ?? false);
  const batches = useFeature('cost_price');
  const canBatches = useCanFetch('/batches/profit') && batches === 'full';
  const [history, setHistory] = useState<Entry[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'fallback' | 'idle'>('loading');
  useEffect(() => {
    if (!pilot || state !== 'loading') return;
    let active = true;
    void api.post<{ ready: boolean }>('/analytics/assistant', { warm: true })
      .then(result => { if (active) setState(result?.ready ? 'ready' : 'fallback'); })
      .catch(() => { if (active) setState('fallback'); });
    return () => { active = false; };
  }, [pilot, account, state]);
  useEffect(() => {
    if (!pilot || state === 'loading' || state === 'idle') return;
    const timer = window.setTimeout(() => setState('idle'), state === 'ready' ? 65000 : 15000);
    return () => window.clearTimeout(timer);
  }, [state, pilot]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  async function answer(question: string, topic: Topic | null) {
    if (!topic && /^(salom|hello|hi|привет)$/.test(clean(question))) return t.help;
    const requested = questionPeriod(question) ?? (topic === 'daily' ? 'today' : null);
    const period = requested ? { ...q, ...presetPeriod(requested) } : q;
    if (topic === 'batch') {
      if (!canBatches) return t.denied;
      const [results, catalog] = await Promise.all([
        api.get<BatchProfitListResponse>('/batches/profit'), api.get<BatchListResponse>('/batches'),
      ]);
      const labels = new Map(catalog.items.map(b => [b.id, b.name]));
      const owing = results.items.filter(b => b.state !== 'unlinked' && b.toPayback > 0)
        .sort((a, b) => b.toPayback - a.toPayback);
      if (!results.items.length) return t.empty;
      const unmatched = results.items.some(b => b.state === 'unlinked');
      return [t.outstanding, ...owing.slice(0, 8).map(b => (labels.get(b.batchId) ?? '—') + ' · ' + f.money(b.toPayback)),
        ...(!owing.length && !unmatched ? [t.paid] : []), ...(unmatched ? [t.unmatched] : [])].join('\n');
    }
    if (topic === 'budget') {
      const budget = questionBudget(question);
      if (!budget) return t.budget;
      if (planner !== 'full' || !canBudget) return t.denied;
      const info = await client.fetchQuery({
        queryKey: ['planner', 'budget', account, q.storeId],
        queryFn: () => api.get<{ rows: BudgetCandidate[] }>('/planner/budget', { storeId: q.storeId }),
      });
      const result = allocateBudget(budget, info.rows);
      if (!result.rows.length) return t.empty;
      return [t.spent + ' · ' + f.money(result.spent), ...result.rows.slice(0, 8).map(r =>
        r.sku + ' · ' + r.qty + ' ' + t.units + ' · ' + f.money(r.cost)),
        ...(result.rows.length > 8 ? ['+ ' + (result.rows.length - 8) + ' SKU'] : []),
        t.left + ' · ' + f.money(result.left)].join('\n');
    }
    if (topic === 'stock') {
      const rows = data.topProducts.filter(p => p.stock !== undefined).sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity));
      return rows.length ? [t.stock, ...rows.slice(0, 5).map(r => r.sku + ' · ' + r.stock + ' ' + t.units +
        (r.daysLeft != null ? ' · ' + r.daysLeft + ' ' + t.days : ''))].join('\n') : t.empty;
    }
    const d = period === q ? data : await client.fetchQuery({
      queryKey: ['dashboard', period, account], queryFn: () => api.get<DashboardResponse>('/analytics/dashboard', period),
    });
    const scope = f.date(d.period.from) + (d.period.to === d.period.from ? '' : ' — ' + f.date(d.period.to));
    const summary = [scope, t.sales + ' · ' + f.money(d.revenue.value), t.orders + ' · ' + f.num(d.ordersCount.value),
      t.profit + ' · ' + f.money(d.netProfit.value), t.margin + ' · ' + f.pct(d.margin.value, 2)];
    const dashboardTopic = topic === 'profit' || topic === 'sales' || topic === 'daily';
    if (dashboardTopic) {
      const insight = d.insights.find(i => i.id === 'profit_drop');
      if (d.netProfit.previous != null) summary.push(t.before + ' · ' + f.money(d.netProfit.previous));
      if (insight && lang === 'uz') summary.push(insight.body);
      const standard = t.examples.includes(question) || /^(foyda|marja|sotuv|tushum|profit|sales|прибыль|выручка)$/.test(clean(question));
      if (standard || topic === 'daily' || products !== 'full' || !canProducts) return summary.join('\n');
    }
    const ads = [scope, t.ads + ' · ' + f.money(d.expenses.marketing) +
      (d.revenue.value > 0 ? ' · ' + f.pct(pct(d.expenses.marketing, d.revenue.value), 2) : '')];
    if (products !== 'full' || !canProducts) return topic === 'ads' ? ads.join('\n') : t.denied;
    const report = await client.fetchQuery({
      queryKey: ['assistant-products', account, period], queryFn: () => api.get<ProductProfitResponse>('/products/profit', period),
    });
    const needle = clean(question);
    const named = report.rows.filter(row => [row.title, ...row.variants.map(v => v.sku)]
      .some(v => clean(v).length >= 3 && (' ' + needle + ' ').includes(' ' + clean(v) + ' ')));
    if (named.length > 1) return t.choose;
    if (!named.length && dashboardTopic) return summary.join('\n');
    if (!topic && !named.length) return t.help;
    if (named.length && topic === 'sales') return [scope, t.sales, ...named.slice(0, 5).map(r =>
      r.title + ' · ' + f.money(r.revenue) + ' · ' + r.units + ' ' + t.units)].join('\n');
    const rows = (named.length ? named : report.rows).filter(r => topic === 'ads' ? r.ads > 0 :
      !r.flags.includes('noCost') && ((named.length && topic !== 'loss') || (topic === 'loss' ? r.netProfit < 0 : r.netProfit > 0)))
      .sort((a, b) => topic === 'ads' ? b.ads - a.ads : topic === 'loss' ? a.netProfit - b.netProfit : b.netProfit - a.netProfit);
    const head = topic === 'ads' ? ads : [scope, named.length ? t.profit : topic === 'loss' ? t.loss : t.best];
    const lines = rows.slice(0, 5).map(r => r.title + ' · ' + f.money(topic === 'ads' ? r.ads : r.netProfit) +
      (r.revenue ? ' · ' + f.pct(topic === 'ads' ? pct(r.ads, r.revenue) : r.margin, 2) : ''));
    if (topic === 'ads') lines.push(t.noAttribution);
    const issue = rows.find(r => !r.flags.includes('noCost') && r.netProfit < 0);
    if (issue) {
      const before = issue.netProfit + issue.ads;
      lines.push(issue.title + ' · ' + (before > 0 ? t.stop : t.revise));
      if (before > 0 && issue.revenue > 0) lines.push(t.limit + ' · ' + f.pct(pct(before, issue.revenue), 2));
    }
    if (!rows.length && (topic !== 'ads' || named.length)) lines.push(t.empty);
    if (topic !== 'ads' && report.rows.some(r => r.flags.includes('noCost'))) lines.push(t.cost);
    return [...head, ...lines].join('\n');
  }

  async function ask(value: string) {
    const question = value.trim();
    if (!question || busy) return;
    setBusy(true);
    setInput('');
    const previous = history[0]?.topic;
    const followUp = previous && questionPeriod(question) && clean(question).split(' ').length <= 3
      && !explicitTopic(question) && ['profit', 'daily', 'sales', 'loss', 'ads', 'best'].includes(previous);
    const direct = (followUp ? previous : null) ?? explicitTopic(question);
    const guess = questionTopic(question);
    const response = pilot && !direct && !t.examples.includes(question) && question.length > 2
      && !/^(salom|hello|hi|привет)$/.test(clean(question))
      ? await api.post<{ topic: Topic | 'unknown' | null }>('/analytics/assistant', { question, previous: /^(yana|unda|boshqa|а |and |what about)/i.test(question) ? previous ?? undefined : undefined })
        .catch(() => null) : null;
    const result = response?.topic;
    if (result) setState('ready');
    else if (response?.topic === null && state === 'ready') setState('fallback');
    const model = !!result && result !== 'unknown';
    const topic = direct ?? (result && result !== 'unknown' ? result : guess);
    // Do not start a report request for an old company after the model responds.
    const current = useSession.getState().me;
    if (account !== [current?.user.id, current?.company?.id].join(':')) { setBusy(false); return; }
    const message = await answer(question, topic).catch(() => t.error);
    const link = [t.denied, t.error, t.help].includes(message) ? undefined :
      topic === 'batch' ? '/batch-profit' : topic === 'budget' ? '/planner' :
      topic === 'stock' ? '/stocks' : topic && ['best', 'ads', 'loss'].includes(topic) && canProducts ? '/product-profit' : undefined;
    setHistory(h => [{ question, answer: message, topic, model, link }, ...h].slice(0, 6));
    setBusy(false);
  }

  return (
      <div className="space-y-3 px-4 pb-4 text-sm text-ink">
        {pilot && <div className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-2.5 py-1 text-xs font-semibold text-brand-ink">
          <Bot className="h-4 w-4" />{t.ai}</div>}
        {pilot && state !== 'ready' && state !== 'idle' && <p role="status" className="text-xs text-muted">
          {state === 'loading' ? t.warming : t.fallback}
        </p>}
        <p className="text-xs leading-relaxed text-muted">{pilot ? t.info : t.hint}</p>
        <div className="flex flex-wrap gap-1.5">{[...t.examples, ...(canBatches ? [t.batch] : [])].map(ex =>
          <button key={ex} className="rounded-full border border-line px-3 py-1.5 text-xs hover:bg-surface-2" disabled={busy} onClick={() => void ask(ex)}>{ex}</button>)}</div>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void ask(input); }}>
          <input className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 text-base" value={input}
            maxLength={200} onFocus={() => { if (pilot && state === 'idle') setState('loading'); }} onChange={e => setInput(e.target.value)} aria-label={t.ask} placeholder={t.ask} />
          <button className="btn-primary rounded-lg px-3" disabled={busy || !input.trim()} aria-label={t.send}><Send className="h-4 w-4" /></button>
        </form>
        <div aria-live="polite" className="max-h-96 space-y-3 overflow-y-auto">
          {busy && <div role="status" className="animate-pulse px-2 py-1 text-xs text-muted">{t.thinking}</div>}
          {history.map((entry, i) => <div key={i} className="space-y-2 break-words">
            <p className="text-right font-medium text-brand-ink">{entry.question}</p>
            <div className="rounded-xl bg-surface-2 p-3">
              {pilot && <span className="text-xs font-medium text-brand-ink">{entry.model ? 'Qwen3 · ' : ''}{t.local}</span>}
              <p className="tnum whitespace-pre-line leading-relaxed">{entry.answer}</p>
              {entry.link && <Link to={entry.link} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-ink">{t.report}<ArrowRight className="h-3 w-3"/></Link>}
            </div>
          </div>)}
        </div>
      </div>
  );
}
