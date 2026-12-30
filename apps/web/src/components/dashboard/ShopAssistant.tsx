import { Link } from 'react-router-dom';
import type { DashboardResponse } from '@savdoiq/shared';
import { ArrowRight, Bot, Send } from '@/components/icons';
import { useShopAssistant } from './useShopAssistant';

export default function ShopAssistant({ data }: { data: DashboardResponse }) {
  const { t, pilot, state, input, setInput, chat, cancel, pending, busy, ask, history, examples, openReport } = useShopAssistant(data);
  return (
      <div className="space-y-3 px-4 pb-4 text-sm text-ink">
        {pilot && <div className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-2.5 py-1 text-xs font-semibold text-brand-ink">
          <Bot className="h-4 w-4" />{t.ai}</div>}
        <Link className="flex w-fit items-center gap-1 font-semibold text-brand-ink" to="/ai">SavdoIQ AI <ArrowRight className="h-4 w-4" /></Link>
        <p className="text-xs leading-relaxed text-muted">{pilot ? chat.info : t.hint}</p>
        <div className="flex flex-wrap gap-1.5">{examples.map(ex =>
          <button key={ex} className="rounded-full border border-line px-3 py-1.5 text-xs hover:bg-surface-2" disabled={busy} onClick={() => void ask(ex)}>{ex}</button>)}</div>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void ask(input); }}>
          <input className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 text-base" value={input}
            maxLength={200} onChange={e => setInput(e.target.value)} aria-label={t.ask} placeholder={t.ask} />
          {state === 'loading' ? <button type="button" className="rounded-lg border border-line px-3 text-xs" onClick={cancel}>
            {chat.cancel}</button> : <button className="btn-primary rounded-lg px-3" disabled={busy || !input.trim()} aria-label={t.send}><Send className="h-4 w-4" /></button>}
        </form>
        <div aria-live="polite" className="max-h-96 space-y-3 overflow-y-auto">
          {pending && <div role="status" className="animate-pulse px-2 py-1 text-xs text-muted">{t.thinking}</div>}
          {history.map((entry, i) => <div key={i} className="space-y-2 break-words">
            <p className="text-right font-medium text-brand-ink">{entry.question}</p>
            <div className="rounded-xl bg-surface-2 p-3">
              {pilot && entry.answer && <span className="text-xs font-medium text-brand-ink">{t.local}</span>}
              {entry.answer && <p className="tnum whitespace-pre-line leading-relaxed">{entry.answer}</p>}
              {entry.comment && <p className="mt-2 whitespace-pre-wrap leading-relaxed">
                {entry.answer && <span className="mb-1 block text-xs font-semibold text-brand-ink">{chat.label}</span>}
                {entry.comment}</p>}
              {entry.notice && <p className="mt-2 text-xs text-muted">{entry.notice}</p>}
              {state === 'loading' && i === 0 && <p role="status" className="mt-2 animate-pulse text-xs text-muted">{chat.writing}</p>}
              {entry.link && <Link to={entry.link} onClick={() => openReport(entry)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-ink">{t.report}<ArrowRight className="h-3 w-3"/></Link>}
            </div>
          </div>)}
        </div>
      </div>
  );
}
