import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  Check,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Landmark,
  Loader2,
  NotebookPen,
  Plane,
  Plus,
  Route,
  RefreshCw,
  Trash2,
  Truck,
  Undo2,
  Wallet,
  X,
} from '@/components/icons';
import {
  BATCH_MAX_EXTRAS,
  BATCH_MAX_ITEMS,
  BATCH_MAX_PAYMENTS,
  BATCH_PLATFORMS,
  BATCH_PLATFORM_MAX_LENGTH,
  normalizeBatchPlatform,
  calcBatch,
  cargoKey,
  cargoPaidRows,
  cargoPayment,
  cargoPaymentsByCargo,
  cargoPayTracked,
  type BatchPaymentInput,
  type CargoPayment,
  type BatchDelivery,
  type BatchDetail as BatchDetailData,
  type BatchExtraInput,
  type BatchItemInput,
  type BatchRate,
} from '@savdoiq/shared';
import { api, ApiError } from '@/lib/api';
import { useFormat, useT } from '@/i18n';
import { useSession } from '@/store/session';
import { cn } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  PlanGate,
  Skeleton,
  SkeletonRows,
  toast,
} from '@/components/ui';
import { parseAmount } from '@/components/batches/shared';
import { ProfitCard, ProfitLink } from '@/components/batches/profit';
import { ForUzumToggle } from '@/components/batches/uzum-toggle';
import { dropLine, useDragReorder } from '@/hooks/useDragReorder';

interface Row extends BatchItemInput {
  /** Faqat React uchun — serverga yuborilmaydi */
  key: string;
}

interface ExtraRow extends BatchExtraInput {
  key: string;
}

interface PaymentRow extends BatchPaymentInput {
  key: string;
}

interface Draft {
  id: string;
  name: string;
  rate: number;
  /** Tafsilot bo'lsa — uning yig'indisi, bo'lmasa qo'lda kiritilgan summa */
  extra: number;
  extras: ExtraRow[];
  /** Cargo to'lovlari — tannarxga ta'sir qilmaydi */
  payments: PaymentRow[];
  rows: Row[];
}

type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict';

/** O'chirilgan qatorni qaytarish mumkin bo'lgan vaqt */
const UNDO_MS = 5_000;

const SAVE_DELAY_MS = 700;
const NEW_CARGO = '__new__';
const NEW_PLATFORM = '\u0001'; // Boshqaruv belgisi platforma nomi bo‘la olmaydi.
const DELIVERIES: BatchDelivery[] = ['avia', 'avto'];
/** Bo'linmas bo'shliq — manbada ko'rinmas belgi turmasin, kod bilan yasaladi (vgh/format.ts dagidek) */
const NBSP = String.fromCharCode(0xa0);

let keySeq = 0;
const newKey = () => `r${Date.now().toString(36)}${(keySeq++).toString(36)}`;

function blankRow(prev?: Row): Row {
  // Kargo va yetkazish turi odatda butun partiya uchun bir xil — oldingi qatordan olinadi
  return {
    key: newKey(),
    name: '',
    trackCode: '',
    platform: '',
    qty: 0,
    priceCny: 0,
    cargoName: prev?.cargoName ?? '',
    delivery: prev?.delivery ?? 'avto',
    // Reys ham odatda oldingi qator bilan bir xil — kerak bo'lsa o'zgartiriladi
    trip: prev?.trip ?? '',
    weightKg: 0,
    cargoCost: 0,
    extraExcluded: false,
    cargoPaid: false,
    // Uzum bog'lanishi meros olinmaydi: yangi qator — boshqa tovar (null — tegilmagan)
    skuCodes: null,
  };
}

const isBlankExtra = (e: ExtraRow) => !e.name.trim() && !e.amount;
const sumExtras = (list: readonly ExtraRow[]) => Math.round(list.reduce((a, e) => a + (e.amount || 0), 0));

/** Summasi va izohi yo'q to'lov saqlanmaydi (sanasi bo'lsa ham) */
const isBlankPayment = (p: PaymentRow) => !p.amount && !p.note.trim();
/** Bugungi kun brauzer vaqtida — Toshkentda kechqurun UTC sanasi ertangi kun bo'lmasin */
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const blankPayment = (amount = 0, note = '', cargoName = ''): PaymentRow => ({
  key: newKey(),
  date: todayIso(),
  amount,
  cargoName,
  note,
});

/** Hech narsa yozilmagan qator saqlanmaydi (kargo va yetkazish oldingi qatordan meros) */
const isBlank = (r: Row) =>
  !r.name.trim() &&
  !r.trackCode.trim() &&
  !r.platform &&
  !r.qty &&
  !r.priceCny &&
  !r.weightKg &&
  !r.cargoCost &&
  !(r.skuCodes && r.skuCodes.length);

function toDraft(d: BatchDetailData): Draft {
  const rows = d.items.map(({ id, name, trackCode, platform, qty, priceCny, cargoName, delivery, trip, weightKg, cargoCost, extraExcluded, cargoPaid, skuCodes }) => ({
    key: id,
    name,
    trackCode,
    platform: platform ?? '',
    qty,
    priceCny,
    cargoName,
    delivery,
    trip: trip ?? '',
    weightKg,
    cargoCost,
    extraExcluded: extraExcluded ?? false,
    cargoPaid: cargoPaid ?? false,
    // Eski server javobida maydon yo'q — tegilmagan
    skuCodes: skuCodes === undefined ? null : skuCodes,
  }));
  return {
    id: d.id,
    name: d.name,
    rate: d.rate,
    extra: d.extra,
    extras: d.extras.map((e) => ({ key: newKey(), name: e.name, amount: e.amount, kind: e.kind ?? 'other' })),
    payments: (d.payments ?? []).map((p) => ({
      key: newKey(),
      date: p.date ?? null,
      amount: p.amount,
      cargoName: p.cargoName ?? '',
      note: p.note ?? '',
    })),
    rows: rows.length ? rows : [blankRow()],
  };
}

// ─────────────────────────── Jamlar ───────────────────────────

/** Tannarx tenglamasining bitta hadi */
function SumTerm({
  label,
  value,
  hint,
  dot,
  strong,
  children,
}: {
  label: string;
  value: string;
  hint?: string;
  dot: string;
  strong?: boolean;
  /** Izoh ostidagi qo'shimcha qator (masalan cargo to'lovi holati) */
  children?: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2 text-[13px] font-medium text-muted">
        <span className={cn('h-2 w-2 shrink-0 rounded-full', dot)} />
        <span className="truncate">{label}</span>
      </div>
      <p
        className={cn(
          'tnum mt-2 whitespace-nowrap leading-none tracking-[-0.02em]',
          strong ? 'font-title text-[26px] font-semibold text-brand-ink' : 'font-display text-[22px] font-bold text-ink',
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-2 text-xs leading-snug text-muted">{hint}</p> : null}
      {children}
    </div>
  );
}

/** "Cargo" hadi ostidagi to'lov holati: bosilsa to'lovlar oynasi ochiladi */
function PayLine({ pay, canEdit, onOpen }: { pay: CargoPayment; canEdit: boolean; onOpen: () => void }) {
  const t = useT('batches');
  const f = useFormat();
  if ((pay.status === 'none' || pay.status === 'untracked') && !canEdit) return null;
  // Tor ekranda matn qatorga o'tsa ham raqam bo'linmasin ("481 / 057") — ro'yxatdagi CargoPayNote kabi
  const num = (v: number) => f.num(v).replace(/ /g, NBSP);
  const [text, tone] =
    pay.status === 'none' || pay.status === 'untracked'
      ? [t('pay.open'), 'text-brand-ink']
      : pay.status === 'unpaid'
        ? [t('pay.unpaid', { due: num(pay.due) }), 'text-danger']
        : pay.status === 'partial'
          ? [t('pay.partial', { paid: num(pay.paid), due: num(pay.due) }), 'text-warn-ink']
          : pay.status === 'paid'
            ? [t('pay.paid'), 'text-brand-ink']
            : pay.total === 0
              ? [t('pay.paidNoCargo', { paid: num(pay.paid) }), 'text-info-ink']
              : [t('pay.over', { over: num(pay.over) }), 'text-info-ink'];
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn('focusable mt-2 flex max-w-full items-center gap-1.5 rounded text-left text-xs font-semibold hover:underline', tone)}
    >
      <Wallet className="h-3.5 w-3.5 shrink-0" />
      <span>{text}</span>
    </button>
  );
}

/** Tenglama belgisi (+ =) — faqat keng ekranda, torda hadlar ustma-ust turadi */
function SumOp({ children }: { children: string }) {
  return (
    <span aria-hidden className="hidden pt-6 text-xl font-light text-muted lg:block">
      {children}
    </span>
  );
}

// ─────────────────────────── Kataklar ───────────────────────────

const CELL_BASE =
  'h-full w-full min-w-0 bg-transparent py-2.5 text-sm text-ink outline-none placeholder:text-muted/50 ' +
  'focus:bg-surface focus:ring-2 focus:ring-inset focus:ring-brand/40 disabled:cursor-default';
const CELL_INPUT = `${CELL_BASE} px-3`;
/** Tor raqam ustunlari (soni, narx, reys, kg, cargo): chekkasi kichikroq — jadval 1920 ekranga scrollsiz sig'adi */
const CELL_INPUT_TIGHT = `${CELL_BASE} px-2`;

/** Sariq katak — sotuvchi to'ldiradi (Excel'dagi odatiy belgi) */
const EDITABLE_TD = 'border-l border-line/60 bg-warn/[0.06] p-0';

function NumCell({
  value,
  onChange,
  digits = 0,
  integer = false,
  disabled,
  cell,
  onKeyDown,
  className,
  format,
}: {
  value: number;
  onChange: (v: number) => void;
  digits?: number;
  integer?: boolean;
  disabled?: boolean;
  cell: string;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
  /** Standart — CELL_INPUT; jadvalning tor raqam ustunlarida CELL_INPUT_TIGHT, jadvaldan tashqarida 'input …' (oddiy maydon) */
  className?: string;
  /** Kasr qismi o'zgaruvchan bo'lsa (kg: "12" va "0,35") — `digits` o'rniga */
  format?: (v: number) => string;
}) {
  const f = useFormat();
  const ref = useRef<HTMLInputElement>(null);
  /** null — tahrirlanmayapti, formatlangan qiymat ko'rinadi */
  const [text, setText] = useState<string | null>(null);
  const selectAll = useRef(false);

  // Fokusda formatlangan qiymat xom raqamga almashadi — belgilash shundan
  // KEYIN bo'lishi kerak, aks holda yangi raqam eskisining oxiriga qo'shilardi
  useLayoutEffect(() => {
    if (!selectAll.current) return;
    selectAll.current = false;
    ref.current?.select();
  }, [text]);

  return (
    <input
      ref={ref}
      data-cell={cell}
      inputMode={integer ? 'numeric' : 'decimal'}
      disabled={disabled}
      value={text ?? (value ? (format ? format(value) : f.num(value, digits)) : '')}
      placeholder="0"
      onFocus={() => {
        selectAll.current = true;
        setText(value ? String(value) : '');
      }}
      onBlur={() => setText(null)}
      onChange={(e) => {
        // Harf kiritilmaydi — tasodifan yozilgan matn narxni jimgina 0 ga aylantirmasin
        const clean = e.target.value.replace(/[^\d\s.,]/g, '');
        setText(clean);
        const n = parseAmount(clean, integer);
        // Tushunib bo'lmaydigan matnda oxirgi to'g'ri qiymat saqlanadi
        if (Number.isFinite(n)) onChange(n);
      }}
      onKeyDown={onKeyDown}
      className={cn(className ?? CELL_INPUT, 'tnum text-right')}
    />
  );
}

/**
 * Qo'shimcha xarajat tafsiloti: har bir to'lov izohi bilan alohida qator.
 * O'zgarishlar darhol qoralamaga yoziladi va jadval kabi o'zi saqlanadi.
 */
function ExtrasModal({
  open,
  onClose,
  extras,
  readonly,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  extras: ExtraRow[];
  readonly: boolean;
  onChange: (fn: (list: ExtraRow[]) => ExtraRow[]) => void;
}) {
  const t = useT('batches');
  const f = useFormat();
  const listRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);

  const focusCell = (cell: string) =>
    listRef.current?.querySelector<HTMLInputElement>(`[data-cell="${cell}"]`)?.focus();

  // Ochilganda birinchi bo'sh izohga (bo'lmasa birinchisiga) fokus
  useEffect(() => {
    if (!open || readonly) return;
    const timer = window.setTimeout(() => {
      const inputs = [...(listRef.current?.querySelectorAll<HTMLInputElement>('input[data-cell$=":name"]') ?? [])];
      (inputs.find((el) => !el.value) ?? inputs[0])?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, readonly]);

  // Yangi qator chizilgach unga fokus
  useEffect(() => {
    if (!pendingFocus.current) return;
    focusCell(pendingFocus.current);
    pendingFocus.current = null;
  });

  const patch = (key: string, p: Partial<BatchExtraInput>) =>
    onChange((list) => list.map((e) => (e.key === key ? { ...e, ...p } : e)));
  const add = () => {
    const key = newKey();
    pendingFocus.current = `${key}:name`;
    onChange((list) => [...list, { key, name: '', amount: 0, kind: 'other' }]);
  };
  /** Yo'l kira: nomi tayyor, faqat summasini yozasiz — partiyalar umumiy summasiga kiradi */
  const addRoad = () => {
    const key = newKey();
    pendingFocus.current = `${key}:amount`;
    onChange((list) => [...list, { key, name: t('extras.roadName'), amount: 0, kind: 'road' }]);
  };
  const road = Math.round(extras.reduce((a, e) => a + (e.kind === 'road' ? e.amount || 0 : 0), 0));
  const remove = (key: string) => onChange((list) => list.filter((e) => e.key !== key));
  const canAdd = !readonly && extras.length < BATCH_MAX_EXTRAS;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('extras.title')}
      description={t('extras.hint')}
      size="md"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-muted">
            {t('extras.total')}:{' '}
            <b className="tnum text-base text-ink">
              {f.num(sumExtras(extras))} {t('sum')}
            </b>
            {road > 0 ? (
              <span className="tnum ml-2 text-xs text-brand-ink">{t('extras.roadOfTotal', { v: f.num(road) })}</span>
            ) : null}
          </span>
          <Button onClick={onClose}>{t('extras.done')}</Button>
        </div>
      }
    >
      <div ref={listRef} className="space-y-2">
        {extras.map((e, i) => (
          <div key={e.key} className="flex items-center gap-2">
            {/* Yo'l kira qatori belgilanadi: u partiyalar umumiy summasiga kiradi */}
            {e.kind === 'road' ? (
              <span className="flex w-5 shrink-0 justify-end text-brand-ink" title={t('extras.roadTag')}>
                <Route className="h-4 w-4" />
              </span>
            ) : (
              <span className="tnum w-5 shrink-0 text-right text-xs text-muted">{i + 1}</span>
            )}
            <Input
              data-cell={`${e.key}:name`}
              value={e.name}
              maxLength={120}
              disabled={readonly}
              placeholder={t('extras.namePh')}
              title={e.kind === 'road' ? t('extras.roadTag') : undefined}
              onChange={(ev) => patch(e.key, { name: ev.target.value })}
              onKeyDown={(ev) => {
                if (ev.key !== 'Enter') return;
                ev.preventDefault();
                focusCell(`${e.key}:amount`);
              }}
              className="min-w-0 flex-1"
            />
            <div className="relative w-36 shrink-0 sm:w-44">
              <NumCell
                cell={`${e.key}:amount`}
                value={e.amount}
                integer
                disabled={readonly}
                onChange={(amount) => patch(e.key, { amount })}
                onKeyDown={(ev) => {
                  if (ev.key !== 'Enter') return;
                  ev.preventDefault();
                  const next = extras[i + 1];
                  if (next) focusCell(`${next.key}:name`);
                  else if (canAdd) add();
                }}
                className="input pr-12"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted">
                {t('sum')}
              </span>
            </div>
            {readonly ? null : (
              <button
                type="button"
                title={t('extras.remove')}
                aria-label={t('extras.remove')}
                onClick={() => remove(e.key)}
                className="focusable shrink-0 rounded-md p-1.5 text-muted hover:text-danger"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
        {canAdd ? (
          <div className="flex flex-wrap gap-2 pl-7 pt-1">
            {/* Yo'l kira — tayyor qator: bosasiz, summasini yozasiz */}
            <Button variant="soft" size="sm" icon={<Route className="h-4 w-4" />} onClick={addRoad}>
              {t('extras.addRoad')}
            </Button>
            <Button variant="outline" size="sm" icon={<Plus className="h-4 w-4" />} onClick={add}>
              {t('extras.add')}
            </Button>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

/** Cargo to'lovlari: oldindan yoki yetib kelganda to'langan summalar. Tannarxga ta'sir qilmaydi */
function PaymentsModal({
  open,
  onClose,
  payments,
  cargoTotal,
  paidRows,
  paidRowsCount,
  cargoByName,
  unassigned,
  readonly,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  payments: PaymentRow[];
  cargoTotal: number;
  /** Jadvalda "to'langan" deb belgilangan tovarlarning cargosi va ularning soni */
  paidRows: number;
  paidRowsCount: number;
  /** Partiyadagi kargolar va ularning jami: ikkitadan ko'p bo'lsa to'lov kargoga bog'lanadi */
  cargoByName: { name: string; total: number; paid: number; due: number }[];
  unassigned: number;
  readonly: boolean;
  onChange: (fn: (list: PaymentRow[]) => PaymentRow[]) => void;
}) {
  const t = useT('batches');
  const f = useFormat();
  const listRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const multi = cargoByName.length > 1;
  const pay = cargoPayment(cargoTotal, payments, true, paidRows);

  const focusCell = (cell: string) =>
    listRef.current?.querySelector<HTMLInputElement>(`[data-cell="${cell}"]`)?.focus();

  // Ochilganda birinchi bo'sh summaga (bo'lmasa birinchisiga) fokus
  useEffect(() => {
    if (!open || readonly) return;
    const timer = window.setTimeout(() => {
      const inputs = [...(listRef.current?.querySelectorAll<HTMLInputElement>('input[data-cell$=":amount"]') ?? [])];
      (inputs.find((el) => !el.value || el.value === '0') ?? inputs[0])?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, readonly]);

  // Yangi qator chizilgach unga fokus
  useEffect(() => {
    if (!pendingFocus.current) return;
    focusCell(pendingFocus.current);
    pendingFocus.current = null;
  });

  const patch = (key: string, p: Partial<BatchPaymentInput>) =>
    onChange((list) => list.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const canAdd = !readonly && payments.length < BATCH_MAX_PAYMENTS;
  const add = () => {
    const row = blankPayment();
    pendingFocus.current = `${row.key}:amount`;
    onChange((list) => [...list, row]);
  };
  /**
   * Qolgan summani to'lov qilib yozadi — eski, allaqachon to'langan partiyalar uchun ham.
   * Bir nechta kargo bo'lsa har biriga o'z qoldig'i yoziladi (kargo jadvali ham "0 qoldi" deydi);
   * kargosiz yoki ortiqcha to'lovlar bo'lsa bo'lib bo'lmaydi — bitta umumiy to'lov.
   */
  const payRest = () =>
    onChange((list) => {
      const kept = list.filter((x) => !isBlankPayment(x));
      const note = t('pay.restNote');
      if (multi && unassigned === 0 && cargoByName.every((c) => c.paid <= c.total)) {
        const rows = cargoByName.filter((c) => c.due > 0).map((c) => blankPayment(c.due, note, c.name));
        const rest = pay.due - rows.reduce((a, r) => a + r.amount, 0);
        return [...kept, ...rows, ...(rest > 0 ? [blankPayment(rest, note)] : [])];
      }
      return [...kept, blankPayment(pay.due, note)];
    });
  const remove = (key: string) => onChange((list) => list.filter((x) => x.key !== key));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('pay.title')}
      description={t('pay.hint')}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="tnum text-sm text-muted">
            {t('pay.paidSum')}: <b className="text-base text-ink">{f.num(pay.paid)}</b>
            {' · '}
            {pay.over > 0 ? (
              <span className="font-semibold text-info-ink">
                {t('pay.overSum')}: {f.num(pay.over)}
              </span>
            ) : (
              <span className={cn('font-semibold', pay.due > 0 ? 'text-danger' : 'text-brand-ink')}>
                {t('pay.dueSum')}: {f.num(pay.due)}
              </span>
            )}
          </span>
          <Button onClick={onClose}>{t('pay.done')}</Button>
        </div>
      }
    >
      <div className="mb-3">
        <p className="tnum text-sm text-muted">
          {t('pay.total')}:{' '}
          <b className="text-ink">
            {f.num(cargoTotal)} {t('sum')}
          </b>
        </p>
        {/* Asosiy yo'l — jadvaldagi "To'langan" belgisi; bu ro'yxat boshqa to'lovlar uchun (masalan oldindan) */}
        {paidRowsCount > 0 ? (
          <p className="tnum mt-1 text-sm font-semibold text-brand-ink">
            {t('pay.rows', { n: paidRowsCount, sum: f.num(paidRows) })}
          </p>
        ) : !readonly ? (
          <p className="mt-1 text-xs leading-snug text-muted">{t('pay.rowsHint')}</p>
        ) : null}
      </div>
      <div ref={listRef} className="space-y-2">
        {payments.map((p, i) => (
          // Joy yetmasa izoh keyingi qatorga tushadi — siqilib, o'qib bo'lmaydigan bo'lmaydi
          <div key={p.key} className="flex flex-wrap items-center gap-2">
            <span className="tnum w-5 shrink-0 text-right text-xs text-muted">{i + 1}</span>
            <Input
              type="date"
              data-cell={`${p.key}:date`}
              value={p.date ?? ''}
              min="2000-01-01"
              max="9999-12-31"
              disabled={readonly}
              aria-label={t('pay.date')}
              title={t('pay.date')}
              // Faqat to'liq YYYY-MM-DD: 5 xonali yil butun partiyani saqlashni to'xtatardi
              onChange={(ev) => patch(p.key, { date: /^\d{4}-\d{2}-\d{2}$/.test(ev.target.value) ? ev.target.value : null })}
              className="w-40 shrink-0"
            />
            <div className="relative w-36 shrink-0 sm:w-40">
              <NumCell
                cell={`${p.key}:amount`}
                value={p.amount}
                integer
                disabled={readonly}
                onChange={(amount) => patch(p.key, { amount })}
                onKeyDown={(ev) => {
                  if (ev.key !== 'Enter') return;
                  ev.preventDefault();
                  focusCell(`${p.key}:note`);
                }}
                className="input pr-12"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted">
                {t('sum')}
              </span>
            </div>
            {multi ? (
              <select
                // Nomi boshqacha yozilgan bo'lsa ham ("Tez-tez" va "TEZ-TEZ") jadvaldagi kargo tanlangan ko'rinadi
                value={cargoByName.find((c) => cargoKey(c.name) === cargoKey(p.cargoName))?.name ?? p.cargoName}
                disabled={readonly}
                aria-label={t('pay.cargo')}
                title={t('pay.cargo')}
                onChange={(ev) => patch(p.key, { cargoName: ev.target.value })}
                className="input w-36 shrink-0"
              >
                <option value="">{t('pay.cargoAll')}</option>
                {p.cargoName && !cargoByName.some((c) => cargoKey(c.name) === cargoKey(p.cargoName)) ? (
                  <option value={p.cargoName}>{p.cargoName}</option>
                ) : null}
                {cargoByName.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : null}
            <Input
              data-cell={`${p.key}:note`}
              value={p.note}
              maxLength={120}
              disabled={readonly}
              placeholder={t('pay.notePh')}
              onChange={(ev) => patch(p.key, { note: ev.target.value })}
              onKeyDown={(ev) => {
                if (ev.key !== 'Enter') return;
                ev.preventDefault();
                const next = payments[i + 1];
                if (next) focusCell(`${next.key}:amount`);
                else if (canAdd) add();
              }}
              className="min-w-[10rem] flex-1"
            />
            {readonly ? null : (
              <button
                type="button"
                title={t('pay.remove')}
                aria-label={t('pay.remove')}
                onClick={() => remove(p.key)}
                className="focusable shrink-0 rounded-md p-1.5 text-muted hover:text-danger"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
        {canAdd ? (
          <div className="flex flex-wrap gap-2 pl-7 pt-1">
            <Button variant="outline" size="sm" icon={<Plus className="h-4 w-4" />} onClick={add}>
              {t('pay.add')}
            </Button>
            {pay.due > 0 ? (
              <Button variant="soft" size="sm" icon={<Check className="h-4 w-4" />} onClick={payRest}>
                {t('pay.payRest')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {multi ? (
        <div className="mt-4 overflow-hidden rounded-xl border border-line">
          <p className="border-b border-line bg-surface-2/60 px-3 py-2 text-xs font-semibold text-muted">{t('pay.byCargo')}</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-2xs text-muted">
                <th className="px-3 py-1.5 text-left font-medium">{t('pay.colCargo')}</th>
                <th className="px-3 py-1.5 text-right font-medium">{t('pay.colTotal')}</th>
                <th className="px-3 py-1.5 text-right font-medium">{t('pay.colPaid')}</th>
                <th className="px-3 py-1.5 text-right font-medium">{t('pay.colDue')}</th>
              </tr>
            </thead>
            <tbody>
              {cargoByName.map((c) => (
                <tr key={c.name} className="border-t border-line/60">
                  <td className="px-3 py-1.5 font-medium text-ink">{c.name}</td>
                  <td className="tnum px-3 py-1.5 text-right text-ink-soft">{f.num(c.total)}</td>
                  <td className="tnum px-3 py-1.5 text-right text-ink-soft">{f.num(c.paid)}</td>
                  <td className={cn('tnum px-3 py-1.5 text-right font-semibold', c.due > 0 ? 'text-danger' : 'text-brand-ink')}>
                    {f.num(c.due)}
                  </td>
                </tr>
              ))}
              {unassigned > 0 ? (
                <tr className="border-t border-line/60 text-muted">
                  <td className="px-3 py-1.5">{t('pay.unassigned')}</td>
                  <td />
                  <td className="tnum px-3 py-1.5 text-right">{f.num(unassigned)}</td>
                  <td />
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}
    </Modal>
  );
}

function NewOptionModal({
  kind,
  open,
  onClose,
  onAdd,
}: {
  kind: 'platform' | 'cargo';
  open: boolean;
  onClose: () => void;
  onAdd: (name: string) => void;
}) {
  const t = useT('batches');
  const tc = useT('common');
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const platform = kind === 'platform';

  // Ro'yxat yopilgach brauzer fokusni <select>ga qaytaradi va autoFocus'ni
  // bosib ketadi — shunda yozilgan matn jadvaldagi katakka tushardi
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  const close = () => {
    setName('');
    onClose();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = platform ? normalizeBatchPlatform(name) : name.trim();
    if (!v) return;
    onAdd(v);
    setName('');
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={t(platform ? 'platform.newTitle' : 'cargo.newTitle')}
      description={t('cargo.newHint')}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            {tc('btn.cancel')}
          </Button>
          <Button type="submit" form="batch-option-new" disabled={!name.trim()}>
            {t('cargo.add')}
          </Button>
        </div>
      }
    >
      <form id="batch-option-new" onSubmit={submit}>
        <Input
          ref={inputRef}
          autoFocus
          value={name}
          maxLength={platform ? BATCH_PLATFORM_MAX_LENGTH : 60}
          aria-label={t(platform ? 'th.platform' : 'th.cargoName')}
          placeholder={platform ? 'AliExpress' : 'TEZ-TEZ'}
          onChange={(e) => setName(e.target.value)}
        />
      </form>
    </Modal>
  );
}

function SaveIndicator({
  state,
  onRetry,
  onReload,
}: {
  state: SaveState;
  onRetry: () => void;
  onReload: () => void;
}) {
  const t = useT('batches');
  if (state === 'idle') return null;
  if (state === 'conflict')
    return (
      <span className="flex items-center gap-2 text-sm font-medium text-danger-ink">
        <AlertTriangle className="h-4 w-4" />
        {t('save.conflict')}
        <Button variant="outline" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={onReload}>
          {t('save.reload')}
        </Button>
      </span>
    );
  if (state === 'error')
    return (
      <span className="flex items-center gap-2 text-sm font-medium text-danger-ink">
        <AlertTriangle className="h-4 w-4" />
        {t('save.error')}
        <Button variant="outline" size="sm" onClick={onRetry}>
          {t('save.retry')}
        </Button>
      </span>
    );
  return (
    <span className="flex items-center gap-1.5 text-sm text-muted" aria-live="polite">
      {state === 'saving' ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : state === 'saved' ? (
        <Check className="h-4 w-4 text-brand" />
      ) : (
        <span className="h-2 w-2 rounded-full bg-warn" />
      )}
      {t(`save.${state}`)}
    </span>
  );
}

// ─────────────────────────── Sahifa ───────────────────────────

/**
 * Har bir partiya o'z holati bilan ochiladi: bir partiyadan boshqasiga
 * o'tganda saqlanmagan o'zgarish boshqa partiyaga yozilib ketmasligi uchun.
 */
export default function BatchDetailRoute() {
  const { id = '' } = useParams<{ id: string }>();
  return <BatchDetail key={id} id={id} />;
}

function BatchDetail({ id }: { id: string }) {
  const t = useT('batches');
  const f = useFormat();
  // Og'irlik keraklicha kasr bilan: "12", "2,5", "0,35" — "2,50" emas
  const kgText = (v: number) => {
    const digits = [0, 1, 2].find((d) => Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6) ?? 2;
    return f.num(v, digits);
  };
  const qc = useQueryClient();
  const canEdit = useSession((st) => st.me?.company?.role !== 'viewer');

  const { data, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['batch', id],
    queryFn: () => api.get<BatchDetailData>(`/batches/${id}`),
    enabled: Boolean(id),
    // Keshdagi nusxa boshqa qurilmada o'zgargan bo'lishi mumkin — har ochilishda yangisi
    refetchOnMount: 'always',
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 1,
  });

  const [draft, setDraft] = useState<Draft | null>(null);
  const [addedCargo, setAddedCargo] = useState<string[]>([]);
  const [newOption, setNewOption] = useState<{ kind: 'cargo' | 'platform'; key: string } | null>(null);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [paymentsOpen, setPaymentsOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [rateLoading, setRateLoading] = useState(false);

  // Serverdan kelgan partiya faqat bir marta formaga o'tadi — keyingi
  // saqlash javoblari yozayotgan foydalanuvchining kursorini buzmasligi kerak
  useEffect(() => {
    if (data && !draft && !isFetching) {
      serverVersion.current = data.updatedAt;
      setDraft(toDraft(data));
    }
  }, [data, draft, isFetching]);

  // ── Avtomatik saqlash ──
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const version = useRef(0);
  const savedVersion = useRef(0);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const lastName = useRef('');
  /**
   * Sahifa ko'rgan server versiyasi. Saqlashda yuboriladi: partiya boshqa
   * oynada o'zgargan bo'lsa server rad etadi — eski holat yangisini
   * ustidan yozib, qatorlarni o'chirib yubormaydi.
   */
  const serverVersion = useRef<string | null>(null);
  /** Konflikt bo'ldi — sahifa yangilanmaguncha qayta saqlanmaydi */
  const conflicted = useRef(false);
  if (data && !lastName.current) lastName.current = data.name;

  const flush = useCallback(() => {
    chain.current = chain.current.then(async () => {
      const d = draftRef.current;
      const v = version.current;
      if (!d || v === savedVersion.current || !(d.rate > 0) || conflicted.current) return;
      setSaveState('saving');
      try {
        const name = d.name.trim() || lastName.current;
        const saved = await api.put<BatchDetailData>(`/batches/${d.id}`, {
          name,
          rate: d.rate,
          extra: d.extra,
          extras: d.extras
            .filter((e) => !isBlankExtra(e))
            .map((e) => ({ name: e.name.trim(), amount: e.amount, kind: e.kind ?? 'other' })),
          payments: d.payments
            .filter((p) => !isBlankPayment(p))
            .map((p) => ({ date: p.date || null, amount: p.amount, cargoName: p.cargoName, note: p.note.trim() })),
          items: d.rows.filter((r) => !isBlank(r)).map(({ key: _key, ...item }) => item),
          expectedUpdatedAt: serverVersion.current ?? undefined,
        });
        serverVersion.current = saved.updatedAt;
        lastName.current = saved.name;
        savedVersion.current = v;
        /*
         * «Uzum uchun» belgisi jadval saqlanishidan alohida yoziladi (PUT /:id/uzum): javob belgi
         * bosilishidan oldin o'qilgan bo'lishi mumkin — keshdagi qiymat saqlanadi, aks holda belgi
         * eski holatiga qaytib ko'rinardi. Belgi yozilgach u o'zi partiyani qayta so'raydi.
         */
        qc.setQueryData<BatchDetailData>(['batch', d.id], (prev) => (prev ? { ...saved, forUzum: prev.forUzum } : saved));
        void qc.invalidateQueries({ queryKey: ['batches'] });
        setSaveState(version.current === v ? 'saved' : 'pending');
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          conflicted.current = true;
          setSaveState('conflict');
          toast.error(t('save.conflict'), err.message);
          return;
        }
        setSaveState('error');
        if (err instanceof ApiError) toast.error(t('save.error'), err.message);
      }
    });
    return chain.current;
  }, [qc, t]);

  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (tick === 0) return;
    const timer = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [tick, flush]);

  // Sahifadan chiqishda kutilayotgan o'zgarish yo'qolmasin
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      // Konfliktda saqlab bo'lmaydi — "Yangilash" bosilganda ogohlantirish chiqmasin
      if (version.current !== savedVersion.current && !conflicted.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      if (version.current !== savedVersion.current) void flush();
    };
  }, [flush]);

  const edit = useCallback(
    (fn: (d: Draft) => Draft) => {
      if (!canEdit) return;
      setDraft((d) => (d ? fn(d) : d));
      version.current += 1;
      setSaveState('pending');
      setTick((n) => n + 1);
    },
    [canEdit],
  );

  /** Tafsilot o'zgarsa jami xarajat doim uning yig'indisi bo'ladi */
  const setExtras = (fn: (list: ExtraRow[]) => ExtraRow[]) =>
    edit((d) => {
      const extras = fn(d.extras);
      return { ...d, extras, extra: sumExtras(extras) };
    });

  const openExtras = () => {
    const d = draftRef.current;
    // Tafsilot hali yo'q — oldin yozilgan summa birinchi qatorga o'tadi, izohini yozish qoladi
    if (d && canEdit && d.extras.length === 0)
      setExtras(() => [{ key: newKey(), name: '', amount: d.extra, kind: 'other' }]);
    setExtrasOpen(true);
  };

  const closeExtras = () => {
    setExtrasOpen(false);
    if (draftRef.current?.extras.some(isBlankExtra))
      edit((d) => ({ ...d, extras: d.extras.filter((e) => !isBlankExtra(e)) }));
  };

  const setPayments = (fn: (list: PaymentRow[]) => PaymentRow[]) => edit((d) => ({ ...d, payments: fn(d.payments) }));
  /*
   * Bo'sh qator saqlanmaydi, shuning uchun uni qo'shish va olib tashlash versiyani
   * oshirmaydi: oynani ochib-yopishning o'zi saqlash yubormasin (boshqa oynada
   * soxta "boshqa joyda o'zgargan" chiqardi).
   */
  const openPayments = () => {
    // Hali to'lov yo'q — bugungi sana bilan bo'sh qator, summasini yozish qoladi
    if (canEdit && draftRef.current?.payments.length === 0) setDraft((d) => (d ? { ...d, payments: [blankPayment()] } : d));
    setPaymentsOpen(true);
  };
  const closePayments = () => {
    setPaymentsOpen(false);
    if (draftRef.current?.payments.some(isBlankPayment))
      setDraft((d) => (d ? { ...d, payments: d.payments.filter((p) => !isBlankPayment(p)) } : d));
  };

  const patchRow = (key: string, p: Partial<BatchItemInput>) =>
    edit((d) => ({ ...d, rows: d.rows.map((r) => (r.key === key ? { ...r, ...p } : r)) }));

  /** Sarlavhadagi belgi: hamma qatorga qo'shimcha xarajat bo'linsin (true) yoki hech biriga (false) */
  const setAllExtra = (include: boolean) => {
    // Bo'sh qatorlar doim "bo'linadi": unga keyin yozilgan tovar jimgina chiqarilgan bo'lib qolmasin
    const want = (r: Row) => !include && !isBlank(r);
    if (draftRef.current?.rows.every((r) => r.extraExcluded === want(r))) return;
    edit((d) => ({ ...d, rows: d.rows.map((r) => (r.extraExcluded === want(r) ? r : { ...r, extraExcluded: want(r) })) }));
  };

  /** Sarlavhadagi belgi: hamma tovarning cargo puli to'langan (true) yoki hech birining (false) */
  const setAllPaid = (paid: boolean) => {
    // Bo'sh qator belgilanmaydi: unga keyin yozilgan tovar jimgina "to'langan" bo'lib qolmasin
    const want = (r: Row) => paid && !isBlank(r);
    if (draftRef.current?.rows.every((r) => r.cargoPaid === want(r))) return;
    edit((d) => ({ ...d, rows: d.rows.map((r) => (r.cargoPaid === want(r) ? r : { ...r, cargoPaid: want(r) })) }));
  };

  const canAdd = (draft?.rows.length ?? 0) < BATCH_MAX_ITEMS;
  const addRow = () => {
    if (!canAdd) {
      toast.warning(t('rows.limit', { n: BATCH_MAX_ITEMS }));
      return;
    }
    edit((d) => ({ ...d, rows: [...d.rows, blankRow(d.rows[d.rows.length - 1])] }));
  };

  /*
   * Qator tartibi. Butun partiya bitta PUT bilan saqlanadi va qator o'rni
   * massivdagi tartibidan olinadi — shuning uchun ko'chirish oddiy tahrir:
   * avtomatik saqlash uni ham yozadi. `focusCol` berilsa (klaviatura bilan
   * ko'chirilganda) fokus o'sha katakda qator bilan birga ketadi.
   */
  const moveRow = (from: number, to: number, focusCol?: string) => {
    const count = draftRef.current?.rows.length ?? 0;
    if (from === to || from < 0 || to < 0 || from >= count || to >= count) return;
    if (focusCol) pendingFocus.current = `${to}:${focusCol}`;
    edit((d) => {
      const rows = [...d.rows];
      const [row] = rows.splice(from, 1);
      rows.splice(to, 0, row);
      return { ...d, rows };
    });
  };
  const drag = useDragReorder(moveRow);
  /*
   * O'chirilgan qator 5 soniya davomida qaytariladi. Avtomatik saqlash
   * o'chirishni darhol yozadi, "Qaytarish" esa qatorni o'sha joyiga qo'yib
   * yana saqlaydi — sahifadan chiqib ketilsa ham holat to'g'ri qoladi.
   */
  const [undo, setUndo] = useState<{ row: Row; index: number; stamp: number } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const removeRow = (key: string) => {
    const rows = draftRef.current?.rows ?? [];
    const index = rows.findIndex((r) => r.key === key);
    const removed = index >= 0 ? rows[index] : undefined;
    edit((d) => {
      const rest = d.rows.filter((r) => r.key !== key);
      return { ...d, rows: rest.length ? rest : [blankRow(d.rows[0])] };
    });
    // Bo'sh qatorni qaytarishning ma'nosi yo'q
    if (removed && !isBlank(removed)) setUndo({ row: removed, index, stamp: Date.now() });
  };

  const undoRemove = () => {
    if (!undo) return;
    const { row, index } = undo;
    edit((d) => {
      // Oxirgi qator o'chirilganda o'rniga qo'yilgan bo'sh qator olib tashlanadi
      const rows = d.rows.length === 1 && isBlank(d.rows[0]) ? [] : [...d.rows];
      rows.splice(Math.min(index, rows.length), 0, row);
      return { ...d, rows };
    });
    setUndo(null);
  };

  // ── Klaviatura: Enter — pastga, oxirgi qatorda yangi qator ──
  const tableRef = useRef<HTMLTableElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const focusCell = (cell: string) =>
    tableRef.current?.querySelector<HTMLElement>(`[data-cell="${cell}"]`)?.focus();

  const onCellKey = (rowIdx: number, col: string) => (e: KeyboardEvent<HTMLElement>) => {
    // Alt+↑/↓ — qatorni ko'chirish; fokus o'sha katakda qoladi
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && canEdit) {
      e.preventDefault();
      moveRow(rowIdx, e.key === 'ArrowUp' ? rowIdx - 1 : rowIdx + 1, col);
      return;
    }
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || !draft) return;
    e.preventDefault();
    const next = e.shiftKey ? rowIdx - 1 : rowIdx + 1;
    if (next < 0) return;
    if (next < draft.rows.length) {
      focusCell(`${next}:${col}`);
    } else if (canEdit && canAdd) {
      pendingFocus.current = `${next}:${col}`;
      addRow();
    }
  };

  const rowCount = draft?.rows.length ?? 0;
  useEffect(() => {
    if (!pendingFocus.current) return;
    focusCell(pendingFocus.current);
    pendingFocus.current = null;
  }, [rowCount]);

  const applyCbuRate = async () => {
    setRateLoading(true);
    try {
      const r = await qc.fetchQuery({
        queryKey: ['batches-rate'],
        queryFn: () => api.get<BatchRate>('/batches/rate'),
        staleTime: 30 * 60_000,
      });
      const rate = Math.round(r.rate * 100) / 100;
      edit((d) => ({ ...d, rate }));
    } catch (err) {
      toast.error(t('save.error'), err instanceof Error ? err.message : undefined);
    } finally {
      setRateLoading(false);
    }
  };

  // ── Hisob ──
  const calc = useMemo(() => (draft ? calcBatch(draft.rate, draft.extra, draft.rows) : null), [draft]);
  // Soni bor-u kg yo'q qatorlar: ulush ularga tushmaydi, kg kiritilguncha boshqa qatorlar ko'tarib turadi
  const missingKg =
    draft && calc
      ? calc.rows.filter((res, i) => draft.rows[i].qty >= 1 && res.unitCostFull === null && res.extraShare === 0).length
      : 0;
  const cargoSplit = useMemo(() => {
    const split = { avia: 0, avto: 0 };
    draft?.rows.forEach((r) => (split[r.delivery] += Math.round(r.cargoCost || 0)));
    return split;
  }, [draft]);
  const filledCount = draft?.rows.filter((r) => !isBlank(r)).length ?? 0;
  // Qo'shimcha xarajatdan chiqarilgan qatorlar (bo'sh qatorlar hisobga olinmaydi)
  const excludedCount = draft?.rows.filter((r) => !isBlank(r) && r.extraExcluded).length ?? 0;
  const allExcluded = filledCount > 0 && excludedCount === filledCount;
  // Xarajat bo'linadigan qatorlardagi dona: chiqarilganlarniki o'rtachaga kirmaydi
  const takenQty = draft?.rows.reduce((a, r) => a + (r.extraExcluded ? 0 : Math.max(0, Math.floor(r.qty || 0))), 0) ?? 0;

  const platformOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const name of [...BATCH_PLATFORMS, ...(data?.platformNames ?? [])]) names.set(name.toLowerCase(), name);
    // Yangi platformani avtomatik saqlash tugashidan oldin ham boshqa qatorda tanlash mumkin.
    draft?.rows.forEach(({ platform }) => {
      if (platform && !names.has(platform.toLowerCase())) names.set(platform.toLowerCase(), platform);
    });
    return names;
  }, [data?.platformNames, draft]);

  const cargoOptions = useMemo(() => {
    const set = new Set<string>([...(data?.cargoNames ?? []), ...addedCargo]);
    draft?.rows.forEach((r) => r.cargoName && set.add(r.cargoName));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [data?.cargoNames, addedCargo, draft]);

  const notFound = isError && error instanceof ApiError && error.status === 404;
  const readonly = !canEdit;
  // Uzum uchunmi — server javobidan (jadval qoralamasida emas: belgi alohida saqlanadi); eski javobda yo'q — ha
  const personal = data?.personal === true;
  const forUzum = !personal && data?.forUzum !== false;
  const filledExtras = draft?.extras.filter((e) => !isBlankExtra(e)) ?? [];
  // Cargo puli to'langan deb belgilangan tovarlar (bo'sh qatorlar hisobga olinmaydi, ularning cargosi 0)
  const paidCount = draft?.rows.filter((r) => !isBlank(r) && r.cargoPaid).length ?? 0;
  const allPaid = filledCount > 0 && paidCount === filledCount;
  const paidRowsSum = draft ? cargoPaidRows(draft.rows) : 0;
  // Cargo to'lovi: jadvaldagi cargo jami, belgilangan tovarlar va yozilgan to'lovlar
  const pay =
    draft && calc
      ? cargoPayment(calc.totals.cargoUzs, draft.payments, data ? cargoPayTracked(data.createdAt) : true, paidRowsSum)
      : null;
  // Bo'sh qator oldingi qatordan kargo nomini oladi — u "ikkinchi kargo" bo'lib ko'rinmasin
  const byCargo = useMemo(
    () => (draft ? cargoPaymentsByCargo(draft.rows.filter((r) => !isBlank(r)), draft.payments) : null),
    [draft],
  );

  const back = (
    <Link to={personal ? '/batches?tab=my' : '/batches'} className="focusable mb-3 inline-flex items-center gap-1.5 rounded-lg text-sm text-muted hover:text-ink">
      <ArrowLeft className="h-4 w-4" />
      {personal ? 'MY' : t('back')}
    </Link>
  );

  if (notFound || (isError && !draft)) {
    return (
      <>
        {back}
        <Card>
          {notFound ? (
            <EmptyState icon={<Boxes className="h-6 w-6" />} title={t('notFound')} />
          ) : (
            <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => void refetch()} />
          )}
        </Card>
      </>
    );
  }

  if (!draft || !calc) {
    return (
      <>
        {back}
        <Skeleton className="mb-5 h-[92px] w-full" />
        <div className="space-y-5">
          <Skeleton className="h-[88px] w-full" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-[118px] w-full" />
            ))}
          </div>
          <Card className="p-5">
            <SkeletonRows rows={6} />
          </Card>
        </div>
      </>
    );
  }

  /*
   * Ustunlar tor: uzun sarlavha joy yetmasa ikki qatorga o'tadi ("Umumiy / (so'm)"),
   * raqamlar esa hech qachon bo'linmaydi (qatorlarda whitespace-nowrap). Shunda
   * jadval 1920 ekranga (yon panel ochiq) gorizontal scrollsiz sig'adi (2026-11-05).
   */
  const th = 'table-head border-b border-line py-3';
  const thWide = cn(th, 'px-3');
  /** Tor raqam ustunlari — kataklari bilan bir xil chekka (px-2) */
  const thTight = cn(th, 'px-2');

  return (
    <>
      {back}
      <PageHeader
        icon={<Boxes className="h-5 w-5" />}
        title={draft.name.trim() || lastName.current}
        description={t('subtitle')}
        badge={readonly ? <Badge tone="muted">{t('readonly')}</Badge> : undefined}
        actions={
          <SaveIndicator state={saveState} onRetry={() => void flush()} onReload={() => window.location.reload()} />
        }
      />

      <PlanGate feature="cost_price">
        <div className="space-y-5">
          {/* ── Partiya sozlamalari ── */}
          <Card className="grid gap-4 p-5 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <label className="block min-w-0">
                <span className="label">{t('f.name')}</span>
                <Input
                  value={draft.name}
                  maxLength={80}
                  disabled={readonly}
                  onChange={(e) => {
                    const name = e.target.value;
                    edit((d) => ({ ...d, name }));
                  }}
                />
              </label>
              {/* Uzum uchunmi — jadval saqlanishidan alohida, darhol yoziladi */}
              {!personal && (
                <ForUzumToggle id={draft.id} name={draft.name} forUzum={forUzum} canEdit={canEdit} withHint className="mt-2" />
              )}
            </div>
            <div className="min-w-0">
              <span className="label">{t('f.rate')}</span>
              <div className="flex items-stretch gap-2">
                <div className="relative min-w-0 flex-1">
                  <NumCell
                    cell="rate"
                    value={draft.rate}
                    digits={2}
                    disabled={readonly}
                    onChange={(rate) => edit((d) => ({ ...d, rate }))}
                    className={cn('input pr-12', !(draft.rate > 0) && 'border-danger/60')}
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted">
                    {t('sum')}
                  </span>
                </div>
                {canEdit ? (
                  <Button
                    variant="outline"
                    className="shrink-0 px-3"
                    title={t('rate.cbuHint')}
                    loading={rateLoading}
                    icon={<Landmark className="h-4 w-4" />}
                    onClick={() => void applyCbuRate()}
                  >
                    {t('rate.cbu')}
                  </Button>
                ) : null}
              </div>
            </div>
            <div className="min-w-0">
              <span className="label">{t('f.extra')}</span>
              <div className="relative">
                {filledExtras.length ? (
                  // Tafsilot bor — summa undan hisoblanadi, bosilsa tafsilot ochiladi
                  <button
                    type="button"
                    title={t('extras.edit')}
                    onClick={openExtras}
                    className="input tnum pr-12 text-right"
                  >
                    {f.num(draft.extra)}
                  </button>
                ) : (
                  <NumCell
                    cell="extra"
                    value={draft.extra}
                    integer
                    disabled={readonly}
                    onChange={(extra) => edit((d) => ({ ...d, extra }))}
                    className="input pr-12"
                  />
                )}
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted">
                  {t('sum')}
                </span>
              </div>
              {filledExtras.length || canEdit ? (
                <button
                  type="button"
                  onClick={openExtras}
                  className="focusable mt-1 flex max-w-full items-center gap-1.5 rounded text-left text-xs font-medium text-brand-ink hover:underline"
                >
                  <NotebookPen className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {filledExtras.length
                      ? t('extras.summary', {
                          n: filledExtras.length,
                          names: filledExtras.map((e) => e.name.trim() || t('extras.noName')).join(', '),
                        })
                      : t('extras.open')}
                  </span>
                </button>
              ) : (
                <span className="mt-1 block text-xs text-muted">{t('f.extraHint')}</span>
              )}
            </div>
          </Card>

          {/*
            ── Jamlar: tannarx qanday yig'ildi ──
            Ilgari beshta alohida kartochka edi va o'rta ekranda uch qatorga
            tushib, jadvalni pastga surardi. Partiyaning mohiyati — tenglama:
            tovarlar + cargo + qo'shimcha = umumiy. Shu bir qatorda.
          */}
          <Card className="p-5 sm:p-6">
            <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1.2fr)] lg:items-start">
              <SumTerm
                dot="bg-info"
                label={t('kpi.goods')}
                value={f.num(calc.totals.goodsUzs)}
                hint={t('kpi.goodsHint', { cny: f.num(calc.totals.priceCny, 2), rate: f.num(draft.rate, 2) })}
              />
              <SumOp>+</SumOp>
              <SumTerm
                dot="bg-warn"
                label={t('kpi.cargo')}
                value={f.num(calc.totals.cargoUzs)}
                hint={
                  calc.totals.weightKg > 0
                    ? t('kpi.cargoHintKg', {
                        avia: f.num(cargoSplit.avia),
                        avto: f.num(cargoSplit.avto),
                        kg: kgText(calc.totals.weightKg),
                      })
                    : t('kpi.cargoHint', { avia: f.num(cargoSplit.avia), avto: f.num(cargoSplit.avto) })
                }
              >
                {pay ? <PayLine pay={pay} canEdit={canEdit} onOpen={openPayments} /> : null}
              </SumTerm>
              <SumOp>+</SumOp>
              <SumTerm
                dot="bg-[rgb(var(--c-slate))]"
                label={t('kpi.extra')}
                value={f.num(calc.totals.extra)}
                hint={
                  calc.totals.extra <= 0
                    ? t('f.extraHint')
                    : allExcluded
                      ? t('kpi.extraAllExcluded')
                      : // Chiqarilganlar soni boshqa izoh oldidan: "kg yo'q" bo'lsa ham ko'rinib tursin
                        [
                          excludedCount > 0 ? t('kpi.extraExcluded', { n: excludedCount }) : null,
                          missingKg > 0
                            ? t('kpi.extraMissingKg', { n: missingKg })
                            : takenQty > 0
                              ? t('kpi.extraPerUnit', { sum: f.num(calc.totals.extraPerUnit) })
                              : t('kpi.extraNoQty'),
                        ]
                          .filter(Boolean)
                          .join(' · ')
                }
              />
              <SumOp>=</SumOp>
              <SumTerm
                strong
                dot="bg-brand"
                label={t('kpi.total')}
                value={f.num(calc.totals.total)}
                hint={
                  calc.totals.qty > 0
                    ? t('kpi.totalHintQty', { n: filledCount, qty: f.num(calc.totals.qty) })
                    : t('kpi.totalHint', { n: filledCount })
                }
              />
            </div>

            {calc.totals.total > 0 ? (
              <div aria-hidden className="mt-6 flex h-2.5 w-full gap-1">
                {(
                  [
                    [calc.totals.goodsUzs, 'bg-info'],
                    [calc.totals.cargoUzs, 'bg-warn'],
                    [calc.totals.extra, 'bg-[rgb(var(--c-slate))]'],
                  ] as const
                )
                  .filter(([v]) => v > 0)
                  .map(([v, fill], i) => (
                    <div
                      key={fill}
                      className={cn('h-full min-w-[6px] origin-left animate-grow-x rounded-full', fill)}
                      style={{ flex: `${v / calc.totals.total} 1 0%`, animationDelay: `${100 + i * 120}ms` }}
                    />
                  ))}
              </div>
            ) : null}

            {/* Partiya qayerda va sof foyda — bitta qator; batafsili «Partiya foydasi» sahifasida */}
            {forUzum ? (
              <ProfitLink batchId={draft.id} pending={saveState === 'pending' || saveState === 'saving'} />
            ) : !personal ? (
              <p className="mt-6 border-t border-line pt-4 text-sm text-muted">{t('uzum.offNote')}</p>
            ) : null}
          </Card>

          {/* ── Jadval ── */}
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              {/*
                Kengliklar Onest shriftida o'lchab tanlangan (2026-11-05): 7 xonali summa ("1 234 567"),
                4 xonali reys va "123,45" kg sig'adi; Nomi qolgan joyni oladi. Jami qatoridagi katta
                summa sig'masa, o'sha ustun o'zi kengayadi (whitespace-nowrap) — joyni Nomi beradi.
              */}
              <table ref={tableRef} className="w-full min-w-[1550px] border-collapse text-sm">
                <colgroup>
                  <col className="w-9" />
                  <col />
                  <col className="w-[120px]" />
                  <col className="w-[92px]" />
                  <col className="w-[60px]" />
                  <col className="w-[80px]" />
                  <col className="w-[92px]" />
                  <col className="w-[124px]" />
                  <col className="w-[128px]" />
                  <col className="w-[56px]" />
                  <col className="w-[70px]" />
                  <col className="w-[92px]" />
                  <col className="w-[84px]" />
                  <col className="w-[92px]" />
                  <col className="w-[80px]" />
                  <col className="w-[124px]" />
                  <col className={canEdit ? 'w-12' : 'w-0'} />
                </colgroup>
                <thead>
                  <tr>
                    <th className={cn(thTight, 'text-center')}>{t('th.no')}</th>
                    <th className={cn(thWide, 'text-left')}>{t('th.name')}</th>
                    <th className={cn(thTight, 'text-left')}>{t('th.platform')}</th>
                    <th className={cn(thWide, 'text-left')}>{t('th.track')}</th>
                    <th className={cn(thTight, 'text-right')}>{t('th.qty')}</th>
                    <th className={cn(thTight, 'text-right')} title={t('th.cnyHint')}>
                      {t('th.cny')}
                    </th>
                    <th className={cn(thTight, 'text-right')}>{t('th.uzs')}</th>
                    <th className={cn(thWide, 'text-left')}>{t('th.cargoName')}</th>
                    <th className={cn(thWide, 'text-center')}>{t('th.delivery')}</th>
                    <th className={cn(thTight, 'text-left')} title={t('th.tripHint')}>
                      {t('th.trip')}
                    </th>
                    <th className={cn(thTight, 'text-right')}>{t('th.kg')}</th>
                    <th className={cn(thTight, 'text-right')}>{t('th.cargo')}</th>
                    <th className={cn(thTight, 'text-center')} title={t('th.paidHint')}>
                      {/* Tor ustun: belgi sarlavha ostida — qatorlardagi belgilar bilan bir chiziqda */}
                      <span className="inline-flex flex-col items-center gap-1">
                        {t('th.paid')}
                        {canEdit ? (
                          <input
                            type="checkbox"
                            checked={allPaid}
                            // Bir qismi belgilangan — chiziqcha; bosilsa hammasi to'langan bo'ladi
                            ref={(el) => {
                              if (el) el.indeterminate = paidCount > 0 && !allPaid;
                            }}
                            onChange={() => setAllPaid(!allPaid)}
                            title={t('paid.toggleAll')}
                            aria-label={t('paid.toggleAll')}
                            className="h-4 w-4 shrink-0 cursor-pointer rounded border-line bg-surface-2 accent-brand"
                          />
                        ) : null}
                      </span>
                    </th>
                    <th className={cn(thTight, 'text-right')}>{t('th.total')}</th>
                    <th className={cn(thTight, 'text-right')} title={t('th.unitHint')}>
                      {t('th.unit')}
                    </th>
                    <th className={cn(thTight, 'text-right')} title={t('th.unitFullHint')}>
                      <span className="inline-flex items-center gap-1.5">
                        {canEdit ? (
                          <input
                            type="checkbox"
                            checked={excludedCount === 0}
                            // Bir qismi chiqarilgan — chiziqcha; bosilsa hammasi qaytadi
                            ref={(el) => {
                              if (el) el.indeterminate = excludedCount > 0 && !allExcluded;
                            }}
                            onChange={() => setAllExtra(excludedCount > 0)}
                            title={t('extra.toggleAll')}
                            aria-label={t('extra.toggleAll')}
                            className="h-4 w-4 shrink-0 cursor-pointer rounded border-line bg-surface-2 accent-brand"
                          />
                        ) : null}
                        {/* Joy yetmasa ikki qator: "Xarajat bilan / 1 dona" */}
                        <span className="text-right">{t('th.unitFull')}</span>
                      </span>
                    </th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {draft.rows.map((r, i) => {
                    const res = calc.rows[i];
                    return (
                      <tr
                        key={r.key}
                        {...(canEdit ? drag.rowProps(i) : {})}
                        className={cn(
                          // Raqam hech qachon ikki qatorga bo'linmaydi ("1 612 / 432") — ustun tor bo'lsa ham
                          'group whitespace-nowrap border-b border-line/70',
                          drag.dragging === i && 'opacity-50',
                          dropLine(drag.dropPosition(i)),
                        )}
                      >
                        <td className="px-1 py-2.5 text-center text-muted">
                          {canEdit ? (
                            // Raqam — tutqich: ustiga kelganda belgi chiqadi, sudralsa qator ko'chadi
                            <span
                              {...drag.handleProps(i)}
                              title={t('row.drag')}
                              className="relative mx-auto flex h-7 w-7 cursor-grab items-center justify-center rounded-md hover:bg-surface-3 active:cursor-grabbing"
                            >
                              <span className="tnum transition-opacity group-hover:opacity-0">{i + 1}</span>
                              <GripVertical className="absolute h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100" />
                            </span>
                          ) : (
                            <span className="tnum">{i + 1}</span>
                          )}
                        </td>
                        <td className={cn(EDITABLE_TD, 'relative')}>
                          <input
                            data-cell={`${i}:name`}
                            value={r.name}
                            maxLength={200}
                            disabled={readonly}
                            placeholder={t('ph.name')}
                            title={r.name || undefined}
                            onChange={(e) => patchRow(r.key, { name: e.target.value })}
                            onKeyDown={onCellKey(i, 'name')}
                            className={cn(CELL_INPUT_TIGHT, 'peer font-semibold', r.name && '[&:not(:focus)]:text-transparent')}
                          />
                          {/* Torroq nom ustunida ikki qator ko‘rinadi. Tahrirlashda oddiy input ishlaydi. */}
                          {r.name && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-2 top-1/2 line-clamp-2 -translate-y-1/2 whitespace-normal break-words text-sm font-semibold leading-[18px] text-ink peer-focus:hidden"
                            >
                              {r.name}
                            </span>
                          )}
                        </td>
                        <td className={cn(EDITABLE_TD, 'relative')}>
                          <select
                            data-cell={`${i}:platform`}
                            aria-label={`${t('th.platform')} · ${r.name || i + 1}`}
                            value={platformOptions.get(r.platform.toLowerCase()) ?? ''}
                            title={r.platform || undefined}
                            disabled={readonly}
                            onChange={(e) => {
                              if (e.target.value === NEW_PLATFORM) setNewOption({ kind: 'platform', key: r.key });
                              else patchRow(r.key, { platform: e.target.value });
                            }}
                            onKeyDown={onCellKey(i, 'platform')}
                            className={cn(CELL_INPUT_TIGHT, 'cursor-pointer appearance-none truncate text-xs',
                              canEdit ? 'pr-12' : 'pr-6', !r.platform && 'text-muted')}
                          >
                            <option value="">{t('cargo.pick')}</option>
                            {Array.from(platformOptions.values(), (name) => (
                              <option key={name} value={name}>{name}</option>
                            ))}
                            {canEdit && <option value={NEW_PLATFORM}>+ {t('platform.newTitle')}…</option>}
                          </select>
                          <ChevronDown className={cn('pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted',
                            canEdit ? 'right-8' : 'right-2')} />
                          {canEdit && (
                            <button
                              type="button"
                              title={t('platform.newTitle')}
                              aria-label={`${t('platform.newTitle')} · ${r.name || i + 1}`}
                              className="focusable absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-brand-ink hover:bg-brand/15"
                              onClick={() => setNewOption({ kind: 'platform', key: r.key })}
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                        <td className={EDITABLE_TD}>
                          <input
                            data-cell={`${i}:track`}
                            value={r.trackCode}
                            maxLength={64}
                            disabled={readonly}
                            placeholder={t('ph.track')}
                            onChange={(e) => patchRow(r.key, { trackCode: e.target.value })}
                            onKeyDown={onCellKey(i, 'track')}
                            className={cn(CELL_INPUT, 'tnum')}
                          />
                        </td>
                        <td className={EDITABLE_TD}>
                          <NumCell
                            cell={`${i}:qty`}
                            value={r.qty}
                            integer
                            disabled={readonly}
                            onChange={(qty) => patchRow(r.key, { qty })}
                            onKeyDown={onCellKey(i, 'qty')}
                            className={CELL_INPUT_TIGHT}
                          />
                        </td>
                        <td className={EDITABLE_TD}>
                          <NumCell
                            cell={`${i}:cny`}
                            value={r.priceCny}
                            digits={2}
                            disabled={readonly}
                            onChange={(priceCny) => patchRow(r.key, { priceCny })}
                            onKeyDown={onCellKey(i, 'cny')}
                            className={CELL_INPUT_TIGHT}
                          />
                        </td>
                        <td className="tnum border-l border-line/60 px-2 py-2.5 text-right text-ink-soft">
                          {res.priceUzs ? f.num(res.priceUzs) : '—'}
                        </td>
                        <td className={cn(EDITABLE_TD, 'relative')}>
                          <select
                            data-cell={`${i}:cargoName`}
                            value={r.cargoName}
                            // Uzun kargo nomi katakka sig'masa — sichqoncha ustida to'liq ko'rinadi
                            title={r.cargoName || undefined}
                            disabled={readonly}
                            onChange={(e) => {
                              if (e.target.value === NEW_CARGO) setNewOption({ kind: 'cargo', key: r.key });
                              else patchRow(r.key, { cargoName: e.target.value });
                            }}
                            onKeyDown={onCellKey(i, 'cargoName')}
                            className={cn(
                              CELL_INPUT,
                              'cursor-pointer appearance-none pr-8',
                              !r.cargoName && 'text-muted',
                            )}
                          >
                            <option value="">{t('cargo.pick')}</option>
                            {cargoOptions.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                            <option value={NEW_CARGO}>{t('cargo.new')}</option>
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                        </td>
                        <td className={cn(EDITABLE_TD, 'px-1 text-center')}>
                          <div className="inline-flex rounded-lg border border-line bg-surface p-0.5" role="radiogroup" aria-label={t('th.delivery')}>
                            {DELIVERIES.map((d) => {
                              const on = r.delivery === d;
                              return (
                                <button
                                  key={d}
                                  type="button"
                                  role="radio"
                                  aria-checked={on}
                                  disabled={readonly}
                                  onClick={() => patchRow(r.key, { delivery: d })}
                                  className={cn(
                                    'focusable inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors',
                                    on
                                      ? d === 'avia'
                                        ? 'bg-info/15 text-info-ink'
                                        : 'bg-brand/15 text-brand-ink'
                                      : 'text-muted hover:text-ink',
                                  )}
                                >
                                  {d === 'avia' ? <Plane className="h-3 w-3" /> : <Truck className="h-3 w-3" />}
                                  {t(`delivery.${d}`)}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className={EDITABLE_TD}>
                          {/* Reys: bir partiya bir necha reysda kelsa, har reys alohida kuzatiladi */}
                          <input
                            data-cell={`${i}:trip`}
                            value={r.trip}
                            maxLength={30}
                            disabled={readonly}
                            placeholder={t('ph.trip')}
                            title={t('th.tripHint')}
                            onChange={(e) => patchRow(r.key, { trip: e.target.value })}
                            onKeyDown={onCellKey(i, 'trip')}
                            className={cn(CELL_INPUT_TIGHT, 'tnum')}
                          />
                        </td>
                        <td className={EDITABLE_TD}>
                          <NumCell
                            cell={`${i}:kg`}
                            value={r.weightKg}
                            format={kgText}
                            disabled={readonly}
                            onChange={(weightKg) => patchRow(r.key, { weightKg })}
                            onKeyDown={onCellKey(i, 'kg')}
                            className={CELL_INPUT_TIGHT}
                          />
                        </td>
                        <td className={EDITABLE_TD}>
                          <NumCell
                            cell={`${i}:cargo`}
                            value={r.cargoCost}
                            integer
                            disabled={readonly}
                            onChange={(cargoCost) => patchRow(r.key, { cargoCost })}
                            onKeyDown={onCellKey(i, 'cargo')}
                            className={CELL_INPUT_TIGHT}
                          />
                        </td>
                        <td
                          className={cn(
                            'border-l border-line/60 px-2 py-2.5 text-center',
                            r.cargoPaid && !isBlank(r) && 'bg-brand/5',
                          )}
                        >
                          {/* Belgilangan tovarning cargosi "to'langan"ga qo'shiladi, qolgani — to'lash kerak */}
                          {isBlank(r) ? null : canEdit ? (
                            <input
                              type="checkbox"
                              checked={r.cargoPaid}
                              onChange={(e) => patchRow(r.key, { cargoPaid: e.target.checked })}
                              title={t('row.paidToggle')}
                              aria-label={t('row.paidToggle')}
                              className="h-4 w-4 cursor-pointer rounded border-line bg-surface-2 align-middle accent-brand"
                            />
                          ) : r.cargoPaid ? (
                            <span role="img" title={t('row.paidView')} aria-label={t('row.paidView')} className="inline-flex text-brand-ink">
                              <Check className="h-4 w-4" />
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="tnum border-l border-line/60 px-2 py-2.5 text-right font-bold text-ink">
                          {res.total ? f.num(res.total) : '—'}
                        </td>
                        <td className="tnum border-l border-line/60 px-2 py-2.5 text-right font-semibold text-ink">
                          {res.unitCost !== null && res.total ? f.num(res.unitCost) : '—'}
                        </td>
                        <td
                          className={cn(
                            'tnum border-l border-line/60 px-2 py-2.5 text-right font-bold',
                            r.extraExcluded ? 'bg-surface-2/60 text-muted' : 'bg-brand/5 text-brand-ink',
                          )}
                          title={
                            r.extraExcluded
                              ? t(canEdit ? 'row.extraExcluded' : 'row.extraExcludedView')
                              : !res.total || !r.qty
                                ? undefined
                                : res.unitCostFull === null
                                  ? t('row.noKg')
                                  : calc.totals.extra > 0
                                    ? t('row.extraShare', { sum: f.num(res.extraShare) })
                                    : undefined
                          }
                        >
                          {/* Belgi chap chetda, raqam o'ngda: belgilar bir chiziqda turadi. Bo'sh qatorda belgi yo'q */}
                          <span className={cn('flex items-center gap-2', canEdit && !isBlank(r) ? 'justify-between' : 'justify-end')}>
                            {canEdit && !isBlank(r) ? (
                              <input
                                type="checkbox"
                                checked={!r.extraExcluded}
                                onChange={(e) => patchRow(r.key, { extraExcluded: !e.target.checked })}
                                title={t('row.extraToggle')}
                                aria-label={t('row.extraToggle')}
                                className="h-4 w-4 shrink-0 cursor-pointer rounded border-line bg-surface-2 accent-brand"
                              />
                            ) : null}
                            <span className="min-w-0">
                              {!res.total || !r.qty ? (
                                '—'
                              ) : res.unitCostFull === null ? (
                                <span className="text-xs font-medium text-warn-ink">{t('row.noKgShort')}</span>
                              ) : (
                                f.num(res.unitCostFull)
                              )}
                            </span>
                          </span>
                        </td>
                        <td className="p-0">
                          {canEdit ? (
                            // Surish tugmalari ustma-ust turadi, bo‘shagan joy «Nomi»ga o‘tadi.
                            <span className="grid grid-cols-2 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
                              <button
                                type="button"
                                title={t('row.moveUp')}
                                aria-label={t('row.moveUp')}
                                disabled={i === 0}
                                onClick={() => moveRow(i, i - 1)}
                                className="focusable rounded-md p-1 text-muted hover:text-ink disabled:pointer-events-none disabled:opacity-30"
                              >
                                <ChevronUp className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title={t('row.moveDown')}
                                aria-label={t('row.moveDown')}
                                disabled={i === draft.rows.length - 1}
                                onClick={() => moveRow(i, i + 1)}
                                className="focusable rounded-md p-1 text-muted hover:text-ink disabled:pointer-events-none disabled:opacity-30"
                              >
                                <ChevronDown className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title={t('row.delete')}
                                aria-label={t('row.delete')}
                                onClick={() => removeRow(r.key)}
                                className="focusable col-start-2 row-span-2 row-start-1 rounded-md p-1 text-muted hover:text-danger"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="whitespace-nowrap bg-surface-2/70 font-bold text-ink">
                    <td />
                    <td className="px-3 py-3" colSpan={3}>
                      {t('total')}
                    </td>
                    <td className="tnum px-2 py-3 text-right">{calc.totals.qty ? f.num(calc.totals.qty) : ''}</td>
                    <td className="tnum px-2 py-3 text-right">{f.num(calc.totals.priceCny, 2)}</td>
                    <td className="tnum px-2 py-3 text-right">{f.num(calc.totals.goodsUzs)}</td>
                    <td colSpan={3} />
                    <td className="tnum px-2 py-3 text-right">
                      {calc.totals.weightKg ? kgText(calc.totals.weightKg) : ''}
                    </td>
                    <td className="tnum px-2 py-3 text-right">{f.num(calc.totals.cargoUzs)}</td>
                    {/* Belgilangan tovarlar cargosining yig'indisi */}
                    <td className="tnum px-2 py-3 text-center text-brand-ink">{paidRowsSum > 0 ? f.num(paidRowsSum) : ''}</td>
                    <td className="tnum px-2 py-3 text-right text-brand-ink">
                      {f.num(calc.totals.goodsUzs + calc.totals.cargoUzs)}
                    </td>
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5">
              {canEdit ? (
                <Button variant="soft" size="sm" icon={<Plus className="h-4 w-4" />} disabled={!canAdd}
                  onClick={() => {
                    pendingFocus.current = `${rowCount}:name`;
                    addRow();
                  }}
                >
                  {t('row.add')}
                </Button>
              ) : (
                <span />
              )}
              <p className="flex items-center gap-2 text-xs text-muted">
                <span className="h-3 w-3 shrink-0 rounded border border-line bg-warn/[0.12]" />
                {t('tip')}
              </p>
            </div>
          </Card>

          {/*
            ── Sotuv va foyda ── jadvaldan PASTDA: tahrir qilinadigan jadval 1920 ga
            scrollsiz sig'adi (2026-11-05), unga ustun qo'shilmaydi. Bog'lash shu yerda.
          */}
          {/* Uzum uchun emas — foyda va bog'lash kerak emas (hisob uni umuman olmaydi) */}
          {forUzum ? (
            <ProfitCard
              batchId={draft.id}
              rows={draft.rows.filter((r) => !isBlank(r))}
              canEdit={canEdit}
              pending={saveState === 'pending' || saveState === 'saving'}
              onLink={(key, skuCodes) => patchRow(key, { skuCodes })}
            />
          ) : null}
        </div>
      </PlanGate>

      {/* Tashqi div joylashuv uchun: framer-motion transform'ni o'zi yozadi va -translate-x ni bosib ketardi */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--sq-tabbar)+1.5rem)] z-50 flex justify-center px-4">
        <AnimatePresence>
          {undo ? (
            <motion.div
              key={undo.stamp}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              transition={{ duration: 0.2 }}
              role="status"
              className="pointer-events-auto w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface shadow-pop"
            >
              <div className="flex items-center gap-3 px-4 py-3">
                <Trash2 className="h-4 w-4 shrink-0 text-muted" />
                <p className="min-w-0 flex-1 truncate text-sm text-ink">
                  {t('undo.removed', { name: undo.row.name.trim() || t('ph.name') })}
                </p>
                <Button size="sm" variant="soft" icon={<Undo2 className="h-3.5 w-3.5" />} onClick={undoRemove}>
                  {t('undo.restore')}
                </Button>
              </div>
              <motion.div
                className="h-0.5 bg-brand"
                initial={{ width: '100%' }}
                animate={{ width: '0%' }}
                transition={{ duration: UNDO_MS / 1000, ease: 'linear' }}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <ExtrasModal
        open={extrasOpen}
        onClose={closeExtras}
        extras={draft.extras}
        readonly={readonly}
        onChange={setExtras}
      />

      <PaymentsModal
        open={paymentsOpen}
        onClose={closePayments}
        payments={draft.payments}
        cargoTotal={calc?.totals.cargoUzs ?? 0}
        paidRows={paidRowsSum}
        paidRowsCount={paidCount}
        cargoByName={byCargo?.rows ?? []}
        unassigned={byCargo?.unassigned ?? 0}
        readonly={readonly}
        onChange={setPayments}
      />

      <NewOptionModal
        kind={newOption?.kind ?? 'cargo'}
        open={newOption !== null}
        onClose={() => setNewOption(null)}
        onAdd={(name) => {
          if (!newOption) return;
          if (newOption.kind === 'platform') {
            const platform = platformOptions.get(name.toLowerCase()) ?? name;
            patchRow(newOption.key, { platform });
          } else {
            setAddedCargo((list) => (list.includes(name) ? list : [...list, name]));
            patchRow(newOption.key, { cargoName: name });
          }
          setNewOption(null);
        }}
      />
    </>
  );
}
