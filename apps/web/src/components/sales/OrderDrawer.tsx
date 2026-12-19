import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Calendar, Hash, MapPin, Package, UserRound } from '@/components/icons';
import type { OrderRow } from '@savdoiq/shared';
import { Button, Drawer, ProductThumb, toast } from '@/components/ui';
import { registerNamespace, useFormat, useT } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useSession } from '@/store/session';
import { DeliveryBadge, OrderStatusBadge, SelfPurchaseBadge } from './OrderBadges';

registerNamespace('salesOrder', {
  uz: {
    title: 'Buyurtma tafsiloti',
    orderId: 'Buyurtma ID',
    date: 'Sana va vaqt',
    city: 'Shahar',
    qty: 'Miqdor',
    unit: 'dona',
    money: 'Moliyaviy tafsilot',
    sellPrice: 'Sotish narxi',
    purchasePrice: 'Xarid narxi (tannarx)',
    revenue: 'Tushum',
    commission: 'Komissiya',
    logistics: 'Logistika',
    payout: 'To‘lovga',
    netProfit: 'Sof foyda',
    margin: 'Marja',
    noCity: 'Ko‘rsatilmagan',
    noSku: 'SKU yo‘q',
    'self.title': 'O‘zim sotib oldim',
    'self.body': 'Buyurtmalar soniga kiradi, lekin tushum, foyda, marja va sotilgan donaga qo‘shilmaydi. Pul kalendari o‘zgarmaydi.',
    'self.mark': 'Belgilash',
    'self.unmark': 'Belgini olib tashlash',
    'self.marked': 'O‘z xaridi deb belgilandi',
    'self.unmarked': 'Belgi olib tashlandi',
    'self.refreshed': 'Foyda va marja qayta hisoblandi',
    'self.viewer': 'Belgini faqat egasi yoki menejer o‘zgartira oladi',
    'self.error': 'Bajarilmadi',
  },
  ru: {
    title: 'Детали заказа',
    orderId: 'ID заказа',
    date: 'Дата и время',
    city: 'Город',
    qty: 'Количество',
    unit: 'шт',
    money: 'Финансовая детализация',
    sellPrice: 'Цена продажи',
    purchasePrice: 'Закупочная цена',
    revenue: 'Выручка',
    commission: 'Комиссия',
    logistics: 'Логистика',
    payout: 'К выплате',
    netProfit: 'Чистая прибыль',
    margin: 'Маржа',
    noCity: 'Не указан',
    noSku: 'Без SKU',
    'self.title': 'Самовыкуп',
    'self.body': 'Входит в число заказов, но не в выручку, прибыль, маржу и проданные штуки. Денежный календарь не меняется.',
    'self.mark': 'Отметить',
    'self.unmark': 'Снять отметку',
    'self.marked': 'Отмечено как самовыкуп',
    'self.unmarked': 'Отметка снята',
    'self.refreshed': 'Прибыль и маржа пересчитаны',
    'self.viewer': 'Изменить может только владелец или менеджер',
    'self.error': 'Не удалось',
  },
  en: {
    title: 'Order details',
    orderId: 'Order ID',
    date: 'Date and time',
    city: 'City',
    qty: 'Quantity',
    unit: 'pcs',
    money: 'Financial breakdown',
    sellPrice: 'Selling price',
    purchasePrice: 'Purchase price',
    revenue: 'Revenue',
    commission: 'Commission',
    logistics: 'Logistics',
    payout: 'Payout',
    netProfit: 'Net profit',
    margin: 'Margin',
    noCity: 'Not specified',
    noSku: 'No SKU',
    'self.title': 'I bought this myself',
    'self.body': 'Counted in orders, but not in revenue, profit, margin or units sold. The cash calendar is unchanged.',
    'self.mark': 'Mark',
    'self.unmark': 'Remove mark',
    'self.marked': 'Marked as self-purchase',
    'self.unmarked': 'Mark removed',
    'self.refreshed': 'Profit and margin recalculated',
    'self.viewer': 'Only the owner or a manager can change this',
    'self.error': 'Failed',
  },
});

function MetaItem({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-3">
      <div className="flex items-center gap-1.5 eyebrow">
        {icon}
        {label}
      </div>
      <p className="tnum mt-1 truncate text-sm font-medium text-ink">{value}</p>
    </div>
  );
}

/*
 * Ayirmalar xarajat ranglarida (COST_COLORS bilan bir xil): komissiya —
 * binafsha (Uzum oladi), logistika — ko'k. Ilgari ikkalasi qizil edi va
 * har bir buyurtma "zarar"dek ko'rinardi; qizil endi faqat manfiy foydada.
 */
const MONEY_TONE = {
  danger: 'text-danger-ink',
  brand: 'text-brand-ink',
  violet: 'text-violet-ink',
  info: 'text-info-ink',
} as const;

function MoneyRow({
  label,
  value,
  negative,
  strong,
  tone,
}: {
  label: string;
  value: string;
  negative?: boolean;
  strong?: boolean;
  tone?: keyof typeof MONEY_TONE;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line/60 py-2.5 last:border-0">
      <span className={cn('text-sm', strong ? 'font-semibold text-ink' : 'text-muted')}>{label}</span>
      <span
        className={cn(
          'tnum text-sm',
          strong ? 'font-display text-base font-extrabold' : 'font-medium',
          tone ? MONEY_TONE[tone] : 'text-ink-soft',
        )}
      >
        {negative ? '−' : ''}
        {value}
      </span>
    </div>
  );
}

/**
 * "O'zim sotib oldim" — sotuvchi o'z tovarini narxni tushirib o'zi sotib
 * olgan bo'lsa (api services/self-purchase.ts). Belgi butun kompaniya
 * raqamlarini o'zgartiradi, shuning uchun faqat egasi va menejer qo'yadi.
 */
function SelfPurchaseCard({ order, onChange }: { order: OrderRow; onChange: (value: boolean) => void }) {
  const t = useT('salesOrder');
  const qc = useQueryClient();
  const role = useSession((st) => st.me?.company?.role);
  const canEdit = role === 'owner' || role === 'manager';

  const m = useMutation({
    mutationFn: (value: boolean) =>
      api.patch<{ id: string; selfPurchase: boolean }>(`/sales/orders/${encodeURIComponent(order.id)}/self-purchase`, {
        value,
      }),
    onSuccess: (res) => {
      onChange(res.selfPurchase);
      toast.success(res.selfPurchase ? t('self.marked') : t('self.unmarked'), t('self.refreshed'));
      // Panel, mahsulotlar, moliya, hisobotlar — hammasi shu belgiga qaraydi
      void qc.invalidateQueries();
    },
    onError: (err) => toast.error(t('self.error'), err instanceof ApiError ? err.message : undefined),
  });

  return (
    <div
      className={cn(
        'rounded-xl border p-4',
        order.selfPurchase ? 'border-warn/25 bg-warn/10' : 'border-line bg-surface-2',
      )}
    >
      <div className="flex items-start gap-3">
        <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{t('self.title')}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">{canEdit ? t('self.body') : t('self.viewer')}</p>
        </div>
        {canEdit ? (
          <Button
            size="sm"
            variant={order.selfPurchase ? 'outline' : 'primary'}
            loading={m.isPending}
            onClick={() => m.mutate(!order.selfPurchase)}
          >
            {order.selfPurchase ? t('self.unmark') : t('self.mark')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Jadval qatoriga bosilganda ochiladigan buyurtma kartochkasi */
export function OrderDrawer({ order: picked, onClose }: { order: OrderRow | null; onClose: () => void }) {
  const t = useT('salesOrder');
  const f = useFormat();
  // Jadvaldagi satr — tanlangan paytdagi nusxa; belgi o'zgarsa kartochkada darhol ko'rinsin
  const [self, setSelf] = useState<boolean | null>(null);
  useEffect(() => setSelf(null), [picked?.id]);
  const order = picked && self !== null ? { ...picked, selfPurchase: self } : picked;

  return (
    <Drawer open={Boolean(order)} onClose={onClose} title={t('title')}>
      {order ? (
        <div className="space-y-5">
          <div className="flex items-start gap-3.5">
            {/* Jadvaldagi kabi: rasm yo'q yoki havola eskirgan bo'lsa — nomning bosh harflari */}
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-line bg-surface-2">
              <ProductThumb name={order.title} imageUrl={order.imageUrl} style={{ fontSize: 20 }} />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-bold leading-snug text-ink">{order.title}</p>
              <p className="mt-0.5 text-xs text-muted">{order.sku ?? t('noSku')}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <OrderStatusBadge status={order.status} />
                <DeliveryBadge type={order.deliveryType} />
                {order.selfPurchase ? <SelfPurchaseBadge /> : null}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <MetaItem
              icon={<Hash className="h-3 w-3" />}
              label={t('orderId')}
              value={order.uzumOrderId ?? order.id}
            />
            <MetaItem
              icon={<Calendar className="h-3 w-3" />}
              label={t('date')}
              value={f.dateTime(order.orderedAt)}
            />
            <MetaItem
              icon={<MapPin className="h-3 w-3" />}
              label={t('city')}
              value={order.buyerCity ?? t('noCity')}
            />
            <MetaItem
              icon={<Package className="h-3 w-3" />}
              label={t('qty')}
              value={`${f.num(order.qty)} ${t('unit')}`}
            />
          </div>

          <SelfPurchaseCard order={order} onChange={setSelf} />

          <div className="card p-5">
            <h4 className="section-title mb-2 text-base">{t('money')}</h4>
            <MoneyRow label={t('sellPrice')} value={f.money(order.sellPrice)} />
            <MoneyRow label={t('purchasePrice')} value={f.money(order.purchasePrice)} />
            <MoneyRow label={t('revenue')} value={f.money(order.revenue)} />
            <MoneyRow label={t('commission')} value={f.money(order.commission)} negative tone="violet" />
            <MoneyRow label={t('logistics')} value={f.money(order.logistics)} negative tone="info" />
            <MoneyRow label={t('payout')} value={f.money(order.payout)} />
            <MoneyRow
              label={t('netProfit')}
              value={f.money(order.netProfit)}
              strong
              tone={order.netProfit < 0 ? 'danger' : 'brand'}
            />
            <MoneyRow
              label={t('margin')}
              value={f.pct(order.margin)}
              tone={order.margin < 0 ? 'danger' : undefined}
            />
          </div>
        </div>
      ) : null}
    </Drawer>
  );
}
