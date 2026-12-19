/**
 * Buyurtmalar soni — Uzum usuli (2026-12-20, egasining qarori).
 *
 * Uzum do'kon sahifasidagi "N buyurtmalar" bitta xaridni emas, xariddagi har
 * bir MAHSULOTNI alohida buyurtma deb sanaydi: mijoz bitta xaridda gilamcha va
 * glaydlar olsa — 2 ta buyurtma. Mahsulot sahifasidagi "9 buyurtma" ham shu:
 * o'sha mahsulot bor xaridlar soni (LOOTBOX'da kichik mahsulotlarning hammasi
 * bizdagi son bilan aynan mos keldi). Ilgari SavdoIQ xaridlarni sanardi va
 * sotuvchi Uzum'da 235, bizda 229 ko'rib, buyurtma yo'qolgan deb o'ylardi.
 *
 * Bir mahsulotning bir nechta varianti (SKU) bitta xaridda bo'lsa — bitta
 * buyurtma: Uzum mahsulot kartochkasi bo'yicha sanaydi.
 *
 * O'rtacha chek esa XARID (chek) bo'yicha qoladi — bitta chekda bir nechta
 * mahsulot bo'lishi mumkin.
 */

export type ProductOrderState = 'live' | 'returned' | 'canceled';

export interface ProductOrderLine {
  /** Mahsulot kaliti — `productKey()` */
  key: string;
  /** Pozitsiya tirik: bekor qilinmagan va qaytarilmagan */
  live: boolean;
  /** Pozitsiya qaytarilgan (bekor qilingan emas) */
  returned: boolean;
}

export interface ProductOrderCounts {
  /** Tirik mahsulot-buyurtmalar — "Jami buyurtmalar" */
  live: number;
  returned: number;
  canceled: number;
  /** Hammasi (tirik + qaytgan + bekor) */
  total: number;
}

/** Pozitsiyaning mahsulot kaliti: katalogdagi mahsulot, bo'lmasa SKU kodi, bo'lmasa pozitsiyaning o'zi */
export function productKey(line: {
  id: string;
  skuCode?: string | null;
  sku?: { productId: string } | null;
}): string {
  if (line.sku?.productId) return `p:${line.sku.productId}`;
  if (line.skuCode) return `c:${line.skuCode}`;
  return `l:${line.id}`;
}

/**
 * Bitta xarid (Uzum buyurtmasi) ichidagi mahsulot-buyurtmalar.
 *
 * Mahsulot tirik — kamida bitta pozitsiyasi tirik bo'lsa. Aks holda
 * qaytarilgan (pozitsiyasi qaytgan yoki xaridning o'zi 'returned') yoki bekor
 * qilingan. Pozitsiyasiz xarid — bitta buyurtma, holati xarid holatidan.
 */
export function countProductOrders(lines: readonly ProductOrderLine[], orderStatus: string): ProductOrderCounts {
  const out: ProductOrderCounts = { live: 0, returned: 0, canceled: 0, total: 0 };
  const groups = new Map<string, { live: boolean; returned: boolean }>();
  for (const l of lines) {
    const g = groups.get(l.key) ?? { live: false, returned: false };
    g.live ||= l.live;
    g.returned ||= l.returned;
    groups.set(l.key, g);
  }
  if (groups.size === 0) {
    const state: ProductOrderState =
      orderStatus === 'canceled' ? 'canceled' : orderStatus === 'returned' ? 'returned' : 'live';
    out[state] += 1;
    out.total = 1;
    return out;
  }
  for (const g of groups.values()) {
    if (g.live) out.live += 1;
    else if (g.returned || orderStatus === 'returned') out.returned += 1;
    else out.canceled += 1;
  }
  out.total = groups.size;
  return out;
}
