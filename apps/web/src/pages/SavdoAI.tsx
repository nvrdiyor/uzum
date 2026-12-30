import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { DashboardResponse } from '@savdoiq/shared';
import { StoreSwitcher } from '@/components/filters';
import { useShopAssistant } from '@/components/dashboard/useShopAssistant';
import {
  ArrowRight, ArrowUpRight, BarChart3, Bot, Boxes, CalendarClock, Megaphone, Package,
  Plus, Send, Sparkles, Store, ShoppingCart, TrendingDown, TrendingUp, Wallet,
} from '@/components/icons';
import { ErrorState, PlanGate } from '@/components/ui';
import { useFormat, useLang, useT } from '@/i18n';
import { api } from '@/lib/api';
import { useCanFetch, useSeesMoney } from '@/lib/view';
import { useFeature, useSession, useStores } from '@/store/session';
import { usePeriodQuery } from '@/store/ui';

const copy = {
  uz: {
    title: 'Savdoingiz haqida so‘rang',
    subtitle: 'Tushum va foydani solishtiring, zararli tovarlarni toping yoki xaridni rejalang.',
    reset: 'Yangi suhbat', ready: 'Suhbatga tayyor', loading: 'AI javob yozmoqda', rules: 'Hisobot rejimi',
    note: 'Suhbat sahifadan chiqqanda tozalanadi. Maxfiy ma’lumot yozmang.',
    placeholder: 'Savolingizni yozing…',
  },
  ru: {
    title: 'Что узнать о продажах?',
    subtitle: 'Сравните выручку и прибыль, найдите убыточные товары или спланируйте закупку.',
    reset: 'Новый чат', ready: 'Готов к диалогу', loading: 'ИИ готовит ответ', rules: 'Режим отчётов',
    note: 'Чат очищается при выходе со страницы. Не вводите конфиденциальные данные.',
    placeholder: 'Задайте вопрос…',
  },
  en: {
    title: 'Ask about your sales',
    subtitle: 'Compare revenue and profit, find loss-making products or plan your next purchase.',
    reset: 'New chat', ready: 'Ready to chat', loading: 'AI is replying', rules: 'Report mode',
    note: 'Chat clears when you leave this page. Keep private information out of the chat.',
    placeholder: 'Ask a question…',
  },
};

function ReportText({ answer }: { answer: string }) {
  const blocks = answer.replace(/(\d)[ \u202f](?=\d{3}(?:\D|$))/g, '$1\u00a0').split('\n\n');
  if (blocks.length === 1) return <p className="tnum whitespace-pre-line leading-7">{blocks[0]}</p>;
  return (
    <div className="tnum space-y-3">
      {blocks.map((block, i) => {
        const [title, ...details] = block.split('\n');
        const purchase = /^\d+\./.test(title ?? '');
        return (
          <div key={i} className={purchase ? 'rounded-xl border border-line bg-surface px-3 py-2.5' : ''}>
            <div className={purchase ? 'font-semibold' : 'font-semibold text-brand-ink'}>{title}</div>
            {details.map((line, j) => <div key={j} className={purchase ? 'mt-1 text-sm text-muted' : 'mt-1 text-sm'}>{line}</div>)}
          </div>
        );
      })}
    </div>
  );
}

export default function SavdoAI() {
  const period = usePeriodQuery();
  const scope = useSession(s => [s.me?.user.id, s.me?.company?.id, s.me?.company?.role,
    s.me?.company?.view, s.me?.localAssistant].join(':'));
  const lang = useLang();
  const access = useFeature('dashboard_realtime');
  const money = useSeesMoney();
  const dashboard = useCanFetch('/analytics/dashboard');
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['dashboard', period, scope],
    queryFn: ({ signal }) => api.get<DashboardResponse>('/analytics/dashboard', period, signal),
    enabled: money && dashboard && access === 'full',
  });

  if (access !== 'full') return <PlanGate feature="dashboard_realtime"><div className="h-64" /></PlanGate>;
  if (isLoading) return <div className="skeleton h-[65vh] rounded-2xl" />;
  if (!money || !dashboard || !data) return <ErrorState onRetry={() => void refetch()} />;
  return <Chat key={[scope, lang, period.storeId, period.from, period.to, period.compare].join(':')} data={data} />;
}

const icons = [BarChart3, TrendingUp, Megaphone, TrendingDown, Sparkles, Package, Wallet, Boxes];

function Chat({ data }: { data: DashboardResponse }) {
  const { t, buyLabel, pilot, state, input, setInput, chat, cancel, busy, pending, ask, history, examples, openReport, clear }
    = useShopAssistant(data, 40);
  const ui = copy[useLang()];
  const common = useT('common');
  const f = useFormat();
  const stores = useStores();
  const { storeId } = usePeriodQuery();
  const store = storeId ? stores.find(s => s.id === storeId)?.title ?? common('common.store') : common('common.allStores');
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const started = busy || history.length > 0;
  const mode = !pilot || state === 'fallback' ? ui.rules : state === 'loading' ? ui.loading : ui.ready;

  useEffect(() => {
    const scroll = () => {
      const el = list.current;
      if (!el) return;
      const latest = el.querySelector('[role="log"] > :last-child');
      // Keep the start of a long reply visible. Short exchanges stay at the bottom.
      el.scrollTop = !started ? 0 : latest && latest.clientHeight > el.clientHeight
        ? el.scrollTop + latest.getBoundingClientRect().top - el.getBoundingClientRect().top
        : el.scrollHeight;
    };
    scroll();
    window.addEventListener('resize', scroll);
    return () => window.removeEventListener('resize', scroll);
  }, [history.length, history[0]?.comment, pending, started]);

  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  }, [input]);

  function prompt(question: string) {
    void ask(question);
    if (window.matchMedia('(pointer: fine)').matches) field.current?.focus();
  }

  function userMessage(question: string) {
    return <p className="ml-auto w-fit max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand/15 px-4 py-2.5 font-medium text-ink sm:max-w-[80%]">{question}</p>;
  }

  return (
    <section className="mx-auto flex h-[calc(100dvh-var(--sq-topbar)-var(--sq-tabbar)-2.5rem)] min-h-[24rem] max-w-5xl flex-col text-ink">
      <header className="flex items-center justify-between gap-2 border-b border-line pb-3 sm:pb-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-brand/20 bg-brand/10 text-brand-ink sm:h-12 sm:w-12">
            <Bot className="h-6 w-6 sm:h-7 sm:w-7" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold leading-tight tracking-tight sm:text-2xl">SavdoIQ AI</h1>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted" role="status" title={pilot ? chat.info : t.hint}>
              <span className={pilot && state === 'loading' ? 'h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400' : 'h-1.5 w-1.5 rounded-full bg-brand'} />
              <span className="truncate">{mode}</span>
            </div>
          </div>
        </div>
        <button disabled={busy || (!started && !input)} className="focusable flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold hover:bg-surface-2 disabled:opacity-50 sm:text-sm"
          onClick={() => { clear(); field.current?.focus(); }}>
          <Plus className="h-4 w-4" />{ui.reset}
        </button>
      </header>

      <div className="flex items-center justify-center gap-2 py-3 text-xs text-muted">
        <StoreSwitcher className="min-w-0 sm:hidden [&>button]:h-8 [&>button]:max-w-full [&>button]:gap-1 [&>button]:px-2 [&>button]:text-xs" />
        <Store className="hidden h-4 w-4 shrink-0 sm:block" /><span className="hidden truncate sm:block">{store}</span><span>·</span>
        <span className="tnum shrink-0">{f.date(data.period.from)} — {f.date(data.period.to)}</span>
      </div>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {!started ? (
          <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center py-1 sm:pb-10 sm:pt-3">
            <div className="mx-auto mb-4 hidden sm:grid place-items-center rounded-2xl border border-brand/25 bg-gradient-to-br from-brand/20 to-brand/5 text-brand-ink shadow-[0_0_55px_-8px_rgb(var(--c-brand)/0.3)] sm:h-16 sm:w-16">
              <Sparkles className="h-8 w-8" />
            </div>
            <h2 className="text-center font-display text-xl font-bold tracking-tight sm:text-3xl">{ui.title}</h2>
            <p className="mx-auto mt-1 max-w-md text-center text-xs leading-relaxed text-muted sm:mt-2 sm:text-sm">{ui.subtitle}</p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-7 sm:gap-3">
              {examples.map(ex => {
                const Icon = ex === buyLabel ? ShoppingCart : ex === t.cash ? CalendarClock : icons[t.examples.indexOf(ex)] ?? Boxes;
                return (
                  <button key={ex} className="focusable group flex min-h-14 last:odd:col-span-2 items-center gap-2 rounded-2xl border border-line bg-surface p-2.5 text-left text-xs font-medium transition-colors hover:border-brand/60 hover:bg-surface-2 sm:gap-3 sm:p-4 sm:text-sm" onClick={() => prompt(ex)}>
                    <Icon className="h-4 w-4 shrink-0 text-brand-ink sm:h-5 sm:w-5" />
                    {ex}
                    <ArrowUpRight className="ml-auto hidden h-4 w-4 shrink-0 text-muted group-hover:text-brand-ink sm:block" />
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div role="log" aria-live="polite" className="mx-auto max-w-3xl space-y-6 break-words px-0.5 py-3 text-sm leading-relaxed sm:text-[15px]">
            {history.slice().reverse().map((entry, i) => (
              <div key={i} className="space-y-4">
                {userMessage(entry.question)}
                <div className="flex items-start gap-2.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand-ink"><Bot className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 font-semibold">SavdoIQ AI</div>
                    {entry.answer && <>
                      {pilot && <div className="mb-1 text-xs font-medium text-muted">{t.local}</div>}
                      <ReportText answer={entry.answer} />
                    </>}
                    {entry.comment && <div className={entry.answer ? 'mt-3 rounded-xl border border-brand/20 bg-brand/5 px-3 py-2.5' : ''}>
                      {entry.answer && <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-brand-ink">
                        <Sparkles className="h-3.5 w-3.5" />{chat.label}
                      </div>}
                      <p className="whitespace-pre-wrap leading-7">{entry.comment}</p>
                    </div>}
                    {entry.notice && <p className="mt-2 text-sm text-muted">{entry.notice}</p>}
                    {state === 'loading' && i === history.length - 1 && <p role="status" className="mt-2 animate-pulse text-sm text-muted">{chat.writing}</p>}
                    {entry.link && <Link to={entry.link} onClick={() => openReport(entry)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline">
                      {t.report}<ArrowRight className="h-3.5 w-3.5" />
                    </Link>}
                  </div>
                </div>
              </div>
            ))}
            {pending && <div className="space-y-3">{userMessage(pending)}<p role="status" className="animate-pulse text-sm text-muted">{t.thinking}</p></div>}
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-3xl pt-2">
        {started && <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
          {examples.map(ex => <button key={ex} disabled={busy} onClick={() => prompt(ex)}
            className="focusable shrink-0 rounded-full border border-line px-3 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-ink">{ex}</button>)}
        </div>}
        <form className="flex items-end gap-2 rounded-2xl border border-line bg-surface p-2 shadow-sm transition-colors focus-within:border-brand/70"
          onSubmit={event => { event.preventDefault(); prompt(input); }}>
          <textarea ref={field} rows={1} maxLength={200} aria-label={t.ask} value={input}
            onChange={e => setInput(e.target.value)} placeholder={ui.placeholder}
            className="min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-base leading-6 outline-none placeholder:text-muted sm:px-3"
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                prompt(input);
              }
            }} />
          {state === 'loading' ? <button type="button" onClick={cancel}
            className="flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line px-3 text-xs font-medium hover:bg-surface-2">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-current" />{chat.cancel}
          </button> : <button className="btn-primary h-10 w-10 shrink-0 rounded-xl p-0" disabled={!input.trim() || busy} aria-label={t.send}>
            <Send className="h-5 w-5" />
          </button>}
        </form>
        <p className="mt-2 text-center text-[11px] leading-4 text-muted">{ui.note}</p>
      </div>
    </section>
  );
}
