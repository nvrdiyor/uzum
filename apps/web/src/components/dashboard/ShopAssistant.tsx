import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { addDays, pct, toBusinessDate, type BudgetCandidate, type DashboardResponse, type ProductProfitResponse } from '@savdoiq/shared';
import { useCanFetch } from '@/lib/view';
import { api } from '@/lib/api';
import { useFeature } from '@/store/session';
import { usePeriodQuery } from '@/store/ui';
import { useFormat, useLang } from '@/i18n';
import { allocateBudget } from '@/lib/planning';
import { clean, questionBudget, questionTopic } from '@/lib/shop-questions';
import { Bot, ChevronDown, Send } from '@/components/icons';

const words = {
  uz: {
    title: 'Savdo yordamchisi', ask: 'Savol yozing', send: 'Yuborish',
    hint: 'Savolingiz brauzerda tahlil qilinadi. Javoblar tanlangan davr hisobotidan. Budjet va qoldiq uchun joriy ma’lumot ishlatiladi.',
    examples: ['Bugungi hisobot', 'Nega foyda kamaydi?', 'Reklama xarajati', 'Qaysi mahsulot zarar keltiryapti?', 'Eng foydali mahsulot', 'Qoldiq', '10 mln budjet'],
    profit: 'Sof foyda', sales: 'Tushum', margin: 'Marja', orders: 'Buyurtma', ads: 'Reklama', loss: 'Zarardagi mahsulotlar',
    best: 'Eng foydali mahsulotlar', stock: 'Tushumi yuqori tovarlarning qoldig‘i', days: 'kun', units: 'dona',
    budget: 'Budjetni so‘mda yozing. Masalan, 10 mln budjet.', spent: 'Xarid rejasi', left: 'Qoldiq',
    empty: 'Mos natija topilmadi.', denied: 'Bu hisobot uchun ruxsat yo‘q.', error: 'Hisobotni olib bo‘lmadi. Qayta urinib ko‘ring.',
    help: 'Savolni tushunmadim. Yuqoridagi savollardan birini tanlang.', before: 'Oldingi davr foydasi', cost: 'Tannarxsiz mahsulotlar reytingga kirmadi.',
  },
  ru: {
    title: 'Помощник по продажам', ask: 'Задайте вопрос', send: 'Отправить',
    hint: 'Вопрос анализируется в браузере. Ответы за выбранный период. Бюджет и остатки по текущим данным.',
    examples: ['Сегодня', 'Почему упала прибыль?', 'Реклама', 'Убыточные товары', 'Лучшие товары', 'Остатки', 'Бюджет 10 млн'],
    profit: 'Чистая прибыль', sales: 'Выручка', margin: 'Маржа', orders: 'Заказы', ads: 'Реклама', loss: 'Убыточные товары',
    best: 'Прибыльные товары', stock: 'Остатки лидеров по выручке', days: 'дн.', units: 'шт.',
    budget: 'Укажите бюджет в сумах, например «Бюджет 10 млн».', spent: 'Закупка', left: 'Остаток',
    empty: 'Нет подходящих данных.', denied: 'Нет доступа к отчёту.', error: 'Не удалось загрузить отчёт. Повторите попытку.',
    help: 'Вопрос не распознан. Выберите один из примеров.', before: 'Прибыль прошлого периода', cost: 'Товары без себестоимости исключены.',
  },
  en: {
    title: 'Sales assistant', ask: 'Ask a question', send: 'Send',
    hint: 'Questions are analyzed in this browser. Answers use the selected report period. Budget and stock use current data.',
    examples: ['Today', 'Why did profit fall?', 'Ad spend', 'Losing products', 'Best sellers', 'Stock', 'Budget 10 million'],
    profit: 'Net profit', sales: 'Revenue', margin: 'Margin', orders: 'Orders', ads: 'Ad spend', loss: 'Loss-making products',
    best: 'Highest product profit', stock: 'Stock for revenue leaders', days: 'days', units: 'units',
    budget: 'Include a budget in UZS, for example “Budget 10 million”.', spent: 'Planned spend', left: 'Remaining',
    empty: 'No matching data.', denied: 'Report unavailable for your access level.', error: 'Could not load report. Try again.',
    help: 'I didn’t recognize that question. Try one of the examples.', before: 'Previous profit', cost: 'Products without costs are excluded.',
  },
};

export function ShopAssistant({ data }: { data: DashboardResponse }) {
  const lang = useLang();
  const t = words[lang];
  const f = useFormat();
  const q = usePeriodQuery();
  const client = useQueryClient();
  const canBudget = useCanFetch('/planner/budget');
  const canProducts = useCanFetch('/products/profit');
  const planner = useFeature('planner');
  const products = useFeature('unit_economics');
  const [history, setHistory] = useState<{ question: string; answer: string }[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  async function answer(question: string) {
    const topic = questionTopic(question);
    if (!topic && /^(salom|hello|hi|привет)$/.test(clean(question))) return t.help;
    const dayQuestion = /\b(bugun\w*|kecha|today|yesterday)\b|сегодня|вчера/i.test(question);
    const day = toBusinessDate(addDays(new Date(), /kecha|yesterday|вчера/i.test(question) ? -1 : 0));
    const period = dayQuestion || topic === 'daily' ? { ...q, from: day, to: day } : q;
    if (topic === 'budget') {
      const budget = questionBudget(question);
      if (!budget) return t.budget;
      if (planner !== 'full' || !canBudget) return t.denied;
      const info = await client.fetchQuery({
        queryKey: ['planner', 'budget', 'assistant', q.storeId],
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
      queryKey: ['dashboard', period], queryFn: () => api.get<DashboardResponse>('/analytics/dashboard', period),
    });
    const scope = f.date(d.period.from) + (d.period.to === d.period.from ? '' : ' — ' + f.date(d.period.to));
    const summary = [scope, t.sales + ' · ' + f.money(d.revenue.value), t.orders + ' · ' + f.num(d.ordersCount.value),
      t.profit + ' · ' + f.money(d.netProfit.value), t.margin + ' · ' + f.pct(d.margin.value, 2)];
    const dashboardTopic = topic === 'profit' || topic === 'sales' || topic === 'daily';
    if (dashboardTopic) {
      const insight = d.insights.find(i => i.id === 'profit_drop');
      if (d.netProfit.previous != null) summary.push(t.before + ' · ' + f.money(d.netProfit.previous));
      if (insight && lang === 'uz') summary.push(insight.body);
      if (topic === 'daily' || products !== 'full' || !canProducts) return summary.join('\n');
    }
    const ads = [scope, t.ads + ' · ' + f.money(d.expenses.marketing) +
      (d.revenue.value > 0 ? ' · ' + f.pct(pct(d.expenses.marketing, d.revenue.value), 2) : '')];
    if (products !== 'full' || !canProducts) return topic === 'ads' ? ads.join('\n') : t.denied;
    const report = await client.fetchQuery({
      queryKey: ['assistant-products', period], queryFn: () => api.get<ProductProfitResponse>('/products/profit', period),
    });
    const needle = clean(question);
    const named = report.rows.filter(row => [row.title, ...row.variants.map(v => v.sku)]
      .some(v => clean(v).length >= 3 && (' ' + needle + ' ').includes(' ' + clean(v) + ' ')));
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
    if (!lines.length && (topic !== 'ads' || named.length)) lines.push(t.empty);
    if (topic !== 'ads' && report.rows.some(r => r.flags.includes('noCost'))) lines.push(t.cost);
    return [...head, ...lines].join('\n');
  }

  async function ask(value: string) {
    const question = value.trim();
    if (!question || busy) return;
    setBusy(true);
    setInput('');
    const response = await answer(question).catch(() => t.error);
    setHistory(h => [{ question, answer: response }, ...h].slice(0, 6));
    setBusy(false);
  }

  return (
    <details className="card group">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-display font-semibold text-ink">
        <Bot className="h-5 w-5 text-brand-ink" />{t.title}
        <ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" />
      </summary>
      <div className="space-y-3 px-4 pb-4 text-sm text-ink">
        <p className="text-xs leading-relaxed text-muted">{t.hint}</p>
        <div className="flex flex-wrap gap-1.5">{t.examples.map(ex =>
          <button key={ex} className="rounded-full border border-line px-3 py-1.5 text-xs hover:bg-surface-2" disabled={busy} onClick={() => void ask(ex)}>{ex}</button>)}</div>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void ask(input); }}>
          <input className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 text-base" value={input}
            maxLength={200} onChange={e => setInput(e.target.value)} aria-label={t.ask} placeholder={t.ask} />
          <button className="btn-primary rounded-lg px-3" disabled={busy || !input.trim()} aria-label={t.send}><Send className="h-4 w-4" /></button>
        </form>
        <div aria-live="polite" className="max-h-96 space-y-3 overflow-y-auto">
          {busy && <div className="h-10 animate-pulse rounded-xl bg-surface-2" />}
          {history.map((entry, i) => <div key={i} className="space-y-2 break-words">
            <p className="text-right font-medium text-brand-ink">{entry.question}</p>
            <p className="tnum whitespace-pre-line rounded-xl bg-surface-2 p-3 leading-relaxed">{entry.answer}</p>
          </div>)}
        </div>
      </div>
    </details>
  );
}
