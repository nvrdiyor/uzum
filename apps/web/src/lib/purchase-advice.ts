import type { ProductProfitResponse, PurchaseReport } from '@savdoiq/shared';
import { allocateBudget, replenishments } from './planning';

export const advice = {
  uz: {
    buy: 'Qaysi tovardan qancha olay?', leaders: 'Eng ko‘p sotilganlar', units: 'dona',
    now: 'Birinchi navbatda olishni tavsiya qilaman', sold: '30 kunda sotildi', stock: 'Qoldiq',
    incoming: 'Yo‘lda va partiyada', total: 'Ko‘rsatilgan xaridlar', lead: 'Yetkazish', cover: 'Zaxira', days: 'kun',
    reserve: 'Budjetdan qoladi', spent: 'Xarid rejasi', limited: 'Budjetga mos xarid topilmadi.',
    none: 'Hozir shoshilinch xarid tavsiya qiladigan foydali SKU topilmadi.',
    skipped: 'Sotuv, tannarx yoki foyda yetarli bo‘lmagani uchun chiqarib tashlangan SKU',
    more: 'Yana xarid qilish mumkin bo‘lgan SKU', hint: 'Budjetingizni yozsangiz, xaridni shu summaga moslayman. Masalan, 5 mln.',
    cost: 'Bir donaga xarajat', noSales: 'Bu davrda sotuv yo‘q.', other: 'Rejadagi boshqa SKU',
  },
  ru: {
    buy: 'Что и сколько докупить?', leaders: 'Лидеры по количеству продаж', units: 'шт.',
    now: 'Рекомендую докупить в первую очередь', sold: 'Продано за 30 дней', stock: 'Остаток',
    incoming: 'В пути и в партиях', total: 'Сумма по показанным позициям', lead: 'Доставка', cover: 'Запас', days: 'дн.',
    reserve: 'Останется', spent: 'План закупки', limited: 'Нет срочных закупок в пределах бюджета.',
    none: 'Сейчас нет прибыльных SKU для срочной закупки.',
    skipped: 'Исключено SKU из-за отсутствия продаж, себестоимости или прибыли',
    more: 'Другие SKU к закупке', hint: 'Укажите бюджет, например 5 млн, и я подберу объёмы под него.',
    cost: 'Затраты на единицу', noSales: 'Продаж за этот период нет.', other: 'Другие SKU в плане',
  },
  en: {
    buy: 'What should I restock and how much?', leaders: 'Best sellers by units', units: 'units',
    now: 'I recommend restocking these first', sold: 'Sold in 30 days', stock: 'In stock',
    incoming: 'Inbound and in batches', total: 'Cost of the items shown', lead: 'Lead time', cover: 'Cover', days: 'days',
    reserve: 'Remaining', spent: 'Purchase plan', limited: 'No urgent purchases fit this budget.',
    none: 'No profitable SKU needs urgent restocking right now.',
    skipped: 'SKUs excluded due to missing sales, costs or profit',
    more: 'Additional SKUs to restock', hint: 'Enter your budget, such as 5 million, to adjust the quantities.',
    cost: 'Unit cost', noSales: 'No sales in this period.', other: 'Other SKUs in the plan',
  },
};

type Labels = typeof advice.uz;

export function salesLeaders<T extends Pick<ProductProfitResponse['rows'][number], 'units' | 'revenue'>>(rows: T[]) {
  return rows.filter(r => r.units > 0).sort((a, b) => b.units - a.units || b.revenue - a.revenue);
}

export function purchaseAdvice(info: PurchaseReport, budget: number | null, t: Labels,
  money: (n: number) => string, allStores: boolean) {
  const plan = budget === null ? null : allocateBudget(budget, info.rows);
  const rows = plan ? plan.rows : replenishments(info.rows);
  const shown = rows.slice(0, plan ? 8 : 3);
  const excluded = info.skipped > 0 ? [t.skipped + ' · ' + info.skipped] : [];
  if (!shown.length) return [info.rows.length && plan ? t.limited : t.none, ...excluded].join('\n');
  const cost = shown.reduce((sum, r) => sum + r.cost, 0);
  const lines = shown.map((r, i) => {
    const label = r.title && r.title !== r.sku ? (r.title.length > 65 ? r.title.slice(0, 64) + '…' : r.title) : '';
    const location = allStores && r.storeTitle ? r.storeTitle + ' · ' : '';
    return [
      (i + 1) + '. ' + r.sku + ' — ' + r.qty + ' ' + t.units + ' · ' + money(r.cost),
      ...(label ? [label] : []),
      location + t.sold + ' ' + r.sold30 + ' · ' + t.stock + ' ' + r.stock + ' · ' + t.incoming + ' ' + r.incoming,
      t.cost + ' · ' + money(r.unitCost),
    ].join('\n');
  });
  return [
    plan ? t.spent + ' · ' + money(plan.spent) : t.now,
    lines.join('\n\n'),
    [
      ...(rows.length > shown.length ? [(plan ? t.other : t.more) + ' · ' + (rows.length - shown.length)] : []),
      plan ? t.reserve + ' · ' + money(plan.left) : t.total + ' · ' + money(cost),
      t.lead + ' ' + info.leadDays + ' ' + t.days + ' · ' + t.cover + ' ' + info.coverDays + ' ' + t.days,
      ...excluded,
      ...(!plan ? [t.hint] : []),
    ].join('\n'),
  ].join('\n\n');
}
