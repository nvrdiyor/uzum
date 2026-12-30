import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { addDays, parseISODate, toBusinessDate, toISODate, type DebtForecast, type PayoutCalendarResponse } from '@savdoiq/shared';
import { daysBetween, pct, presetPeriod, type BatchListResponse, type BatchProfitListResponse, type PurchaseReport, type DashboardResponse, type ProductProfitResponse } from '@savdoiq/shared';
import { useCanFetch, useCanOpen } from '@/lib/view';
import { api } from '@/lib/api';
import { useFeature, useSession } from '@/store/session';
import { usePeriodQuery, useUi } from '@/store/ui';
import { useFormat, useLang } from '@/i18n';
import { cashLabels } from '@/components/finance/cashLabels';
import { cashForecast } from '@/lib/planning';
import { advice, purchaseAdvice, salesLeaders } from '@/lib/purchase-advice';
import { asksForLeaders, purchaseFollowUp, purchaseMoney, clean, chatGreeting, explicitTopic, matchedProducts, needsPeriodChoice, productReference, questionBudget, questionPeriod, questionTopic, type Topic } from '@/lib/shop-questions';

import { chatCopy, streamChat } from '@/lib/assistant-chat';
import { exactCode, projectProfit, projectionCopy, scenarioCount, type Scenario } from '@/lib/profit-scenario';

const words = {
  uz: {
    pickDate: 'Davrni yuqoridagi kalendardan tanlang. Keyin savolni sanasiz yozing.',
    pickProduct: 'Mahsulot bu davr hisobotida topilmadi. To‘liq SKU kodini yoki mahsulot ID raqamini tekshiring.',
    cash: '30 kunlik pul oqimi', allShops: 'Pul oqimi uchun yuqoridan “Barcha do‘konlar”ni tanlang.',
    flow: 'Sof pul oqimi', reserve: 'Zarur boshlang‘ich mablag‘', forecast: 'Qo‘ldagi pul va yangi savdolar kiritilmagan.',
    ai: 'SavdoIQ AI · mahalliy', local: 'Hisobot', thinking: 'Savol tahlil qilinmoqda…',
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
    hello: 'Salom! Savdo, foyda, reklama va qoldiq bo‘yicha yordam beraman. Masalan, “Kecha qancha sotdim?” deb so‘rang.',
    help: 'Savolingizni aniqlashtiring. Masalan, “Shu oy foydam qancha?” deb yozing.', before: 'Oldingi davr foydasi', cost: 'Tannarxsiz mahsulotlar reytingga kirmadi.',
  },
  ru: {
    pickDate: 'Выберите период в календаре вверху и повторите вопрос без даты.',
    pickProduct: 'Товар не найден в отчёте за этот период. Проверьте полный SKU или ID товара.',
    cash: 'Денежный поток на 30 дней', allShops: 'Для прогноза выберите «Все магазины» вверху.',
    flow: 'Чистый денежный поток', reserve: 'Минимальный начальный остаток', forecast: 'Без денег на руках и будущих продаж.',
    ai: 'SavdoIQ AI · локально', local: 'Отчёт', thinking: 'Анализируем вопрос…',
    batch: 'Какие партии ещё не окупились?', outstanding: 'Осталось до окупаемости · все магазины', paid: 'Все привязанные партии окупились.',
    unmatched: 'Проверьте непривязанные партии.', report: 'Открыть отчёт', choose: 'Найдено несколько товаров. Уточните полный SKU.',
    stop: 'Реклама поглотила прибыль. Проверьте ставку.', revise: 'Убыток и без рекламы. Проверьте цену и себестоимость.',
    limit: 'Порог безубыточности рекламы', noAttribution: 'Нет данных о продажах из рекламы. ROAS не рассчитан.',
    ask: 'Задайте вопрос', send: 'Отправить',
    hint: 'Вопрос анализируется в браузере. Ответы за выбранный период. Бюджет и остатки по текущим данным.',
    examples: ['Сегодня', 'Почему упала прибыль?', 'Реклама', 'Убыточные товары', 'Самые прибыльные товары', 'Остатки', 'Бюджет 10 млн'],
    profit: 'Чистая прибыль', sales: 'Выручка', margin: 'Маржа', orders: 'Заказы', ads: 'Реклама', loss: 'Убыточные товары',
    best: 'Прибыльные товары', stock: 'Остатки лидеров по выручке', days: 'дн.', units: 'шт.',
    budget: 'Укажите бюджет в сумах, например «Бюджет 10 млн».', spent: 'Закупка', left: 'Остаток',
    empty: 'Нет подходящих данных.', denied: 'Нет доступа к отчёту.', error: 'Не удалось загрузить отчёт. Повторите попытку.',
    hello: 'Здравствуйте! Помогу с продажами, прибылью, рекламой и остатками. Спросите, например, «Сколько заказов вчера?»',
    help: 'Вопрос не распознан. Выберите один из примеров.', before: 'Прибыль прошлого периода', cost: 'Товары без себестоимости исключены.',
  },
  en: {
    pickDate: 'Select the period in the calendar above, then ask again without the date.',
    pickProduct: 'Product missing from this report period. Check the full SKU or product ID.',
    cash: '30-day cash flow', allShops: 'Select “All stores” above to view cash flow.',
    flow: 'Net cash flow', reserve: 'Minimum opening balance to prevent a shortfall', forecast: 'Excludes cash on hand and future sales.',
    ai: 'SavdoIQ AI · local', local: 'Report', thinking: 'Analyzing your question…',
    batch: 'Which batches have not paid back yet?', outstanding: 'Remaining to pay back · all stores', paid: 'All linked batches have paid back.',
    unmatched: 'Check unlinked batches.', report: 'Open report', choose: 'Several products match. Enter the full SKU.',
    stop: 'Ads erased the profit. Review the ad rate.', revise: 'Loss even before ads. Check the price and unit cost.',
    limit: 'Break-even ad rate', noAttribution: 'No ad-attributed sales available. ROAS was not calculated.',
    ask: 'Ask a question', send: 'Send',
    hint: 'Questions are analyzed in this browser. Answers use the selected report period. Budget and stock use current data.',
    examples: ['Today', 'Why did profit fall?', 'Ad spend', 'Losing products', 'Most profitable product', 'Stock', 'Budget 10 million'],
    profit: 'Net profit', sales: 'Revenue', margin: 'Margin', orders: 'Orders', ads: 'Ad spend', loss: 'Loss-making products',
    best: 'Highest product profit', stock: 'Stock for revenue leaders', days: 'days', units: 'units',
    budget: 'Include a budget in UZS, for example “Budget 10 million”.', spent: 'Planned spend', left: 'Remaining',
    empty: 'No matching data.', denied: 'Report unavailable for your access level.', error: 'Could not load report. Try again.',
    hello: 'Hello! I can help with sales, profit, advertising and stock. Try asking “How many orders yesterday?”',
    help: 'I didn’t recognize that question. Try one of the examples.', before: 'Previous profit', cost: 'Products without costs are excluded.',
  },
};

type Entry = {
  budget?: number;
  productId?: string;
  question: string;
  answer: string;
  topic: Topic | null;
  link?: string;
  range: ReturnType<typeof questionPeriod>;
  scenarioRange?: ReturnType<typeof questionPeriod>;
  scenario?: Scenario;
  context?: string;
  comment?: string;
  notice?: string;
};

export function useShopAssistant(data: DashboardResponse, historyLimit = 6) {
  const lang = useLang();
  const t = words[lang];
  const labels = advice[lang];
  const f = useFormat();
  const q = usePeriodQuery();
  const client = useQueryClient();
  const account = useSession(s => [s.me?.user.id, s.me?.company?.id].join(':'));
  const canOpen = useCanOpen();
  const canBudget = useCanFetch('/planner/budget');
  const canProducts = useCanFetch('/products/profit');
  const canSeeCash = useCanFetch('/payout/planned');
  const canReadDebts = useCanFetch('/debts/forecast');
  const debtsAccess = useFeature('debts');
  const withDebts = canReadDebts && debtsAccess === 'full';
  const planner = useFeature('planner');
  const products = useFeature('unit_economics');
  const pilot = useSession(s => s.me?.localAssistant ?? false);
  const batches = useFeature('cost_price');
  const canBatches = useCanFetch('/batches/profit') && batches === 'full';
  const [history, setHistory] = useState<Entry[]>([]);
  const chat = chatCopy[lang];
  const [state, setState] = useState<'loading' | 'fallback' | 'idle'>('idle');
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
  }, [account, pilot]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState('');
  const busy = !!pending || state === 'loading';
  const examples = t.examples.filter((_, i) =>
    (i !== 6 || (canBudget && planner === 'full')) && (![3, 4].includes(i) || (canProducts && products === 'full')));
  if (canBudget && planner === 'full') examples.unshift(labels.buy);
  if (canBatches) examples.push(t.batch);
  const canCash = canSeeCash && products === 'full';
  if (canCash && !q.storeId) examples.push(t.cash);

  async function answer(question: string, topic: Topic | null, previousProduct?: string, spendingLimit?: number) {
    if (chatGreeting(question)) return t.hello;
    const requested = questionPeriod(question) ?? (topic === 'daily' ? 'today' : null);
    const period = requested ? { ...q, ...presetPeriod(requested) } : q;
    if (topic === 'cash') {
      if (!canCash) return t.denied;
      if (q.storeId) return t.allShops;
      const c = cashLabels[lang];
      const start = toBusinessDate(new Date());
      const end = toISODate(addDays(parseISODate(start), 29));
      const [calendar, saved, debts] = await Promise.all([
        api.get<PayoutCalendarResponse>('/payout', q),
        api.get<{ rows: { date: string; value: string }[] }>('/payout/planned'),
        withDebts ? api.get<DebtForecast>('/debts/forecast') : undefined,
      ]);
      const result = cashForecast(start, 0, calendar.plan, debts?.rows ?? [],
        saved.rows.map(e => ({ date: e.date, amount: Number(e.value) })));
      const total = (k: 'incoming' | 'debts' | 'planned') => f.money(result.rows.reduce((sum, r) => sum + r[k], 0));
      return [
        f.date(start) + ' — ' + f.date(end), c.incoming + ' · ' + total('incoming'),
        debts ? c.debt + ' · ' + total('debts') : c.noDebts, c.extra + ' · ' + total('planned'),
        t.flow + ' · ' + f.money(result.balance), t.reserve + ' · ' + f.money(Math.abs(result.low)), t.forecast,
        ...(debts?.withoutSchedule ? [c.noDate + ' · ' + debts.withoutSchedule] : []),
        ...(debts?.approximateRate ? [c.fx] : []),
      ].join('\n');
    }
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
    if (topic === 'budget' || topic === 'restock' || topic === 'popular') {
      const wantsOrder = topic !== 'popular';
      const wantsRanking = !wantsOrder || asksForLeaders(question);
      const named = productReference(question);
      if (topic === 'budget' && !spendingLimit) return t.budget;
      if (wantsOrder && (planner !== 'full' || !canBudget)) return t.denied;
      if ((wantsRanking || named) && (products !== 'full' || !canProducts)) return t.denied;
      const [report, info] = await Promise.all([
        wantsRanking || named ? client.fetchQuery({
          queryKey: ['assistant-products', account, period],
          queryFn: () => api.get<ProductProfitResponse>('/products/profit', period),
        }) : null,
        wantsOrder ? client.fetchQuery({
          queryKey: ['planner', 'budget', account, q.storeId],
          queryFn: () => api.get<PurchaseReport>('/planner/budget', { storeId: q.storeId }),
        }) : null,
      ]);
      const parts: string[] = [];
      let productId = previousProduct;
      if (report && named) {
        const matches = matchedProducts(question, report.rows);
        if (matches.length !== 1) return matches.length ? t.choose : t.pickProduct;
        productId = matches[0]!.productId;
      }
      if (report && wantsRanking) {
        const leaders = salesLeaders(report.rows.filter(r => !productId || r.productId === productId));
        const scope = f.date(report.period.from) + (report.period.to === report.period.from ? '' : ' — ' + f.date(report.period.to));
        parts.push([labels.leaders + ' · ' + scope, ...(leaders.length
          ? leaders.slice(0, wantsOrder ? 3 : 5).map((r, i) => (i + 1) + '. ' + r.units + ' ' + t.units + ' · ' + r.title)
          : [labels.noSales])].join('\n'));
      }
      if (info) {
        const sku = named && productId ? report?.rows.find(r => r.productId === productId)?.variants
          .filter(v => (' ' + clean(question) + ' ').includes(' ' + clean(v.sku) + ' ')) : undefined;
        const selected = productId ? { ...info, skipped: 0, rows: info.rows.filter(r => r.productId === productId
          && (!sku?.length || sku.some(v => v.skuId === r.skuId))) } : info;
        parts.push(purchaseAdvice(selected, spendingLimit ?? null, labels, f.money, !q.storeId));
      }
      return { productId, text: parts.join('\n\n') };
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
      if ((productReference(question) || previousProduct) && (products !== 'full' || !canProducts)) return t.denied;
      if (standard || topic === 'daily' || products !== 'full' || !canProducts) return summary.join('\n');
    }
    const ads = [scope, t.ads + ' · ' + f.money(d.expenses.marketing) +
      (d.revenue.value > 0 ? ' · ' + f.pct(pct(d.expenses.marketing, d.revenue.value), 2) : '')];
    if (products !== 'full' || !canProducts) return topic === 'ads' ? ads.join('\n') : t.denied;
    const report = await client.fetchQuery({
      queryKey: ['assistant-products', account, period], queryFn: () => api.get<ProductProfitResponse>('/products/profit', period),
    });
    const named = previousProduct
      ? report.rows.filter(row => row.productId === previousProduct)
      : matchedProducts(question, report.rows);
    if (named.length > 1) return t.choose;
    if (!named.length && (previousProduct || productReference(question))) return t.pickProduct;
    const productId = named[0]?.productId;
    if (!named.length && dashboardTopic) return summary.join('\n');
    if (!topic && !named.length) return t.help;
    if (named.length && (topic === 'profit' || topic === 'sales' || !topic)) {
      const exact = named[0].variants.filter(v => exactCode(question, v.sku));
      if (exact.length > 1) return t.choose;
      if (exact.length) {
        const v = exact[0];
        if (topic !== 'sales' && v.flags.includes('noCost')) return projectionCopy[lang].cost;
        return { productId, text: [scope, v.sku + ' · ' + v.units + ' ' + t.units,
          topic === 'sales' ? t.sales + ' · ' + f.money(v.revenue) : t.profit + ' · ' + f.money(v.netProfit)].join('\n') };
      }
    }
    if (named.length && topic === 'sales') {
      const row = named[0]!;
      return { productId, text: [scope, t.sales, row.title + ' · ' + f.money(row.revenue) + ' · ' + row.units + ' ' + t.units].join('\n') };
    }
    const rows = (named.length ? named : report.rows).filter(r => topic === 'ads' ? r.ads > 0 :
      !r.flags.includes('noCost') && ((named.length && topic !== 'loss') || (topic === 'loss' ? r.netProfit < 0 : r.netProfit > 0)))
      .sort((a, b) => topic === 'ads' ? b.ads - a.ads : topic === 'loss' ? a.netProfit - b.netProfit : b.netProfit - a.netProfit);
    const head = topic === 'ads' ? (named.length ? [scope, t.ads] : ads) : [scope, named.length ? t.profit : topic === 'loss' ? t.loss : t.best];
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
    return { productId, text: [...head, ...lines].join('\n') };
  }

  async function estimate(question: string, count: number, previous?: Entry) {
    const copy = projectionCopy[lang];
    if (products !== 'full' || !canProducts) return { answer: t.denied };
    const range = questionPeriod(question) ?? previous?.scenarioRange ?? null;
    const period = range ? { ...q, ...presetPeriod(range) } : q;
    const report = await client.fetchQuery({
      queryKey: ['assistant-products', account, period], queryFn: () => api.get<ProductProfitResponse>('/products/profit', period),
    });
    const result = projectProfit(report.rows, question, count, previous?.scenario, previous?.productId, previous?.question);
    if (result.problem) return { answer: copy[result.problem], scenario: { count }, scenarioRange: range };
    const { scenario, profit, perUnit, cost, sold, productId } = result;
    const days = daysBetween(report.period.from, report.period.to) + 1;
    const duration = Math.ceil(days * count / sold);
    const answer = [
      (profit < 0 ? copy.loss : copy.net) + ' · ' + f.money(Math.abs(profit)),
      scenario.sku + ' · ' + count + ' ' + t.units,
      copy.assumption,
      '',
      copy.each + ' · ' + f.money(perUnit),
      copy.costTotal + ' · ' + f.money(cost),
      copy.sold + ' · ' + sold + ' ' + t.units + ' (' + f.date(report.period.from) + ' — ' + f.date(report.period.to) + ')',
      copy.pace + ' · ≈ ' + duration + ' ' + t.days,
    ].join('\n');
    const pace = duration > 90 ? 'months' : duration > 20 ? 'several weeks' : 'a short time';
    const context = 'Estimate shown: ' + (profit < 0 ? 'loss' : profit > 0 ? 'profit' : 'break even') +
      ' if all sell. At past sales pace the planned quantity could take ' + pace + ' to sell.' +
      (sold < 5 ? ' Very few sales observed.' : '');
    return { answer, productId, scenario, scenarioRange: range, range, context, link: canOpen('/product-profit') ? '/product-profit' : undefined };
  }

  async function ask(value: string) {
    const question = value.trim();
    if (!question || question.length > 200 || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(question);
    setInput('');
    const last = history[0];
    const previous = last?.topic;
    const count = scenarioCount(question, last?.scenario);
    const followUp = previous && questionPeriod(question) && clean(question).split(' ').length <= 3
      && !explicitTopic(question) && ['profit', 'daily', 'sales', 'loss', 'ads', 'best', 'popular'].includes(previous);
    const direct = (followUp ? previous : null) ?? explicitTopic(question) ?? purchaseFollowUp(question, previous)
      ?? (productReference(question) ? 'profit' : null);
    const route = count ? 'profit' : direct ?? questionTopic(question);
    const buying = route === 'restock' || route === 'budget';
    const keepPurchase = buying && !productReference(question) && !asksForLeaders(question)
      && (previous === 'restock' || previous === 'budget' || /shundan|undan|shu tovar|этого|of these/.test(clean(question)));
    const budget = buying && (purchaseMoney(question) || route === 'budget') ? questionBudget(question) ?? undefined
      : keepPurchase ? last?.budget : undefined;
    const topic = buying && budget ? 'budget' : route;
    const unclear = needsPeriodChoice(question);
    const currentAccount = () => {
      const me = useSession.getState().me;
      return account === [me?.user.id, me?.company?.id].join(':') && active.current === controller;
    };
    const entry: Entry = { question, budget, answer: '', topic, range: null };
    try {
      if (unclear) entry.answer = t.pickDate;
      else if (count === 'clarify') entry.answer = projectionCopy[lang].clarify;
      else if (count) Object.assign(entry, await estimate(question, count, last));
      else if (pilot && !questionPeriod(question) && !productReference(question) &&
        /reklamasiz|maslahat ber(?!.*(?:qancha|nechta|qaysi))|qanday (?:qilib|tezroq|yaxshi)|qanday oshir|без рекламы|как улучшить|without ads|how (?:do|can) i improve/.test(clean(question))) {
        entry.scenario = last?.scenario;
        entry.scenarioRange = last?.scenarioRange;
        entry.topic = null;
      } else {
        const reply = await answer(question, topic, followUp || keepPurchase ? last?.productId : undefined, budget);
        const message = typeof reply === 'string' ? reply : reply.text;
        const productId = typeof reply === 'string' ? undefined : reply.productId;
        const range = questionPeriod(question) ?? (topic === 'daily' ? 'today' : null);
        const target = [t.denied, t.error, t.help, t.hello, t.choose, t.budget, t.allShops, t.pickDate, t.pickProduct].includes(message) ? undefined :
          topic === 'cash' ? '/payout' : topic === 'batch' ? '/batch-profit' : (topic === 'budget' || topic === 'restock') ? '/planner' :
          topic === 'stock' ? '/stocks' : (productId || !topic || ['best', 'ads', 'loss', 'popular'].includes(topic)) && canProducts && products === 'full'
            ? '/product-profit' : '/dashboard';
        const link = target && canOpen(target) ? (topic === 'cash' ? '/payout#cash' : target) : undefined;
        Object.assign(entry, { answer: message, productId, topic: productId ? topic ?? 'profit' : topic, link, range });
        if (pilot && (message === t.help || message === t.hello)) {
          entry.answer = '';
          if (last?.scenario && message !== t.hello) {
            entry.scenario = last.scenario;
            entry.scenarioRange = last.scenarioRange;
          }
        }
      }
    } catch {
      entry.answer = t.error;
    }
    if (!currentAccount()) return;
    const generate = pilot && (!entry.answer || !!entry.link || !!entry.context);
    setHistory(h => [entry, ...h].slice(0, historyLimit));
    setPending('');
    if (generate) {
      setState('loading');
      const patch = (changes: Partial<Entry>) => {
        if (currentAccount()) setHistory(h => [{ ...h[0], ...changes }, ...h.slice(1)]);
      };
      let comment = '';
      const ok = await streamChat(lang, entry, history, controller.signal, text => {
        comment += text;
        patch({ comment });
      }).catch(() => false);
      if (!currentAccount()) return;
      if (!ok) patch({ notice: controller.signal.aborted ? chat.stopped : chat.offline });
      setState(ok || controller.signal.aborted ? 'idle' : 'fallback');
    }
    active.current = null;
  }

  function openReport(entry: Entry) {
    if (entry.range && (entry.link === '/dashboard' || entry.link === '/product-profit')) {
      useUi.getState().setPreset(entry.range);
    }
  }

  function clear() {
    setInput('');
    setHistory([]);
    setState('idle');
  }

  function cancel() {
    active.current?.abort();
  }

  return { t, buyLabel: labels.buy, pilot, state, input, setInput, chat, cancel, busy, pending, ask, history, examples, openReport, clear };
}
