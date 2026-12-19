import type { DeliveryType, OrderStatus } from '@savdoiq/shared';
import { Badge, type Tone } from '@/components/ui';
import { registerNamespace, useT } from '@/i18n';

registerNamespace('salesMeta', {
  uz: {
    'status.new': 'Yangi',
    'status.processing': 'Jarayonda',
    'status.delivered': 'Yetkazilgan',
    'status.canceled': 'Bekor qilingan',
    'status.returned': 'Qaytarilgan',
    'type.FBO': 'FBO',
    'type.FBS': 'FBS',
    'type.DBS': 'DBS',
    'type.hint.FBO': 'Uzum ombori orqali',
    'type.hint.FBS': 'O‘z omboringizdan',
    'type.hint.DBS': 'O‘zingiz yetkazasiz',
    self: 'O‘z xaridi',
    selfHint: 'O‘zingiz sotib olgansiz: buyurtmalar soniga kiradi, tushum, foyda va marjaga kirmaydi',
  },
  ru: {
    'status.new': 'Новый',
    'status.processing': 'В обработке',
    'status.delivered': 'Доставлен',
    'status.canceled': 'Отменён',
    'status.returned': 'Возврат',
    'type.FBO': 'FBO',
    'type.FBS': 'FBS',
    'type.DBS': 'DBS',
    'type.hint.FBO': 'Со склада Uzum',
    'type.hint.FBS': 'С вашего склада',
    'type.hint.DBS': 'Доставка продавцом',
    self: 'Самовыкуп',
    selfHint: 'Куплено вами: входит в число заказов, но не в выручку, прибыль и маржу',
  },
  en: {
    'status.new': 'New',
    'status.processing': 'Processing',
    'status.delivered': 'Delivered',
    'status.canceled': 'Canceled',
    'status.returned': 'Returned',
    'type.FBO': 'FBO',
    'type.FBS': 'FBS',
    'type.DBS': 'DBS',
    'type.hint.FBO': 'From the Uzum warehouse',
    'type.hint.FBS': 'From your own warehouse',
    'type.hint.DBS': 'Delivered by the seller',
    self: 'Self-purchase',
    selfHint: 'Bought by you: counted in orders, but not in revenue, profit or margin',
  },
});

/*
 * Holat ranglari Sotuv voronkasi va Oylik hisobot bilan bir xil: yo'ldagi
 * (jarayondagi) buyurtma — neytral, bekor — za'faron, qaytarish — qizil
 * (yagona haqiqiy yo'qotish). Ilgari qaytarish binafsha edi, binafsha esa
 * "Uzum ulushi" degani; bekor qilish qizil bo'lib, qaytarishdan og'irroq
 * ko'rinardi.
 */
export const ORDER_STATUS_TONE: Record<OrderStatus, Tone> = {
  new: 'info',
  processing: 'muted',
  delivered: 'brand',
  canceled: 'warn',
  returned: 'danger',
};

// Rang ma'nosi butun saytda bir xil: binafsha — Uzum (FBO = Uzum ombori), firuza — sotuvchining o'zi
export const DELIVERY_TONE: Record<DeliveryType, Tone> = {
  FBO: 'violet',
  FBS: 'brand',
  DBS: 'info',
};

export const ORDER_STATUSES: OrderStatus[] = ['new', 'processing', 'delivered', 'canceled', 'returned'];
export const DELIVERY_TYPES: DeliveryType[] = ['FBO', 'FBS', 'DBS'];

/** Buyurtma holati — rangli belgi */
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const t = useT('salesMeta');
  return (
    <Badge tone={ORDER_STATUS_TONE[status] ?? 'muted'} dot>
      {t(`status.${status}`)}
    </Badge>
  );
}

/** O'z xaridi — sotuvchi o'zi sotib olgan buyurtma (api services/self-purchase.ts) */
export function SelfPurchaseBadge() {
  const t = useT('salesMeta');
  return (
    <span title={t('selfHint')}>
      <Badge tone="warn">{t('self')}</Badge>
    </span>
  );
}

/** Yetkazish turi — FBO / FBS / DBS */
export function DeliveryBadge({ type }: { type: DeliveryType }) {
  const t = useT('salesMeta');
  return <Badge tone={DELIVERY_TONE[type] ?? 'muted'}>{t(`type.${type}`)}</Badge>;
}
