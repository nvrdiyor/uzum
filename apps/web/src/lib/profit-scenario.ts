import type { ProductProfitRow, ProductProfitVariant } from '@savdoiq/shared';
import { clean, matchedProducts, productReference } from './shop-questions';

type Variant = Pick<ProductProfitVariant, 'skuId' | 'sku' | 'units' | 'netProfit' | 'cogs' | 'flags'>;
type Product = Pick<ProductProfitRow, 'productId' | 'title' | 'uzumProductId'> & { variants: Variant[] };
export type Scenario = { count: number; skuId?: string; sku?: string };
const units = /(?:^|[^\p{L}\p{N}.,_+-])(\d{1,6})\s*(?:dona(?:si|dan)?|ta(?:si|dan)?|шт(?:ук[аи]?)?|pcs|units?|pieces?)(?=chi\b|[^\p{L}\p{N}_]|$)/giu;
const code = /[\p{L}\p{N}]+(?:[-_][\p{L}\p{N}]+)+/gu;

export function scenarioCount(question: string, previous?: Scenario) {
  const s = clean(question);
  const quantities = [...question.matchAll(units)];
  const profit = /foyda|foida|daromad|ishlab top|qancha qol|zarar|прибыл|заработ|profit|earn|make/.test(s);
  const historical = /sotdim|sotildi|oldim|qildim|продал|bought|did i/.test(s);
  const hypothetical = /kelsam|olsam|sotsam|sotilsa|olib kel|olb kel|qilaman|если|продам|куплю|\bif\b|would/.test(s);
  const short = previous && s.split(' ').length <= 5 && !/sotdim|sotildi|oldim|qildim|sold|продал/.test(s);
  if (quantities.length && !historical && (hypothetical || profit || short)) {
    if (quantities.length !== 1 || !Number(quantities[0][1])) return 'clarify';
    return Number(quantities[0][1]);
  }
  if (previous && !historical) {
    const next = /^(\d{1,6})(?: ?chi| bolsa(?: chi)?)?$/.exec(s);
    if (next) return Number(next[1]) || 'clarify';
    if (!previous.skuId && short && (productReference(question) || question.match(code) || !/\s/.test(s))) return previous.count;
  }
  return null;
}

export function exactCode(q: string, sku: string) {
  const raw = sku.trim().toLowerCase();
  if (!raw || /^\d+$/.test(raw) && !productReference(q)) return false;
  const escaped = raw.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  return new RegExp('(?:^|[^\\p{L}\\p{N}_-])' + escaped + '(?=$|[^\\p{L}\\p{N}_-])', 'iu').test(q);
}

export function projectProfit(rows: Product[], question: string, count: number, previous?: Scenario, productId?: string, priorQuestion = '') {
  const variants = rows.flatMap(p => p.variants.map(v => ({ v, productId: p.productId })));
  const q = question.replace(units, ' ');
  let found = variants.filter(({ v }) => exactCode(q, v.sku));
  if (!found.length) {
    const coded = q.match(code)?.some(token => !/-chi$/i.test(token));
    if (coded || (productReference(q) && !/\bid\s*\d+/i.test(q))) return { problem: 'missing' } as const;
    const products = matchedProducts(q, rows);
    if (products.length) {
      found = variants.filter(item => products.some(row => row.productId === item.productId));
    } else if (!productReference(q) && (previous?.skuId || productId) &&
      clean(q).split(' ').every(word => !word || /^(?:agar|undan|shundan|bundan|yana|unda|shu|tovar|mahsulot|olsam|olib|olb|kelsam|sotsam|sotilsa|qancha|foyda|qilaman|bolsa|chi|tasi|daromad|qoladi|esa|what|about|if|i|sell|buy|and|а|если|продам|куплю|\d+(?:chi)?)$/i.test(word))) {
      found = variants.filter(item => previous?.skuId ? item.v.skuId === previous.skuId : item.productId === productId);
      if (!previous?.skuId && found.length > 1) {
        const exact = found.filter(item => exactCode(priorQuestion, item.v.sku));
        if (exact.length) found = exact;
      }
    }
  }
  if (found.length !== 1) return { problem: found.length ? 'choose' : 'missing' } as const;
  const { v, productId: id } = found[0];
  if (v.units <= 0) return { problem: 'sales' } as const;
  if (v.cogs <= 0 || v.flags.includes('noCost')) return { problem: 'cost' } as const;
  const perUnit = v.netProfit / v.units;
  return { scenario: { count, skuId: v.skuId, sku: v.sku }, productId: id, sold: v.units,
    profit: Math.round(perUnit * count), perUnit: Math.round(perUnit), cost: Math.round(v.cogs / v.units * count) };
}

export const projectionCopy = {
  uz: {
    clarify: 'Hisoblash uchun bitta miqdorni yozing. Masalan, 25 dona.',
    choose: 'Bir nechta variant mos keldi. Bitta do‘konni tanlang va to‘liq SKU kodini yozing.',
    missing: 'Qaysi variantni hisoblaymiz? Shu davrda sotilgan mahsulotning to‘liq SKU kodini yozing.',
    sales: 'Bu variant bo‘yicha sotuv yo‘q. Sotuv bo‘lgan davrni tanlang.',
    cost: 'Bu variantning tannarxi kiritilmagan. Foydani hisoblash uchun avval tannarxni kiriting.',
    pace: 'Shu sur’atda sotilish muddati',
    net: 'Taxminiy sof foyda', loss: 'Taxminiy zarar', each: 'Bir donadan o‘rtacha', sold: 'Sotilgan', costTotal: 'Xarid tannarxi',
    assumption: 'Hammasi sotilsa, narx va bir donaga xarajatlar o‘zgarmasa.',
  },
  ru: {
    clarify: 'Укажите одно количество для расчёта, например 25 шт.',
    choose: 'Нашлось несколько вариантов. Выберите магазин и укажите полный SKU.',
    missing: 'Для какого варианта? Введите полный SKU товара с продажами за этот период.',
    sales: 'Нет продаж варианта. Выберите период с продажами.',
    cost: 'Сначала укажите себестоимость этого варианта.',
    pace: 'При текущем темпе продаж',
    net: 'Ожидаемая чистая прибыль', loss: 'Ожидаемый убыток', each: 'В среднем с единицы', sold: 'Продано', costTotal: 'Стоимость закупки',
    assumption: 'При продаже всей партии по той же цене и с теми же затратами на единицу.',
  },
  en: {
    clarify: 'Enter one quantity, for example 25 units.',
    choose: 'Multiple variants match. Select one store and enter the full SKU.',
    missing: 'Which variant? Enter the full SKU of an item sold during this period.',
    sales: 'No sales for this variant. Select a period with sales.',
    cost: 'Enter the cost of this variant before estimating profit.',
    pace: 'Time to sell at the same pace',
    net: 'Estimated net profit', loss: 'Estimated loss', each: 'Average net per unit', sold: 'Sold', costTotal: 'Purchase cost',
    assumption: 'Assumes all units sell at the same price and costs per unit stay unchanged.',
  },
};
